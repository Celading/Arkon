import ts from 'typescript';
import type {
  ComponentIR,
  NodeIR,
  ParamIR,
  LocalIR,
  BuilderIR,
  ModifierIR,
  ExprIR,
  ArgIR,
  EventDefIR,
  StyleIR,
  SourceLocation,
  ProjectionPayload,
  LossEntry,
  ParserEvidence,
  ParserDiagnostic,
  PropIR,
  WebUIMetadata,
  ComponentIdentity,
  NodeIdentity,
  ActionDescriptor,
  IslandDescriptor,
  RenderMode,
} from '../ir/types.js';
import {
  component,
  element,
  fragment,
  componentCall,
  builderCall,
  forEach,
  ifStatement,
  ifBranch,
  modifier,
  arg,
  prop,
  literal,
  identifier,
  member,
  thisMember,
  param,
  local,
  builder,
  eventDef,
  style,
  projectionPayload,
  webuiMetadata,
  componentIdentity,
  actionDescriptor,
  islandDescriptor,
  nodeIdentity,
} from '../ir/factory.js';
import type { ParseResult, ParseError } from './arkts.js';

const NATIVE_COMPONENTS = new Set([
  'Button', 'Column', 'Divider', 'Flex', 'Grid', 'GridItem', 'Image',
  'RelativeContainer', 'Row', 'Scroll', 'Slider', 'Stack', 'SymbolGlyph',
  'TabContent', 'Tabs', 'Text', 'Blank', 'List', 'ListItem', 'Swiper',
  'WaterFlow', 'Refresh', 'SideBarContainer', 'TextInput', 'TextArea',
  'Toggle', 'Video', 'Canvas', 'ImageSpan', 'Span', 'Navigation',
  'NavRouter', 'NavDestination', 'Progress', 'LoadingProgress', 'Marquee',
  'RichEditor', 'AlphabetIndexer',
]);

export interface AstParseResult extends ParseResult {
  projections: ProjectionPayload[];
  preprocessed: boolean;
  preprocessStage?: PreprocessResult;
  evidence: ParserEvidence;
}

/** Explicit accountable result from the preprocessing stage */
export interface PreprocessResult {
  /** Name of the transform applied */
  transform: 'struct-to-class';
  /** The source after preprocessing */
  output: string;
  /** Whether any transformation was actually applied */
  applied: boolean;
  /** Number of replacements made */
  replacementCount: number;
  /** Notes/warnings from the preprocessing stage */
  notes: string[];
}

export class ArkTsAstParser {
  parse(source: string, filePath: string): AstParseResult {
    const components: ComponentIR[] = [];
    const errors: ParseError[] = [];
    const lossReport: LossEntry[] = [];

    // Stage 1: Preprocessing — explicit, accountable, named
    const preprocessStage = this.preprocess(source);

    const sourceFile = ts.createSourceFile(
      filePath,
      preprocessStage.output,
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TS
    );

    // Collect loss entries from TS diagnostics
    const diagnostics: ParserDiagnostic[] = [];
    const syntacticDiags = (sourceFile as unknown as { parseDiagnostics?: ts.DiagnosticWithLocation[] }).parseDiagnostics;
    if (syntacticDiags && syntacticDiags.length > 0) {
      for (const diag of syntacticDiags) {
        const message = diag.messageText instanceof Array
          ? diag.messageText.map((d) => d.messageText).join('; ')
          : String(diag.messageText);
        const diagLocation = diag.file && diag.start !== undefined
          ? this.getDiagnosticLocation(diag.file, diag.start, diag.length ?? 0)
          : undefined;
        lossReport.push({
          kind: 'unsupported-syntax',
          message,
          location: diagLocation,
        });
        diagnostics.push({
          code: diag.code,
          category: this.tsCategoryToLabel(diag.category),
          message,
          file: diagLocation?.file,
          startLine: diagLocation?.startLine,
          startColumn: diagLocation?.startColumn,
        });
      }
    }

    // Determine source-origin label
    const origin: 'original' | 'preprocessed' = preprocessStage.applied ? 'preprocessed' : 'original';

    ts.forEachChild(sourceFile, (node) => {
      if (ts.isClassDeclaration(node) && this.hasComponentV2Decorator(node)) {
        try {
          const ir = this.parseComponent(node, sourceFile, filePath, origin);
          components.push(ir);
        } catch (error) {
          errors.push({
            message: error instanceof Error ? error.message : String(error),
            file: filePath,
            line: sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1,
          });
        }
      }
    });

    const projections = components.map((ir) =>
      projectionPayload(ir, {
        parserName: 'ArkTsAstParser',
        preprocessed: preprocessStage.applied,
        lossReport,
      })
    );

    const evidence: ParserEvidence = {
      parserName: 'ArkTsAstParser',
      filePath,
      preprocess: preprocessStage.applied ? {
        transform: preprocessStage.transform,
        applied: preprocessStage.applied,
        replacementCount: preprocessStage.replacementCount,
        notes: preprocessStage.notes,
      } : undefined,
      diagnostics,
      projections,
      capturedAt: new Date().toISOString(),
    };

    return { components, errors, projections, preprocessed: preprocessStage.applied, preprocessStage, evidence };
  }

  private tsCategoryToLabel(category: ts.DiagnosticCategory): 'error' | 'warning' | 'suggestion' | 'message' {
    switch (category) {
      case ts.DiagnosticCategory.Error: return 'error';
      case ts.DiagnosticCategory.Warning: return 'warning';
      case ts.DiagnosticCategory.Suggestion: return 'suggestion';
      default: return 'message';
    }
  }

  private getDiagnosticLocation(file: ts.SourceFile, start: number, length: number): SourceLocation {
    const startPos = file.getLineAndCharacterOfPosition(start);
    const endPos = file.getLineAndCharacterOfPosition(start + length);
    return {
      file: file.fileName,
      startLine: startPos.line + 1,
      startColumn: startPos.character + 1,
      endLine: endPos.line + 1,
      endColumn: endPos.character + 1,
    };
  }

