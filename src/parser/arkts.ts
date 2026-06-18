import type {
  ComponentIR,
  NodeIR,
  ParamIR,
  LocalIR,
  BuilderIR,
  ModifierIR,
  ExprIR,
  ArgIR,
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
} from '../ir/factory.js';

export interface ParseResult {
  components: ComponentIR[];
  errors: ParseError[];
}

export interface ParseError {
  message: string;
  file: string;
  line?: number;
  column?: number;
}

export class ArkTsParser {
  private readonly nativeComponents = new Set([
    'Button',
    'Column',
    'Divider',
    'Flex',
    'Grid',
    'GridItem',
    'Image',
    'RelativeContainer',
    'Row',
    'Scroll',
    'Slider',
    'Stack',
    'SymbolGlyph',
    'TabContent',
    'Tabs',
    'Text',
  ]);

  parse(source: string, filePath: string): ParseResult {
    const components: ComponentIR[] = [];
    const errors: ParseError[] = [];

    const stripped = this.stripComments(source);
    const componentMatches = this.findComponents(stripped);

    for (const match of componentMatches) {
      try {
        const ir = this.parseComponent(stripped, match, filePath);
        components.push(ir);
      } catch (error) {
        errors.push({
          message: error instanceof Error ? error.message : String(error),
          file: filePath,
        });
      }
    }

    return { components, errors };
  }

  private stripComments(source: string): string {
    let result = '';
    for (let i = 0; i < source.length; i++) {
      const ch = source[i];
      const next = source[i + 1];

      if (ch === '"' || ch === "'" || ch === '`') {
        const end = this.skipString(source, i);
        result += source.slice(i, end);
        i = end - 1;
        continue;
      }

      if (ch === '/' && next === '/') {
        while (i < source.length && source[i] !== '\n') i++;
        result += '\n';
        continue;
      }

      if (ch === '/' && next === '*') {
        i += 2;
        while (i < source.length && !(source[i] === '*' && source[i + 1] === '/')) {
          result += source[i] === '\n' ? '\n' : ' ';
          i++;
        }
        i++;
        continue;
      }

      result += ch;
    }
    return result;
  }

  private skipString(source: string, start: number): number {
    const quote = source[start];
    let i = start + 1;
    while (i < source.length) {
      if (source[i] === '\\') {
        i += 2;
        continue;
      }
      if (source[i] === quote) return i + 1;
      i++;
    }
    return source.length;
  }