  /**
   * Stage 1: Preprocessing — explicit, accountable, named.
   * Replaces 'struct' with 'class' only in code positions,
   * skipping string literals, template literals, and comments.
   */
  private preprocess(source: string): PreprocessResult {
    const result: string[] = [];
    let lastEnd = 0;
    let replacementCount = 0;
    const notes: string[] = [];
    const scanner = ts.createScanner(ts.ScriptTarget.Latest, true, ts.LanguageVariant.Standard, source);

    let token: ts.SyntaxKind;
    while ((token = scanner.scan()) !== ts.SyntaxKind.EndOfFileToken) {
      const start = scanner.getTokenStart();
      const end = scanner.getTokenEnd();

      if (start > lastEnd) {
        result.push(source.substring(lastEnd, start));
      }

      if (token === ts.SyntaxKind.Identifier && scanner.getTokenText() === 'struct') {
        result.push('class');
        replacementCount++;
      } else {
        result.push(source.substring(start, end));
      }

      lastEnd = end;
    }

    if (lastEnd < source.length) {
      result.push(source.substring(lastEnd));
    }

    const output = result.join('');
    if (replacementCount > 0) {
      notes.push(`Replaced ${replacementCount} 'struct' identifier(s) with 'class'`);
    }

    return {
      transform: 'struct-to-class',
      output,
      applied: replacementCount > 0,
      replacementCount,
      notes,
    };
  }

  private hasComponentV2Decorator(node: ts.ClassDeclaration): boolean {
    const decorators = ts.canHaveDecorators(node) ? ts.getDecorators(node) : undefined;
    if (!decorators) return false;
    return decorators.some((d) => {
      const expr = ts.isDecorator(d) ? d.expression : d;
      if (ts.isIdentifier(expr)) return expr.text === 'ComponentV2';
      if (ts.isCallExpression(expr) && ts.isIdentifier(expr.expression)) {
        return expr.expression.text === 'ComponentV2';
      }
      return false;
    });
  }

  private parseComponent(node: ts.ClassDeclaration, sourceFile: ts.SourceFile, filePath: string, origin: 'original' | 'preprocessed' = 'preprocessed'): ComponentIR {
    const name = node.name?.text ?? 'Anonymous';
    const locals: LocalIR[] = [];
    const params: ParamIR[] = [];
    const builders: BuilderIR[] = [];
    const events: EventDefIR[] = [];
    const styles: StyleIR[] = [];
    let buildBody: NodeIR | null = null;

    // Extract metadata
    const isExported = node.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword) ?? false;
    const classDecorators = ts.canHaveDecorators(node) ? ts.getDecorators(node) : undefined;
    const decoratorNames = (classDecorators ?? []).map((d) => {
      const expr = ts.isDecorator(d) ? d.expression : d;
      if (ts.isIdentifier(expr)) return expr.text;
      if (ts.isCallExpression(expr) && ts.isIdentifier(expr.expression)) return expr.expression.text;
      return '';
    }).filter(Boolean);

    for (const member of node.members) {
      if (ts.isPropertyDeclaration(member)) {
        this.parsePropertyDeclaration(member, sourceFile, filePath, locals, params, events, origin);
      } else if (ts.isMethodDeclaration(member)) {
        const methodName = member.name.getText(sourceFile);

        if (this.hasDecorator(member, 'Builder')) {
          builders.push(this.parseBuilderMethod(member, sourceFile));
        } else if (this.hasDecorator(member, 'Styles')) {
          styles.push(this.parseStylesMethod(member, sourceFile));
        } else if (this.hasDecorator(member, 'Monitor')) {
          // Standalone @Monitor method — record as event for now
          const monitorDecorator = this.getDecorator(member, 'Monitor');
          if (monitorDecorator && ts.isCallExpression(monitorDecorator.expression)) {
            const watchedField = monitorDecorator.expression.arguments[0];
            if (watchedField && ts.isStringLiteral(watchedField)) {
              // Link monitor to the watched local
            }
          }
        } else if (methodName === 'build') {
          buildBody = this.parseBuildMethod(member, sourceFile);
        }
      }
    }

    if (!buildBody) {
      buildBody = fragment([]);
    }

    // Parse WebUI decorators: @WebUI, @Action, @Island
    const webui = this.parseWebuiDecorators(node, sourceFile);

    return component(name, buildBody, { params, locals, events, styles, builders, sourcePath: filePath, sourceLocation: this.getSourceLocation(node, sourceFile, filePath, origin), isExported, decorators: decoratorNames, webui });
  }

  private parsePropertyDeclaration(
    member: ts.PropertyDeclaration,
    sourceFile: ts.SourceFile,
    filePath: string,
    locals: LocalIR[],
    params: ParamIR[],
    events: EventDefIR[],
    origin: 'original' | 'preprocessed' = 'preprocessed'
  ): void {
    const name = member.name.getText(sourceFile);
    const decorators = ts.canHaveDecorators(member) ? ts.getDecorators(member) : undefined;
    const decoratorNames = new Set(
      (decorators ?? []).map((d) => {
        const expr = ts.isDecorator(d) ? d.expression : d;
        if (ts.isIdentifier(expr)) return expr.text;
        if (ts.isCallExpression(expr) && ts.isIdentifier(expr.expression)) return expr.expression.text;
        return '';
      })
    );

    const defaultValue = member.initializer
      ? this.parseExpr(member.initializer, sourceFile)
      : undefined;

    const typeName = member.type ? member.type.getText(sourceFile) : undefined;
    const sourceLocation = this.getSourceLocation(member, sourceFile, filePath, origin);

    if (decoratorNames.has('Local')) {
      // T54: @Monitor on locals
      let monitor: string | undefined;
      const monitorDecorator = this.getDecorator(member, 'Monitor');
      if (monitorDecorator) {
        const monitorExpr = ts.isDecorator(monitorDecorator) ? monitorDecorator.expression : monitorDecorator;
        if (ts.isCallExpression(monitorExpr) && monitorExpr.arguments.length > 0) {
          monitor = monitorExpr.arguments[0]!.getText(sourceFile).replace(/^['"]|['"]$/g, '');
        }
      }
      locals.push(local(name, { typeName: typeName || 'unknown', defaultValue, monitor, sourceLocation }));
    } else if (decoratorNames.has('Param')) {
      // T55: @Require on params
      const isRequired = decoratorNames.has('Require');
      params.push(param(name, { typeName: typeName || 'unknown', isRequired, defaultValue, sourceLocation }));
    } else if (decoratorNames.has('Event')) {
      const eventType = member.type ? member.type.getText(sourceFile) : '() => void';
      events.push(eventDef(name, { paramTypes: eventType ? [eventType] : undefined }));
    }
  }

  private hasDecorator(node: ts.Node, name: string): boolean {
    const decorators = ts.canHaveDecorators(node) ? ts.getDecorators(node) : undefined;
    if (!decorators) return false;
    return decorators.some((d) => {
      const expr = ts.isDecorator(d) ? d.expression : d;
      if (ts.isIdentifier(expr)) return expr.text === name;
      if (ts.isCallExpression(expr) && ts.isIdentifier(expr.expression)) return expr.expression.text === name;
      return false;
    });
  }

  private getSourceLocation(node: ts.Node, sourceFile: ts.SourceFile, filePath: string, origin: 'original' | 'preprocessed' = 'preprocessed'): SourceLocation {
    const start = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile));
    const end = sourceFile.getLineAndCharacterOfPosition(node.getEnd());
    return {
      file: filePath,
      startLine: start.line + 1,
      startColumn: start.character + 1,
      endLine: end.line + 1,
      endColumn: end.character + 1,
      origin,
    };
  }

  private getDecorator(node: ts.Node, name: string): ts.Decorator | undefined {
    const decorators = ts.canHaveDecorators(node) ? ts.getDecorators(node) : undefined;
    if (!decorators) return undefined;
    return decorators.find((d) => {
      const expr = ts.isDecorator(d) ? d.expression : d;
      if (ts.isIdentifier(expr)) return expr.text === name;
      if (ts.isCallExpression(expr) && ts.isIdentifier(expr.expression)) return expr.expression.text === name;
      return false;
    }) as ts.Decorator | undefined;
  }

  private parseWebuiDecorators(node: ts.ClassDeclaration, sourceFile: ts.SourceFile): WebUIMetadata | undefined {
    const classDecorators = ts.canHaveDecorators(node) ? ts.getDecorators(node) : undefined;
    if (!classDecorators) return undefined;

    let identity: ComponentIdentity | undefined;
    let renderMode: RenderMode | undefined;
    const actions: ActionDescriptor[] = [];
    let island: IslandDescriptor | undefined;

    for (const d of classDecorators) {
      const expr = ts.isDecorator(d) ? d.expression : d;
      if (!ts.isCallExpression(expr) || !ts.isIdentifier(expr.expression)) continue;

      const decoratorName = expr.expression.text;

      if (decoratorName === 'WebUI') {
        // @WebUI({ renderMode: 'serverDriven', identity: { componentId: '...', stableName: '...' } })
        const configArg = expr.arguments[0];
        if (configArg && ts.isObjectLiteralExpression(configArg)) {
          for (const prop of configArg.properties) {
            if (!ts.isPropertyAssignment(prop)) continue;
            const propName = prop.name.getText(sourceFile);

            if (propName === 'renderMode' && ts.isStringLiteral(prop.initializer)) {
              renderMode = prop.initializer.text as RenderMode;
            }

            if (propName === 'identity' && ts.isObjectLiteralExpression(prop.initializer)) {
              identity = this.parseIdentityObject(prop.initializer, sourceFile);
            }
          }
        }
      }

      if (decoratorName === 'Action') {
        // @Action('actionName', { event?: 'onClick', payloadHint?: '...', sessionPolicy?: 'required', idempotency?: 'optional' })
        const actionName = expr.arguments[0];
        if (actionName && ts.isStringLiteral(actionName)) {
          let actionEvent: string | undefined;
          let actionPayloadHint: string | undefined;
          let actionPermissionHint: string | undefined;
          let actionSessionPolicy: ActionDescriptor['sessionPolicy'];
          let actionIdempotency: ActionDescriptor['idempotency'];
          const optsArg = expr.arguments[1];
          if (optsArg && ts.isObjectLiteralExpression(optsArg)) {
            for (const prop of optsArg.properties) {
              if (!ts.isPropertyAssignment(prop)) continue;
              const propName = prop.name.getText(sourceFile);
              if (propName === 'event' && ts.isStringLiteral(prop.initializer)) {
                actionEvent = prop.initializer.text;
              }
              if (propName === 'payloadHint' && ts.isStringLiteral(prop.initializer)) {
                actionPayloadHint = prop.initializer.text;
              }
              if (propName === 'permissionHint' && ts.isStringLiteral(prop.initializer)) {
                actionPermissionHint = prop.initializer.text;
              }
              if (propName === 'sessionPolicy' && ts.isStringLiteral(prop.initializer)) {
                actionSessionPolicy = prop.initializer.text as ActionDescriptor['sessionPolicy'];
              }
              if (propName === 'idempotency' && ts.isStringLiteral(prop.initializer)) {
                actionIdempotency = prop.initializer.text as ActionDescriptor['idempotency'];
              }
            }
          }
          actions.push(actionDescriptor(actionName.text, {
            event: actionEvent,
            payloadHint: actionPayloadHint,
            permissionHint: actionPermissionHint,
            sessionPolicy: actionSessionPolicy,
            idempotency: actionIdempotency,
          }));
        }
      }

      if (decoratorName === 'Island') {
        // @Island({ islandId?: '...', resumeKey?: '...', activation?: 'visible' })
        const configArg = expr.arguments[0];
        if (configArg && ts.isObjectLiteralExpression(configArg)) {
          island = this.parseIslandObject(configArg, sourceFile);
        }
      }
    }

    if (!identity && !renderMode && actions.length === 0 && !island) {
      return undefined;
    }

    return webuiMetadata({ identity, renderMode, actions: actions.length > 0 ? actions : undefined, island });
  }

  private parseIdentityObject(obj: ts.ObjectLiteralExpression, sourceFile: ts.SourceFile): ComponentIdentity {
    let componentId: string | undefined;
    let stableName: string | undefined;
    let sourceKey: string | undefined;
    for (const prop of obj.properties) {
      if (!ts.isPropertyAssignment(prop)) continue;
      const propName = prop.name.getText(sourceFile);
      if (propName === 'componentId' && ts.isStringLiteral(prop.initializer)) {
        componentId = prop.initializer.text;
      }
      if (propName === 'stableName' && ts.isStringLiteral(prop.initializer)) {
        stableName = prop.initializer.text;
      }
      if (propName === 'sourceKey' && ts.isStringLiteral(prop.initializer)) {
        sourceKey = prop.initializer.text;
      }
    }
    return componentIdentity({ componentId, stableName, sourceKey });
  }

  private parseIslandObject(obj: ts.ObjectLiteralExpression, sourceFile: ts.SourceFile): IslandDescriptor {
    let islandId: string | undefined;
    let resumeKey: string | undefined;
    let activation: IslandDescriptor['activation'];
    for (const prop of obj.properties) {
      if (!ts.isPropertyAssignment(prop)) continue;
      const propName = prop.name.getText(sourceFile);
      if (propName === 'islandId' && ts.isStringLiteral(prop.initializer)) {
        islandId = prop.initializer.text;
      }
      if (propName === 'resumeKey' && ts.isStringLiteral(prop.initializer)) {
        resumeKey = prop.initializer.text;
      }
      if (propName === 'activation' && ts.isStringLiteral(prop.initializer)) {
        activation = prop.initializer.text as IslandDescriptor['activation'];
      }
    }
    return islandDescriptor({ islandId, resumeKey, activation });
  }

  private parseBuilderMethod(node: ts.MethodDeclaration, sourceFile: ts.SourceFile): BuilderIR {
    const name = node.name.getText(sourceFile);
    const builderParams: ParamIR[] = [];

    if (node.parameters) {
      for (const p of node.parameters) {
        const pName = p.name.getText(sourceFile);
        const pType = p.type ? p.type.getText(sourceFile) : undefined;
        const pDefault = p.initializer ? this.parseExpr(p.initializer, sourceFile) : undefined;
        builderParams.push(param(pName, { typeName: pType || 'unknown', defaultValue: pDefault }));
      }
    }

    const body = node.body ? this.parseStatementBlock(node.body, sourceFile) : fragment([]);
    return builder(name, body, { params: builderParams });
  }

  private parseStylesMethod(node: ts.MethodDeclaration, sourceFile: ts.SourceFile): StyleIR {
    const name = node.name.getText(sourceFile);
    const modifiers: ModifierIR[] = [];

    if (node.body) {
      this.collectStyleModifiers(node.body, sourceFile, modifiers);
    }

    return style(name, modifiers);
  }

  private collectStyleModifiers(node: ts.Node, sourceFile: ts.SourceFile, modifiers: ModifierIR[]): void {
    ts.forEachChild(node, (child) => {
      if (ts.isExpressionStatement(child)) {
        const expr = child.expression;
        this.extractModifierChain(expr, sourceFile, modifiers);
      }
    });
  }

  private extractModifierChain(expr: ts.Node, sourceFile: ts.SourceFile, modifiers: ModifierIR[]): void {
    if (ts.isCallExpression(expr)) {
      const modName = this.getCallName(expr, sourceFile);
      if (modName) {
        const args: ExprIR[] = expr.arguments.map((a) => this.parseExpr(a, sourceFile));
        modifiers.push(modifier(modName, args));
      }
      // Continue chaining on the callee
      if (ts.isPropertyAccessExpression(expr.expression)) {
        this.extractModifierChain(expr.expression.expression, sourceFile, modifiers);
      }
    } else if (ts.isPropertyAccessExpression(expr)) {
      this.extractModifierChain(expr.expression, sourceFile, modifiers);
    }
  }

  private getCallName(node: ts.CallExpression, sourceFile: ts.SourceFile): string | null {
    if (ts.isPropertyAccessExpression(node.expression)) {
      return node.expression.name.getText(sourceFile);
    }
    return null;
  }

  private parseBuildMethod(node: ts.MethodDeclaration, sourceFile: ts.SourceFile): NodeIR {
    if (!node.body) return fragment([]);
    return this.parseStatementBlock(node.body, sourceFile);
  }

  private parseStatementBlock(block: ts.Block, sourceFile: ts.SourceFile): NodeIR {
    return this.parseStatements(block.statements, sourceFile);
  }

  /**
   * Parse an array of statements, merging ArkUI Component() { ... }.modifier() patterns
   * that TS parser splits into separate CallExpression, Block, and modifier statements.
   */
  private parseStatements(stmts: readonly ts.Statement[], sourceFile: ts.SourceFile): NodeIR {
    const children: NodeIR[] = [];
    let i = 0;

    while (i < stmts.length) {
      const stmt = stmts[i]!;

      // Detect ArkUI pattern: CallExpression followed by Block (component body)
      // TS parser splits "Column() { ... }.modifier()" into:
      //   1. ExpressionStatement(Column())
      //   2. Block({ ... })
      //   3. ExpressionStatement(.modifier())
      if (ts.isExpressionStatement(stmt) && ts.isCallExpression(stmt.expression)) {
        const callExpr = stmt.expression;
        const componentName = this.getComponentName(callExpr, sourceFile);

        // Check if next statement is a Block (component body)
        if (componentName && i + 1 < stmts.length && ts.isBlock(stmts[i + 1]!)) {
          const bodyBlock = stmts[i + 1]! as ts.Block;
          i += 2; // consume both the call and the block

          // Collect trailing modifier chain statements
          const trailingModifiers: Array<{ name: string; args: ExprIR[] }> = [];
          while (i < stmts.length) {
            const next = stmts[i]!;
            if (ts.isExpressionStatement(next) && this.isModifierChainOnly(next.expression, sourceFile)) {
              // For modifier-only chains, the base call is also a modifier
              const { callee, modifierCalls } = this.flattenCallChain(next.expression, sourceFile);
              // If callee is a CallExpression with Identifier expression, it's also a modifier
              if (ts.isCallExpression(callee) && ts.isIdentifier(callee.expression)) {
                const modName = callee.expression.getText(sourceFile);
                const modArgs = callee.arguments.map((a) => this.parseExpr(a, sourceFile));
                trailingModifiers.push({ name: modName, args: modArgs });
              }
              trailingModifiers.push(...modifierCalls);
              i++;
            } else {
              break;
            }
          }

          // Parse the component body recursively using the same logic
          const bodyChildren: NodeIR[] = this.parseBodyStatements(bodyBlock.statements, sourceFile);

          const args = this.parseCallArgs(callExpr, sourceFile);
          const { regularModifiers, webui } = this.extractWebuiFromModifiers(trailingModifiers);
          const modifiers = regularModifiers.map((m) => modifier(m.name, m.args));

          if (NATIVE_COMPONENTS.has(componentName)) {
            children.push(element(componentName, { args, modifiers, children: bodyChildren, webui }));
          } else {
            const props = this.parseCallProps(callExpr, sourceFile);
            children.push(componentCall(componentName, { props, modifiers, children: bodyChildren, webui }));
          }
          continue;
        }
      }

      // Brace-only component syntax: "Column { ... }" is equivalent to "Column() { ... }"
      // TS parser splits this into ExpressionStatement(Identifier) + Block
      if (ts.isExpressionStatement(stmt) && ts.isIdentifier(stmt.expression)) {
        const componentName = stmt.expression.text;

        // Skip JS/TS keywords that have their own statement forms
        if (!this.isStatementKeyword(componentName) && i + 1 < stmts.length && ts.isBlock(stmts[i + 1]!)) {
          const bodyBlock = stmts[i + 1]! as ts.Block;
          i += 2;

          // Collect trailing modifier chain statements
          const trailingModifiers: Array<{ name: string; args: ExprIR[] }> = [];
          while (i < stmts.length) {
            const next = stmts[i]!;
            if (ts.isExpressionStatement(next) && this.isModifierChainOnly(next.expression, sourceFile)) {
              const { callee, modifierCalls } = this.flattenCallChain(next.expression, sourceFile);
              if (ts.isCallExpression(callee) && ts.isIdentifier(callee.expression)) {
                const modName = callee.expression.getText(sourceFile);
                const modArgs = callee.arguments.map((a) => this.parseExpr(a, sourceFile));
                trailingModifiers.push({ name: modName, args: modArgs });
              }
              trailingModifiers.push(...modifierCalls);
              i++;
            } else {
              break;
            }
          }

          const bodyChildren: NodeIR[] = this.parseBodyStatements(bodyBlock.statements, sourceFile);
          const { regularModifiers, webui } = this.extractWebuiFromModifiers(trailingModifiers);
          const modifiers = regularModifiers.map((m) => modifier(m.name, m.args));

          if (NATIVE_COMPONENTS.has(componentName)) {
            children.push(element(componentName, { args: [], modifiers, children: bodyChildren, webui }));
          } else {
            children.push(componentCall(componentName, { props: [], modifiers, children: bodyChildren, webui }));
          }
          continue;
        }
      }

      // Default: parse statement normally
      const node = this.parseStatement(stmt, sourceFile);
      if (node) children.push(node);
      i++;
    }

    return children.length === 1 ? children[0]! : fragment(children);
  }

  /** Parse statements from a component body block, recursively merging Component(){...}.modifier() patterns */
  private parseBodyStatements(stmts: readonly ts.Statement[], sourceFile: ts.SourceFile): NodeIR[] {
    const result = this.parseStatements(stmts, sourceFile);
    if (result.kind === 'fragment') {
      return [...result.children];
    }
    return [result];
  }

  /** Check if a name is a JS/TS keyword that has its own statement form */
  private isStatementKeyword(name: string): boolean {
    const keywords = new Set([
      'if', 'else', 'for', 'while', 'do', 'switch', 'case', 'default',
      'try', 'catch', 'finally', 'throw', 'return', 'break', 'continue',
      'var', 'let', 'const', 'function', 'class', 'interface', 'enum',
      'type', 'import', 'export', 'with', 'debugger',
    ]);
    return keywords.has(name);
  }

  /** Check if an expression is purely a modifier chain (no component call at the base) */
  private isModifierChainOnly(expr: ts.Expression, sourceFile: ts.SourceFile): boolean {
    const { callee } = this.flattenCallChain(expr, sourceFile);
    // If the base callee is just an identifier (not a call), it's a modifier chain
    // e.g. ".backgroundColor('#FFF')" → callee is backgroundColor('#FFF') CallExpression
    // whose expression is an Identifier (not a PropertyAccessExpression)
    if (ts.isIdentifier(callee)) {
      // An identifier alone (no call) is not a component call — it's a modifier base
      return !NATIVE_COMPONENTS.has(callee.text);
    }
    if (ts.isCallExpression(callee) && ts.isIdentifier(callee.expression)) {
      // If the identifier is a known component name, it's NOT a modifier chain
      return !NATIVE_COMPONENTS.has(callee.expression.text);
    }
    return false;
  }

  private parseStatement(stmt: ts.Statement, sourceFile: ts.SourceFile): NodeIR | null {
    if (ts.isExpressionStatement(stmt)) {
      return this.parseUiExpression(stmt.expression, sourceFile);
    }
    if (ts.isIfStatement(stmt)) {
      return this.parseIfStatement(stmt, sourceFile);
    }
    if (ts.isForOfStatement(stmt) || ts.isForInStatement(stmt)) {
      // ForEach in ArkUI maps to for-of in TS AST after preprocessing
      return this.parseForLoop(stmt, sourceFile);
    }
    return null;
  }

  private parseUiExpression(expr: ts.Expression, sourceFile: ts.SourceFile): NodeIR {
    // Handle chained calls: Column().width(100).height(50)
    const { callee, modifierCalls } = this.flattenCallChain(expr, sourceFile);

    if (ts.isCallExpression(callee)) {
      const componentName = this.getComponentName(callee, sourceFile);

      // ForEach call
      if (componentName === 'ForEach') {
        return this.parseForEachCall(callee, sourceFile);
      }

      if (componentName && NATIVE_COMPONENTS.has(componentName)) {
        return this.parseNativeComponent(componentName, callee, modifierCalls, sourceFile);
      }

      if (componentName && !NATIVE_COMPONENTS.has(componentName)) {
        // Could be a component call or builder call
        const isBuilderCall = componentName.startsWith('this.');
        if (isBuilderCall) {
          const builderName = componentName.slice(5);
          const builderArgs = callee.arguments.map((a) => this.parseExpr(a, sourceFile));
          return builderCall(builderName, { args: builderArgs });
        }
        return this.parseComponentCallNode(componentName, callee, modifierCalls, sourceFile);
      }
    }

    // Fallback: try to parse as text
    return element('Text', { args: [arg(this.parseExpr(expr, sourceFile))] });
  }

  private flattenCallChain(
    expr: ts.Expression,
    sourceFile: ts.SourceFile
  ): { callee: ts.Expression; modifierCalls: Array<{ name: string; args: ExprIR[] }> } {
    const modifierCalls: Array<{ name: string; args: ExprIR[] }> = [];
    let current = expr;

    while (ts.isCallExpression(current) && ts.isPropertyAccessExpression(current.expression)) {
      // Stop if the base is 'this' — this.xxx() is a builder/method call, not a modifier chain
      if (current.expression.expression.kind === ts.SyntaxKind.ThisKeyword) {
        break;
      }
      const propName = current.expression.name.getText(sourceFile);
      const args = current.arguments.map((a) => this.parseExpr(a, sourceFile));
      modifierCalls.unshift({ name: propName, args });
      current = current.expression.expression;
    }

    return { callee: current, modifierCalls };
  }

  private getComponentName(callExpr: ts.CallExpression, sourceFile: ts.SourceFile): string | null {
    const expr = callExpr.expression;
    if (ts.isIdentifier(expr)) return expr.text;
    if (ts.isPropertyAccessExpression(expr)) {
      // this.Xxx() → "this.Xxx"
      if (expr.expression.kind === ts.SyntaxKind.ThisKeyword) {
        return `this.${expr.name.getText(sourceFile)}`;
      }
      // Other member access like SomeModule.Component()
      if (ts.isIdentifier(expr.expression)) {
        return `${expr.expression.text}.${expr.name.getText(sourceFile)}`;
      }
    }
    return null;
  }

  private parseNativeComponent(
    name: string,
    callExpr: ts.CallExpression,
    modifierCalls: Array<{ name: string; args: ExprIR[] }>,
    sourceFile: ts.SourceFile
  ): NodeIR {
    const args = this.parseCallArgs(callExpr, sourceFile);
    const { regularModifiers, webui } = this.extractWebuiFromModifiers(modifierCalls);
    const modifiers = regularModifiers.map((m) => modifier(m.name, m.args));

    // Check if the call has a callback body (arrow function as last arg → children)
    const children = this.extractChildrenFromCall(callExpr, sourceFile);

    return element(name, { args, modifiers, children, webui });
  }

  private parseComponentCallNode(
    name: string,
    callExpr: ts.CallExpression,
    modifierCalls: Array<{ name: string; args: ExprIR[] }>,
    sourceFile: ts.SourceFile
  ): NodeIR {
    const props = this.parseCallProps(callExpr, sourceFile);
    const { regularModifiers, webui } = this.extractWebuiFromModifiers(modifierCalls);
    const modifiers = regularModifiers.map((m) => modifier(m.name, m.args));
    const children = this.extractChildrenFromCall(callExpr, sourceFile);

    return componentCall(name, { props, modifiers, children, webui });
  }

  private extractWebuiFromModifiers(
    modifierCalls: Array<{ name: string; args: ExprIR[] }>
  ): { regularModifiers: Array<{ name: string; args: ExprIR[] }>; webui?: WebUIMetadata } {
    const regularModifiers: Array<{ name: string; args: ExprIR[] }> = [];
    let identity: NodeIdentity | undefined;
    const actions: ActionDescriptor[] = [];
    let island: IslandDescriptor | undefined;

    for (const m of modifierCalls) {
      if (m.name === 'webui') {
        // .webui({ nodeId: '...', key: '...', sourceKey: '...' })
        const opts = m.args[0];
        if (opts && opts.kind === 'object') {
          let nodeId: string | undefined;
          let nodeKey: string | undefined;
          let sourceKey: string | undefined;
          for (const p of opts.properties) {
            if (p.key === 'nodeId' && p.value.kind === 'literal' && typeof p.value.value === 'string') {
              nodeId = p.value.value;
            }
            if (p.key === 'key' && p.value.kind === 'literal' && typeof p.value.value === 'string') {
              nodeKey = p.value.value;
            }
            if (p.key === 'sourceKey' && p.value.kind === 'literal' && typeof p.value.value === 'string') {
              sourceKey = p.value.value;
            }
          }
          identity = nodeIdentity({ nodeId, key: nodeKey, sourceKey });
        }
      } else if (m.name === 'action') {
        // .action('actionName', { event?: '...', sessionPolicy?: '...' })
        const nameArg = m.args[0];
        if (nameArg && nameArg.kind === 'literal' && typeof nameArg.value === 'string') {
          let actionEvent: string | undefined;
          let actionPayloadHint: string | undefined;
          let actionPermissionHint: string | undefined;
          let actionSessionPolicy: ActionDescriptor['sessionPolicy'];
          let actionIdempotency: ActionDescriptor['idempotency'];
          const opts = m.args[1];
          if (opts && opts.kind === 'object') {
            for (const p of opts.properties) {
              if (p.key === 'event' && p.value.kind === 'literal' && typeof p.value.value === 'string') {
                actionEvent = p.value.value;
              }
              if (p.key === 'payloadHint' && p.value.kind === 'literal' && typeof p.value.value === 'string') {
                actionPayloadHint = p.value.value;
              }
              if (p.key === 'sessionPolicy' && p.value.kind === 'literal' && typeof p.value.value === 'string') {
                actionSessionPolicy = p.value.value as ActionDescriptor['sessionPolicy'];
              }
              if (p.key === 'idempotency' && p.value.kind === 'literal' && typeof p.value.value === 'string') {
                actionIdempotency = p.value.value as ActionDescriptor['idempotency'];
              }
            }
          }
          actions.push(actionDescriptor(nameArg.value, {
            event: actionEvent,
            payloadHint: actionPayloadHint,
            permissionHint: actionPermissionHint,
            sessionPolicy: actionSessionPolicy,
            idempotency: actionIdempotency,
          }));
        }
      } else if (m.name === 'island') {
        // .island({ islandId?: '...', resumeKey?: '...', activation?: '...' })
        const opts = m.args[0];
        if (opts && opts.kind === 'object') {
          let islandId: string | undefined;
          let resumeKey: string | undefined;
          let activation: IslandDescriptor['activation'];
          for (const p of opts.properties) {
            if (p.key === 'islandId' && p.value.kind === 'literal' && typeof p.value.value === 'string') {
              islandId = p.value.value;
            }
            if (p.key === 'resumeKey' && p.value.kind === 'literal' && typeof p.value.value === 'string') {
              resumeKey = p.value.value;
            }
            if (p.key === 'activation' && p.value.kind === 'literal' && typeof p.value.value === 'string') {
              activation = p.value.value as IslandDescriptor['activation'];
            }
          }
          island = islandDescriptor({ islandId, resumeKey, activation });
        }
      } else {
        regularModifiers.push(m);
      }
    }

    if (!identity && actions.length === 0 && !island) {
      return { regularModifiers };
    }

    return {
      regularModifiers,
      webui: webuiMetadata({ identity, actions: actions.length > 0 ? actions : undefined, island }),
    };
  }

  private parseCallArgs(callExpr: ts.CallExpression, sourceFile: ts.SourceFile): ArgIR[] {
    const result: ArgIR[] = [];
    for (const callArg of callExpr.arguments) {
      // Skip arrow function args (they are builder content, not data args)
      if (ts.isArrowFunction(callArg) || ts.isFunctionExpression(callArg)) continue;
      result.push(arg(this.parseExpr(callArg, sourceFile)));
    }
    return result;
  }

  private parseCallProps(callExpr: ts.CallExpression, sourceFile: ts.SourceFile): PropIR[] {
    const props: PropIR[] = [];
    for (const arg of callExpr.arguments) {
      if (ts.isArrowFunction(arg) || ts.isFunctionExpression(arg)) continue;
      if (ts.isObjectLiteralExpression(arg)) {
        for (const p of arg.properties) {
          if (ts.isPropertyAssignment(p)) {
            const name = p.name.getText(sourceFile);
            const value = this.parseExpr(p.initializer, sourceFile);
            props.push(prop(name, value));
          }
        }
      }
    }
    return props;
  }

  private extractChildrenFromCall(callExpr: ts.CallExpression, sourceFile: ts.SourceFile): NodeIR[] {
    const children: NodeIR[] = [];

    for (const arg of callExpr.arguments) {
      if (ts.isArrowFunction(arg) || ts.isFunctionExpression(arg)) {
        if (arg.body) {
          if (ts.isBlock(arg.body)) {
            for (const stmt of arg.body.statements) {
              const node = this.parseStatement(stmt, sourceFile);
              if (node) children.push(node);
            }
          } else {
            const node = this.parseUiExpression(arg.body, sourceFile);
            children.push(node);
          }
        }
      }
    }

    return children;
  }

  private parseForEachCall(callExpr: ts.CallExpression, sourceFile: ts.SourceFile): NodeIR {
    // ForEach(this.list, (item) => { ... }, (item) => String(item))
    const args = callExpr.arguments;
    const listExpr = args[0] ? this.parseExpr(args[0], sourceFile) : identifier('unknown');

    let itemName = 'item';
    let body: NodeIR = fragment([]);

    if (args[1] && (ts.isArrowFunction(args[1]) || ts.isFunctionExpression(args[1]))) {
      const callback = args[1];
      if (callback.parameters.length > 0) {
        itemName = callback.parameters[0]!.name.getText(sourceFile);
      }
      if (callback.body) {
        if (ts.isBlock(callback.body)) {
          const children: NodeIR[] = [];
          for (const stmt of callback.body.statements) {
            const node = this.parseStatement(stmt, sourceFile);
            if (node) children.push(node);
          }
          body = children.length === 1 ? children[0]! : fragment(children);
        } else {
          body = this.parseUiExpression(callback.body, sourceFile);
        }
      }
    }

    return forEach(listExpr, body, { itemName });
  }

  private parseForLoop(stmt: ts.ForOfStatement | ts.ForInStatement, sourceFile: ts.SourceFile): NodeIR {
    const listExpr = this.parseExpr(stmt.expression, sourceFile);
    let itemName = 'item';

    if (ts.isVariableDeclarationList(stmt.initializer)) {
      const decl = stmt.initializer.declarations[0];
      if (decl) {
        itemName = decl.name.getText(sourceFile);
      }
    }

    const body = ts.isBlock(stmt.statement)
      ? this.parseStatementBlock(stmt.statement, sourceFile)
      : this.parseUiExpression(stmt.statement as unknown as ts.Expression, sourceFile);

    return forEach(listExpr, body, { itemName });
  }

  private parseIfStatement(stmt: ts.IfStatement, sourceFile: ts.SourceFile): NodeIR {
    const branches: Array<{ condition: ExprIR; body: NodeIR }> = [];
    let current: ts.IfStatement | undefined = stmt;

    while (current) {
      const condition = this.parseExpr(current.expression, sourceFile);
      const body = current.thenStatement
        ? (ts.isBlock(current.thenStatement)
          ? this.parseStatementBlock(current.thenStatement, sourceFile)
          : this.parseUiExpression(current.thenStatement as unknown as ts.Expression, sourceFile))
        : fragment([]);
      branches.push(ifBranch(condition, body));

      if (current.elseStatement && ts.isIfStatement(current.elseStatement)) {
        current = current.elseStatement;
      } else {
        break;
      }
    }

    let elseBranch: NodeIR | undefined;
    if (current?.elseStatement && !ts.isIfStatement(current.elseStatement)) {
      elseBranch = ts.isBlock(current.elseStatement)
        ? this.parseStatementBlock(current.elseStatement, sourceFile)
        : this.parseUiExpression(current.elseStatement as unknown as ts.Expression, sourceFile);
    }

    return ifStatement(branches, elseBranch);
  }

  // ─── Expression Parsing: TS AST → ExprIR ───

  private parseExpr(node: ts.Node, sourceFile: ts.SourceFile): ExprIR {
    if (ts.isNumericLiteral(node)) {
      return literal(Number(node.text));
    }
    if (ts.isStringLiteral(node)) {
      return literal(node.text);
    }
    if (ts.isNoSubstitutionTemplateLiteral(node)) {
      return literal(node.text);
    }
    if (ts.isTemplateExpression(node)) {
      return this.parseTemplateExpression(node, sourceFile);
    }
    if (node.kind === ts.SyntaxKind.TrueKeyword) {
      return literal(true);
    }
    if (node.kind === ts.SyntaxKind.FalseKeyword) {
      return literal(false);
    }
    if (node.kind === ts.SyntaxKind.NullKeyword) {
      return literal(null);
    }
    if (node.kind === ts.SyntaxKind.UndefinedKeyword) {
      return literal(undefined);
    }
    if (ts.isIdentifier(node)) {
      return identifier(node.text);
    }
    if (node.kind === ts.SyntaxKind.ThisKeyword) {
      return identifier('this');
    }
    if (ts.isPropertyAccessExpression(node)) {
      const obj = this.parseExpr(node.expression, sourceFile);
      if (obj.kind === 'identifier' && obj.name === 'this') {
        return thisMember(node.name.getText(sourceFile));
      }
      return member(obj, node.name.getText(sourceFile));
    }
    if (ts.isCallExpression(node)) {
      const callee = this.parseExpr(node.expression, sourceFile);
      const callArgs = node.arguments.map((a) => this.parseExpr(a, sourceFile));
      return { kind: 'call', callee, args: callArgs };
    }
    if (ts.isBinaryExpression(node)) {
      const left = this.parseExpr(node.left, sourceFile);
      const right = this.parseExpr(node.right, sourceFile);
      const op = node.operatorToken.getText(sourceFile);
      return { kind: 'binary', operator: op, left, right };
    }
    if (ts.isPrefixUnaryExpression(node)) {
      const operand = this.parseExpr(node.operand, sourceFile);
      const op = this.getPrefixOperator(node.operator);
      return { kind: 'unary', operator: op, operand };
    }
    if (ts.isPostfixUnaryExpression(node)) {
      const operand = this.parseExpr(node.operand, sourceFile);
      const op = this.getPostfixOperator(node.operator);
      return { kind: 'unary', operator: op, operand };
    }
    if (ts.isConditionalExpression(node)) {
      const condition = this.parseExpr(node.condition, sourceFile);
      const consequent = this.parseExpr(node.whenTrue, sourceFile);
      const alternate = this.parseExpr(node.whenFalse, sourceFile);
      return { kind: 'conditional', condition, consequent, alternate };
    }
    if (ts.isArrayLiteralExpression(node)) {
      const elements = node.elements.map((e) => this.parseExpr(e, sourceFile));
      return { kind: 'array', elements };
    }
    if (ts.isObjectLiteralExpression(node)) {
      const properties: Array<{ key: string; value: ExprIR }> = [];
      for (const prop of node.properties) {
        if (ts.isPropertyAssignment(prop)) {
          const key = prop.name.getText(sourceFile);
          const value = this.parseExpr(prop.initializer, sourceFile);
          properties.push({ key, value });
        }
      }
      return { kind: 'object', properties };
    }
    if (ts.isArrowFunction(node)) {
      return this.parseArrowFunction(node, sourceFile);
    }
    if (ts.isParenthesizedExpression(node)) {
      return this.parseExpr(node.expression, sourceFile);
    }
    if (ts.isAsExpression(node)) {
      return this.parseExpr(node.expression, sourceFile);
    }
    if (ts.isTypeAssertionExpression(node)) {
      return this.parseExpr(node.expression, sourceFile);
    }
    if (ts.isNonNullExpression(node)) {
      return this.parseExpr(node.expression, sourceFile);
    }

    // Fallback: return the text as a literal
    return literal(node.getText(sourceFile));
  }

  private parseTemplateExpression(node: ts.TemplateExpression, sourceFile: ts.SourceFile): ExprIR {
    const parts: (string | ExprIR)[] = [];

    if (node.head.text) {
      parts.push(node.head.text);
    }

    for (const span of node.templateSpans) {
      parts.push(this.parseExpr(span.expression, sourceFile));
      if (span.literal.text) {
        parts.push(span.literal.text);
      }
    }

    return { kind: 'template-literal', parts };
  }

  private parseArrowFunction(node: ts.ArrowFunction, sourceFile: ts.SourceFile): ExprIR {
    const params: ParamIR[] = [];
    for (const p of node.parameters) {
      const pName = p.name.getText(sourceFile);
      params.push(param(pName));
    }

    let body: ExprIR | { kind: 'block'; statements: ExprIR[] };
    if (ts.isBlock(node.body)) {
      const statements: ExprIR[] = [];
      for (const stmt of node.body.statements) {
        if (ts.isExpressionStatement(stmt)) {
          statements.push(this.parseExpr(stmt.expression, sourceFile));
        }
      }
      body = { kind: 'block', statements };
    } else {
      body = this.parseExpr(node.body, sourceFile);
    }

    return { kind: 'arrow-function', params, body };
  }

  private getPrefixOperator(kind: ts.SyntaxKind): string {
    switch (kind) {
      case ts.SyntaxKind.PlusPlusToken: return '++';
      case ts.SyntaxKind.MinusMinusToken: return '--';
      case ts.SyntaxKind.ExclamationToken: return '!';
      case ts.SyntaxKind.MinusToken: return '-';
      case ts.SyntaxKind.PlusToken: return '+';
      default: return 'unknown';
    }
  }

  private getPostfixOperator(kind: ts.SyntaxKind): string {
    switch (kind) {
      case ts.SyntaxKind.PlusPlusToken: return '++';
      case ts.SyntaxKind.MinusMinusToken: return '--';
      default: return 'unknown';
    }
  }
}