  private findComponents(source: string): Array<{ name: string; start: number; end: number }> {
    const components: Array<{ name: string; start: number; end: number }> = [];
    const regex = /@ComponentV2\s*(?:export\s+)?struct\s+([A-Za-z_]\w*)\s*\{/g;
    let match;

    while ((match = regex.exec(source)) !== null) {
      const name = match[1];
      if (!name) continue;
      const openBrace = source.indexOf('{', match.index);
      const closeBrace = this.findMatchingBrace(source, openBrace);
      components.push({
        name,
        start: match.index,
        end: closeBrace,
      });
      regex.lastIndex = closeBrace + 1;
    }

    return components;
  }

  private findMatchingBrace(source: string, openIndex: number): number {
    let depth = 0;
    for (let i = openIndex; i < source.length; i++) {
      const ch = source[i];
      if (ch === '"' || ch === "'" || ch === '`') {
        i = this.skipString(source, i) - 1;
        continue;
      }
      if (ch === '{') depth++;
      if (ch === '}') {
        depth--;
        if (depth === 0) return i;
      }
    }
    throw new Error(`No matching brace at index ${openIndex}`);
  }

  private parseComponent(
    source: string,
    match: { name: string; start: number; end: number },
    filePath: string
  ): ComponentIR {
    const bodyStart = source.indexOf('{', match.start) + 1;
    const body = source.slice(bodyStart, match.end);

    const params = this.parseParams(body);
    const locals = this.parseLocals(body);
    const events = this.parseEvents(body);
    const styles = this.parseStyles(body);
    const builders = this.parseBuilders(body);
    this.parseStandaloneMonitors(body, locals);
    const buildMethod = this.findBuildMethod(body);

    if (!buildMethod) {
      throw new Error(`Component ${match.name} has no build method`);
    }

    const buildBody = this.parseBlock(buildMethod.body, this.makeContext(locals, params));

    return component(match.name, buildBody, {
      sourcePath: filePath,
      params,
      locals,
      events,
      styles,
      builders,
      isExported: true,
      decorators: ['ComponentV2'],
    });
  }

  private parseParams(body: string): ParamIR[] {
    const params: ParamIR[] = [];
    const regex = /@Param(?:\s+@Require)?\s+(?:private\s+)?([A-Za-z_]\w*)\??\s*:[^=\n]+(?:=\s*([^\n]+))?/g;
    let match;

    while ((match = regex.exec(body)) !== null) {
      const name = match[1] ?? '';
      const defaultValueStr = match[2]?.trim();
      const defaultValue = defaultValueStr ? this.parseExpr(defaultValueStr) : undefined;
      const fullMatch = match[0];
      const isRequired = fullMatch.includes('@Require');

      params.push(param(name, { isRequired, defaultValue }));
    }

    return params;
  }

  private parseLocals(body: string): LocalIR[] {
    const locals: LocalIR[] = [];
    const regex = /@Local(?:\s+@Monitor\(['"]([^'"]+)['"]\))?\s+(?:private\s+)?([A-Za-z_]\w*)\??\s*:[^=\n]+(?:=\s*([^\n]+))?/g;
    let match;

    while ((match = regex.exec(body)) !== null) {
      const monitor = match[1];
      const name = match[2] ?? '';
      const defaultValueStr = match[3]?.trim();
      const defaultValue = defaultValueStr ? this.parseExpr(defaultValueStr) : undefined;

      locals.push(local(name, { defaultValue, monitor }));
    }

    return locals;
  }

  private parseBuilders(body: string): BuilderIR[] {
    const builders: BuilderIR[] = [];
    const regex = /@Builder\s+(?:private\s+)?([A-Za-z_]\w*)\s*\(([^)]*)\)\s*\{/g;
    let match;

    while ((match = regex.exec(body)) !== null) {
      const name = match[1] ?? '';
      const paramsStr = match[2] ?? '';
      const openBrace = body.indexOf('{', match.index);
      const closeBrace = this.findMatchingBrace(body, openBrace);
      const builderBody = body.slice(openBrace + 1, closeBrace);

      const builderParams = this.parseMethodParams(paramsStr);
      const parsedBody = this.parseBlock(builderBody, new Map());

      builders.push(builder(name, parsedBody, { params: builderParams }));
      regex.lastIndex = closeBrace + 1;
    }

    return builders;
  }

  private parseEvents(body: string): ReturnType<typeof eventDef>[] {
    const events: ReturnType<typeof eventDef>[] = [];
    const regex = /@Event\s+([A-Za-z_]\w*)\s*:\s*\(([^)]*)\)\s*=>\s*void/g;
    let match;

    while ((match = regex.exec(body)) !== null) {
      const name = match[1];
      const paramsStr = match[2];
      if (!name) continue;

      const paramTypes = paramsStr
        ? paramsStr.split(',').map((p) => p.trim()).filter(Boolean)
        : [];
      events.push(eventDef(name, { paramTypes }));
    }

    return events;
  }

  private parseStyles(body: string): ReturnType<typeof style>[] {
    const styles: ReturnType<typeof style>[] = [];
    const regex = /@Styles\s+(?:private\s+)?([A-Za-z_]\w*)\s*\(\)\s*\{/g;
    let match;

    while ((match = regex.exec(body)) !== null) {
      const name = match[1];
      if (!name) continue;

      const openBrace = body.indexOf('{', match.index);
      const closeBrace = this.findMatchingBrace(body, openBrace);
      const styleBody = body.slice(openBrace + 1, closeBrace);

      const modifiers = this.parseModifierChain(styleBody);

      styles.push(style(name, modifiers));
      regex.lastIndex = closeBrace + 1;
    }

    return styles;
  }

  private parseModifierChain(source: string): ReturnType<typeof modifier>[] {
    const modifiers: ReturnType<typeof modifier>[] = [];
    let i = this.skipTrivia(source, 0);

    while (i < source.length && source[i] === '.') {
      const parsed = this.parseModifier(source, i);
      if (!parsed) break;
      modifiers.push(parsed.modifier);
      i = this.skipTrivia(source, parsed.next);
    }

    return modifiers;
  }

  private parseStandaloneMonitors(body: string, locals: ReturnType<typeof local>[]): void {
    const regex = /@Monitor\s*\(\s*['"]([^'"]+)['"]\s*\)\s*\n?\s*(?:private\s+)?([A-Za-z_]\w*)\s*\(/g;
    let match;

    while ((match = regex.exec(body)) !== null) {
      const fieldName = match[1];
      const methodName = match[2];
      if (!fieldName || !methodName) continue;

      const targetLocal = locals.find((l) => l.name === fieldName);
      if (targetLocal && !targetLocal.monitor) {
        (targetLocal as { monitor?: string }).monitor = methodName;
      }
    }
  }

  private parseMethodParams(signature: string): ParamIR[] {
    if (!signature.trim()) return [];

    const params: ParamIR[] = [];
    const parts = this.splitTopLevel(signature, ',');

    for (const part of parts) {
      const eqIndex = this.findTopLevel(part, '=');
      const left = eqIndex >= 0 ? part.slice(0, eqIndex).trim() : part.trim();
      const defaultValue = eqIndex >= 0 ? part.slice(eqIndex + 1).trim() : undefined;

      const nameMatch = left.match(/^([A-Za-z_]\w*)\??/);
      if (nameMatch && nameMatch[1]) {
        params.push(param(nameMatch[1], {
          defaultValue: defaultValue ? this.parseExpr(defaultValue) : undefined,
        }));
      }
    }

    return params;
  }

  private findBuildMethod(body: string): { body: string } | null {
    const regex = /build\s*\(\s*\)\s*\{/g;
    const match = regex.exec(body);
    if (!match) return null;

    const openBrace = body.indexOf('{', match.index);
    const closeBrace = this.findMatchingBrace(body, openBrace);
    return { body: body.slice(openBrace + 1, closeBrace) };
  }

  private parseBlock(source: string, context: Map<string, unknown>): NodeIR {
    const nodes: NodeIR[] = [];
    let i = 0;

    while (i < source.length) {
      i = this.skipTrivia(source, i);
      if (i >= source.length) break;

      if (this.startsKeyword(source, i, 'if')) {
        const parsed = this.parseIf(source, i, context);
        nodes.push(parsed.node);
        i = parsed.next;
        continue;
      }

      if (this.startsWithIdent(source, i, 'ForEach')) {
        const parsed = this.parseForEach(source, i, context);
        nodes.push(parsed.node);
        i = parsed.next;
        continue;
      }

      const parsed = this.parseStatement(source, i, context);
      if (parsed) {
        nodes.push(parsed.node);
        i = parsed.next;
        continue;
      }

      i = this.skipUnknownStatement(source, i);
    }

    return nodes.length === 1 ? nodes[0]! : fragment(nodes);
  }

  private parseIf(source: string, start: number, context: Map<string, unknown>): { node: NodeIR; next: number } {
    let i = start + 2;
    i = this.skipTrivia(source, i);

    if (source[i] !== '(') {
      return { node: fragment([]), next: this.skipUnknownStatement(source, start) };
    }

    const closeParen = this.findMatchingParen(source, i);
    const condition = source.slice(i + 1, closeParen);
    i = this.skipTrivia(source, closeParen + 1);

    if (source[i] !== '{') {
      return { node: fragment([]), next: this.skipUnknownStatement(source, start) };
    }

    const closeBrace = this.findMatchingBrace(source, i);
    const thenBody = source.slice(i + 1, closeBrace);
    i = this.skipTrivia(source, closeBrace + 1);

    const branches = [ifBranch(this.parseExpr(condition), this.parseBlock(thenBody, context))];
    let elseBranch: NodeIR | undefined;

    while (this.startsKeyword(source, i, 'else')) {
      i = this.skipTrivia(source, i + 4);

      if (this.startsKeyword(source, i, 'if')) {
        const ifParsed = this.parseIf(source, i, context);
        branches.push(...(ifParsed.node.kind === 'if' ? ifParsed.node.branches : []));
        if (ifParsed.node.kind === 'if' && ifParsed.node.elseBranch) {
          elseBranch = ifParsed.node.elseBranch;
        }
        i = ifParsed.next;
        break;
      }

      if (source[i] === '{') {
        const elseCloseBrace = this.findMatchingBrace(source, i);
        const elseBody = source.slice(i + 1, elseCloseBrace);
        elseBranch = this.parseBlock(elseBody, context);
        i = this.skipTrivia(source, elseCloseBrace + 1);
      }
      break;
    }

    return { node: ifStatement(branches, elseBranch), next: i };
  }

  private parseForEach(source: string, start: number, context: Map<string, unknown>): { node: NodeIR; next: number } {
    let i = start + 'ForEach'.length;
    i = this.skipTrivia(source, i);

    if (source[i] !== '(') {
      return { node: fragment([]), next: this.skipUnknownStatement(source, start) };
    }

    const closeParen = this.findMatchingParen(source, i);
    const args = source.slice(i + 1, closeParen);
    const parts = this.splitTopLevel(args, ',');

    const listExpr = this.parseExpr(parts[0] ?? '');
    const callback = parts.slice(1).join(',');

    const paramsMatch = callback.match(/\(?\s*([A-Za-z_]\w*)(?:\s*,\s*([A-Za-z_]\w*))?/);
    const itemName = paramsMatch?.[1] ?? 'item';
    const indexName = paramsMatch?.[2];

    const bodyOpen = callback.indexOf('{');
    if (bodyOpen < 0) {
      return { node: fragment([]), next: closeParen + 1 };
    }

    const bodyClose = this.findMatchingBrace(callback, bodyOpen);
    const body = callback.slice(bodyOpen + 1, bodyClose);

    const bodyNode = this.parseBlock(body, context);

    return {
      node: forEach(listExpr, bodyNode, { itemName, indexName }),
      next: closeParen + 1,
    };
  }

  private parseStatement(source: string, start: number, context: Map<string, unknown>): { node: NodeIR; next: number } | null {
    let i = start;
    let isThisCall = false;

    if (source.startsWith('this.', i)) {
      isThisCall = true;
      i += 5;
    }

    const ident = this.readIdentifier(source, i);
    if (!ident) return null;

    const name = ident.name;
    i = this.skipTrivia(source, ident.next);

    if (source[i] !== '(') return null;

    const closeParen = this.findMatchingParen(source, i);
    const argsText = source.slice(i + 1, closeParen);
    i = this.skipTrivia(source, closeParen + 1);

    let childBody = '';
    if (source[i] === '{') {
      const closeBrace = this.findMatchingBrace(source, i);
      childBody = source.slice(i + 1, closeBrace);
      i = this.skipTrivia(source, closeBrace + 1);
    }

    const modifiers: ModifierIR[] = [];
    while (source[i] === '.') {
      const parsed = this.parseModifier(source, i);
      if (!parsed) break;
      modifiers.push(parsed.modifier);
      i = this.skipTrivia(source, parsed.next);
    }

    if (isThisCall) {
      return {
        node: builderCall(name, {
          args: this.parseArgs(argsText).map((a) => a.value),
          modifiers,
        }),
        next: i,
      };
    }

    if (!this.nativeComponents.has(name)) {
      const props = this.parseProps(argsText);
      return {
        node: componentCall(name, { props, modifiers }),
        next: i,
      };
    }

    const children = childBody ? this.parseBlock(childBody, context) : null;
    const childArray = children?.kind === 'fragment' 
      ? [...children.children] 
      : children 
        ? [children] 
        : [];
    const args = this.parseArgs(argsText);

    return {
      node: element(name, { args, children: childArray, modifiers }),
      next: i,
    };
  }

  private parseModifier(source: string, start: number): { modifier: ModifierIR; next: number } | null {
    let i = start + 1;
    const ident = this.readIdentifier(source, i);
    if (!ident) return null;

    i = this.skipTrivia(source, ident.next);
    if (source[i] !== '(') return null;

    const closeParen = this.findMatchingParen(source, i);
    const argsText = source.slice(i + 1, closeParen);

    return {
      modifier: modifier(ident.name, this.parseArgs(argsText).map((a) => a.value)),
      next: closeParen + 1,
    };
  }

  private parseArgs(argsText: string): ArgIR[] {
    if (!argsText.trim()) return [];

    const args: ArgIR[] = [];
    const parts = this.splitTopLevel(argsText, ',');

    for (const part of parts) {
      const trimmed = part.trim();
      if (!trimmed) continue;

      const colonIndex = this.findTopLevel(trimmed, ':');
      if (colonIndex > 0 && /^[a-zA-Z_]\w*$/.test(trimmed.slice(0, colonIndex).trim())) {
        const name = trimmed.slice(0, colonIndex).trim();
        const value = this.parseExpr(trimmed.slice(colonIndex + 1).trim());
        args.push(arg(value, name));
      } else {
        args.push(arg(this.parseExpr(trimmed)));
      }
    }

    return args;
  }

  private parseProps(argsText: string): ReturnType<typeof prop>[] {
    const props: ReturnType<typeof prop>[] = [];
    const trimmed = argsText.trim();

    if (!trimmed.startsWith('{')) return props;

    const closeBrace = this.findMatchingBrace(trimmed, 0);
    const inner = trimmed.slice(1, closeBrace);
    const parts = this.splitTopLevel(inner, ',');

    for (const part of parts) {
      const colonIndex = this.findTopLevel(part, ':');
      if (colonIndex < 0) continue;

      const key = part.slice(0, colonIndex).trim().replace(/^['"]|['"]$/g, '');
      const valueExpr = part.slice(colonIndex + 1).trim();

      if (!key || valueExpr.includes('=>')) continue;
      props.push(prop(key, this.parseExpr(valueExpr)));
    }

    return props;
  }

  private parseExpr(expr: string): ExprIR {
    const trimmed = expr.trim();
    if (!trimmed) return literal(undefined);

    if (trimmed.startsWith("'") && trimmed.endsWith("'")) {
      return literal(trimmed.slice(1, -1));
    }
    if (trimmed.startsWith('"') && trimmed.endsWith('"')) {
      return literal(trimmed.slice(1, -1));
    }
    if (trimmed.startsWith('`') && trimmed.endsWith('`')) {
      return this.parseTemplateLiteral(trimmed);
    }
    if (/^-?\d+(\.\d+)?$/.test(trimmed)) {
      return literal(Number(trimmed));
    }
    if (trimmed === 'true') return literal(true);
    if (trimmed === 'false') return literal(false);
    if (trimmed === 'null') return literal(null);
    if (trimmed === 'undefined') return literal(undefined);

    if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
      const inner = trimmed.slice(1, -1);
      const elements = this.splitTopLevel(inner, ',');
      return { kind: 'array', elements: elements.map((e) => this.parseExpr(e)) };
    }

    if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
      return this.parseObjectExpr(trimmed);
    }

    const arrowIndex = this.findArrow(trimmed);
    if (arrowIndex > 0) {
      return this.parseArrowFunction(trimmed, arrowIndex);
    }

    if (trimmed.endsWith('++') || trimmed.endsWith('--')) {
      const op = trimmed.slice(-2);
      const operand = trimmed.slice(0, -2).trim();
      return {
        kind: 'unary',
        operator: op,
        operand: this.parseExpr(operand),
      };
    }

    const questionIndex = this.findTopLevel(trimmed, '?');
    if (questionIndex > 0) {
      const colonIndex = this.findTopLevel(trimmed.slice(questionIndex + 1), ':');
      if (colonIndex >= 0) {
        const condition = trimmed.slice(0, questionIndex).trim();
        const rest = trimmed.slice(questionIndex + 1);
        const colonPos = this.findTopLevel(rest, ':');
        const consequent = rest.slice(0, colonPos).trim();
        const alternate = rest.slice(colonPos + 1).trim();
        return {
          kind: 'conditional',
          condition: this.parseExpr(condition),
          consequent: this.parseExpr(consequent),
          alternate: this.parseExpr(alternate),
        };
      }
    }

    const binaryOps = ['===', '!==', '==', '!=', '<=', '>=', '<', '>', '+', '-', '*', '/', '%', '&&', '||'];
    for (const op of binaryOps) {
      const opIndex = this.findTopLevel(trimmed, op);
      if (opIndex > 0) {
        const left = trimmed.slice(0, opIndex).trim();
        const right = trimmed.slice(opIndex + op.length).trim();
        return {
          kind: 'binary',
          operator: op,
          left: this.parseExpr(left),
          right: this.parseExpr(right),
        };
      }
    }

    if (trimmed.startsWith('this.')) {
      const parenIndex = trimmed.indexOf('(');
      if (parenIndex > 0 && trimmed.endsWith(')')) {
        const calleeName = trimmed.slice(0, parenIndex);
        const argsStr = trimmed.slice(parenIndex + 1, -1);
        const args = this.splitTopLevel(argsStr, ',').map((a) => this.parseExpr(a));
        return {
          kind: 'call',
          callee: this.parseExpr(calleeName),
          args,
        };
      }
      
      const parts = trimmed.slice(5).split('.');
      let result: ExprIR = thisMember(parts[0]!);
      for (let i = 1; i < parts.length; i++) {
        result = member(result, parts[i]!);
      }
      return result;
    }

    if (/^[A-Za-z_]\w*$/.test(trimmed)) {
      return identifier(trimmed);
    }

    const parenIndex = trimmed.indexOf('(');
    if (parenIndex > 0 && trimmed.endsWith(')')) {
      const calleeName = trimmed.slice(0, parenIndex);
      const argsStr = trimmed.slice(parenIndex + 1, -1);
      const args = this.splitTopLevel(argsStr, ',').map((a) => this.parseExpr(a));
      return {
        kind: 'call',
        callee: this.parseExpr(calleeName),
        args,
      };
    }

    if (trimmed.includes('.') && !trimmed.startsWith('{')) {
      const parts = trimmed.split('.');
      let result: ExprIR = identifier(parts[0]!);
      for (let i = 1; i < parts.length; i++) {
        result = member(result, parts[i]!);
      }
      return result;
    }

    return literal(trimmed);
  }

  private parseObjectExpr(source: string): ExprIR {
    const inner = source.slice(1, -1);
    const parts = this.splitTopLevel(inner, ',');
    const properties: Array<{ key: string; value: ExprIR }> = [];

    for (const part of parts) {
      const colonIndex = this.findTopLevel(part, ':');
      if (colonIndex > 0) {
        const key = part.slice(0, colonIndex).trim();
        const value = part.slice(colonIndex + 1).trim();
        properties.push({ key, value: this.parseExpr(value) });
      }
    }

    return { kind: 'object', properties };
  }

  private parseTemplateLiteral(source: string): ExprIR {
    const content = source.slice(1, -1);
    const parts: (string | ExprIR)[] = [];
    let i = 0;
    let currentText = '';

    while (i < content.length) {
      if (content[i] === '$' && content[i + 1] === '{') {
        if (currentText) {
          parts.push(currentText);
          currentText = '';
        }
        i += 2;
        let depth = 0;
        const exprStart = i;
        while (i < content.length) {
          if (content[i] === '{') depth++;
          if (content[i] === '}') {
            if (depth === 0) break;
            depth--;
          }
          i++;
        }
        const expr = content.slice(exprStart, i);
        parts.push(this.parseExpr(expr));
        i++;
      } else {
        currentText += content[i];
        i++;
      }
    }

    if (currentText) {
      parts.push(currentText);
    }

    return { kind: 'template-literal', parts };
  }

  private makeContext(locals: LocalIR[], params: ParamIR[]): Map<string, unknown> {
    const context = new Map<string, unknown>();
    for (const local of locals) {
      context.set(local.name, local.defaultValue);
    }
    for (const param of params) {
      context.set(param.name, param.defaultValue);
    }
    return context;
  }

  private readIdentifier(source: string, start: number): { name: string; next: number } | null {
    const match = source.slice(start).match(/^[$A-Za-z_][$A-Za-z0-9_]*/);
    if (!match) return null;
    return { name: match[0], next: start + match[0].length };
  }

  private startsWithIdent(source: string, index: number, ident: string): boolean {
    return (
      source.startsWith(ident, index) &&
      !/[A-Za-z0-9_$]/.test(source[index + ident.length] ?? '')
    );
  }

  private startsKeyword(source: string, index: number, keyword: string): boolean {
    if (!source.startsWith(keyword, index)) return false;
    const before = source[index - 1] ?? '';
    const after = source[index + keyword.length] ?? '';
    return !/[A-Za-z0-9_$]/.test(before) && !/[A-Za-z0-9_$]/.test(after);
  }

  private skipTrivia(source: string, index: number): number {
    let i = index;
    while (i < source.length && /[\s;]/.test(source[i]!)) i++;
    return i;
  }

  private skipUnknownStatement(source: string, start: number): number {
    let i = start;
    while (i < source.length) {
      const ch = source[i];
      if (ch === '"' || ch === "'" || ch === '`') {
        i = this.skipString(source, i);
        continue;
      }
      if (ch === ';' || ch === '\n') return i + 1;
      if (ch === '{') return this.findMatchingBrace(source, i) + 1;
      i++;
    }
    return source.length;
  }

  private splitTopLevel(text: string, delimiter: string): string[] {
    const parts: string[] = [];
    let start = 0;
    let depth = 0;

    for (let i = 0; i < text.length; i++) {
      const ch = text[i]!;
      if (ch === '"' || ch === "'" || ch === '`') {
        i = this.skipString(text, i) - 1;
        continue;
      }
      if ('([{'.includes(ch)) depth++;
      else if (')]}'.includes(ch)) depth--;
      else if (ch === delimiter && depth === 0) {
        parts.push(text.slice(start, i).trim());
        start = i + 1;
      }
    }

    const tail = text.slice(start).trim();
    if (tail) parts.push(tail);

    return parts;
  }

  private findTopLevel(text: string, target: string): number {
    let depth = 0;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i]!;
      if (ch === '"' || ch === "'" || ch === '`') {
        i = this.skipString(text, i) - 1;
        continue;
      }
      if ('([{'.includes(ch)) depth++;
      else if (')]}'.includes(ch)) depth--;
      else if (ch === target && depth === 0) return i;
    }
    return -1;
  }

  private findMatchingParen(source: string, openIndex: number): number {
    let depth = 0;
    for (let i = openIndex; i < source.length; i++) {
      const ch = source[i]!;
      if (ch === '"' || ch === "'" || ch === '`') {
        i = this.skipString(source, i) - 1;
        continue;
      }
      if (ch === '(') depth++;
      if (ch === ')') {
        depth--;
        if (depth === 0) return i;
      }
    }
    throw new Error(`No matching ) at index ${openIndex}`);
  }

  private findArrow(source: string): number {
    let depth = 0;
    for (let i = 0; i < source.length - 1; i++) {
      const ch = source[i]!;
      if (ch === '"' || ch === "'" || ch === '`') {
        i = this.skipString(source, i) - 1;
        continue;
      }
      if ('([{'.includes(ch)) depth++;
      else if (')]}'.includes(ch)) depth--;
      else if (ch === '=' && source[i + 1] === '>' && depth === 0) {
        return i;
      }
    }
    return -1;
  }

  private parseArrowFunction(source: string, arrowIndex: number): ExprIR {
    const paramsStr = source.slice(0, arrowIndex).trim();
    const bodyStr = source.slice(arrowIndex + 2).trim();

    const params: ParamIR[] = [];
    if (paramsStr.startsWith('(') && paramsStr.endsWith(')')) {
      const inner = paramsStr.slice(1, -1).trim();
      if (inner) {
        const paramParts = this.splitTopLevel(inner, ',');
        for (const p of paramParts) {
          const trimmed = p.trim();
          const nameMatch = trimmed.match(/^([A-Za-z_]\w*)/);
          if (nameMatch && nameMatch[1]) {
            params.push(param(nameMatch[1]));
          }
        }
      }
    } else if (paramsStr) {
      params.push(param(paramsStr));
    }

    let body: ExprIR | { kind: 'block'; statements: ExprIR[] };
    if (bodyStr.startsWith('{') && bodyStr.endsWith('}')) {
      const bodyContent = bodyStr.slice(1, -1).trim();
      body = {
        kind: 'block',
        statements: bodyContent ? [this.parseExpr(bodyContent)] : [],
      };
    } else {
      body = this.parseExpr(bodyStr);
    }

    return {
      kind: 'arrow-function',
      params,
      body,
    };
  }
}
