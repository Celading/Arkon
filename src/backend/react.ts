import type { ComponentIR, NodeIR, ElementIR, TextIR, ModifierIR, ExprIR, ComponentCallIR, BuilderCallIR, ForEachIR, IfIR, BuilderIR, WebUIMetadata } from '../ir/types.js';
import { isStyleModifier, isEventModifier } from '../ir/types.js';
import { globals, resolveGlobal } from '../ir/globals.js';

export interface ReactBackendOptions {
  indent?: string;
  importSource?: string;
  componentRegistry?: Map<string, ComponentIR>;
  maxInlineDepth?: number;
}

export class ReactBackend {
  private readonly indent: string;
  private readonly importSource: string;
  private componentRegistry: Map<string, ComponentIR>;
  private readonly maxInlineDepth: number;
  private builders: Map<string, BuilderIR> = new Map();
  private componentLocals: Map<string, unknown> = new Map();
  private componentParams: Map<string, unknown> = new Map();
  private builderParamValues: Map<string, unknown> = new Map();
  private usedHooks: Set<string> = new Set();
  private usedComponents: Set<string> = new Set();

  constructor(options?: ReactBackendOptions) {
    this.indent = options?.indent ?? '  ';
    this.importSource = options?.importSource ?? 'react';
    this.componentRegistry = options?.componentRegistry ?? new Map();
    this.maxInlineDepth = options?.maxInlineDepth ?? 4;
  }

  setComponentRegistry(components: Map<string, ComponentIR>): void {
    this.componentRegistry = components;
  }

  generate(component: ComponentIR): string {
    this.builders = new Map();
    this.componentLocals = new Map();
    this.componentParams = new Map();
    this.builderParamValues = new Map();
    this.usedHooks = new Set();
    this.usedComponents = new Set();

    for (const builder of component.builders) {
      this.builders.set(builder.name, builder);
    }

    for (const local of component.locals) {
      if (local.defaultValue) {
        this.componentLocals.set(local.name, this.evalExpr(local.defaultValue));
      }
    }

    for (const param of component.params) {
      if (param.defaultValue) {
        this.componentParams.set(param.name, this.evalExpr(param.defaultValue));
      }
    }

    let body = this.renderNode(component.build, 1);

    // Inject component-level WebUI metadata into the root element
    if (component.webui) {
      const compWebuiProps = this.renderWebuiProps(component.webui);
      if (compWebuiProps.length > 0) {
        const tagEnd = body.indexOf('>');
        if (tagEnd !== -1) {
          body = body.slice(0, tagEnd) + ' ' + compWebuiProps.join('') + body.slice(tagEnd);
        }
      }
    }

    const imports = this.generateImports();

    return `${imports}

export function ${component.name}() {
${body}
}
`;
  }

  private generateImports(): string {
    const lines: string[] = [];
    
    const reactImports: string[] = [];
    if (this.usedHooks.has('useState')) {
      reactImports.push('useState');
    }
    if (this.usedHooks.has('useEffect')) {
      reactImports.push('useEffect');
    }
    if (this.usedHooks.has('useRef')) {
      reactImports.push('useRef');
    }
    
    if (reactImports.length > 0) {
      lines.push(`import { ${reactImports.join(', ')} } from '${this.importSource}';`);
    } else {
      lines.push(`import React from '${this.importSource}';`);
    }

    if (this.usedComponents.size > 0) {
      const components = Array.from(this.usedComponents).sort();
      lines.push(`import { ${components.join(', ')} } from './components';`);
    }

    return lines.join('\n');
  }

  private renderNode(node: NodeIR, depth: number): string {
    switch (node.kind) {
      case 'element':
        return this.renderElement(node, depth);
      case 'text':
        return this.renderText(node, depth);
      case 'fragment':
        const children = node.children.map((child) => this.renderNode(child, depth));
        return children.join('\n');
      case 'builder-call':
        return this.renderBuilderCall(node, depth);
      case 'component-call':
        return this.renderComponentCall(node, depth);
      case 'for-each':
        return this.renderForEach(node, depth);
      case 'if':
        return this.renderIf(node, depth);
      default:
        return this.indentLine(`{/* unsupported: ${(node as { kind: string }).kind} */}`, depth);
    }
  }

  private renderElement(element: ElementIR, depth: number): string {
    const tag = this.tagFor(element.name);
    this.usedComponents.add(element.name);

    const props = this.renderProps(element);
    const children = element.children.map((child) => this.renderNode(child, depth + 1));

    if (element.children.length === 0 && !this.hasChildren(element)) {
      return this.indentLine(`<${tag}${props} />`, depth);
    }

    const lines: string[] = [];
    lines.push(this.indentLine(`<${tag}${props}>`, depth));
    
    if (this.hasTextContent(element)) {
      const text = this.extractTextFromElement(element);
      lines.push(this.indentLine(text, depth + 1));
    }
    
    lines.push(...children);
    lines.push(this.indentLine(`</${tag}>`, depth));

    return lines.join('\n');
  }

  private renderText(node: TextIR, depth: number): string {
    return this.indentLine(this.exprToCode(node.content), depth);
  }

  private renderForEach(node: ForEachIR, depth: number): string {
    const listExpr = this.exprToCode(node.list);
    return this.indentLine(
      `{${listExpr}.map((${node.itemName}, index) => (`,
      depth
    ) + '\n' +
    this.renderNode(node.body, depth + 1) + '\n' +
    this.indentLine(`))}`, depth);
  }

  private renderIf(node: IfIR, depth: number): string {
    const lines: string[] = [];
    
    for (let i = 0; i < node.branches.length; i++) {
      const branch = node.branches[i]!;
      const condExpr = this.exprToCode(branch.condition);
      
      if (i === 0) {
        lines.push(this.indentLine(`{${condExpr} ? (`, depth));
      } else {
        lines.push(this.indentLine(`: ${condExpr} ? (`, depth));
      }
      lines.push(this.renderNode(branch.body, depth + 1));
      lines.push(this.indentLine(`)`, depth));
    }

    if (node.elseBranch) {
      lines.push(this.indentLine(`: (`, depth));
      lines.push(this.renderNode(node.elseBranch, depth + 1));
      lines.push(this.indentLine(`)`, depth));
    }

    lines.push(this.indentLine(`}`, depth));

    return lines.join('\n');
  }

  private renderBuilderCall(node: BuilderCallIR, depth: number): string {
    const builder = this.builders.get(node.builderName);
    if (builder) {
      const savedLocals = new Map(this.componentLocals);
      const savedBuilderParams = new Map(this.builderParamValues);

      for (let i = 0; i < builder.params.length; i++) {
        const param = builder.params[i]!;
        let value: unknown;
        if (i < node.args.length && node.args[i]) {
          value = this.evalExpr(node.args[i]);
        } else if (param.defaultValue !== undefined && param.defaultValue !== null) {
          value = typeof param.defaultValue === 'object' && 'kind' in (param.defaultValue as unknown as Record<string, unknown>)
            ? this.evalExpr(param.defaultValue as ExprIR)
            : this.parseLiteral(param.defaultValue);
        }
        if (value !== undefined) {
          this.componentLocals.set(param.name, value);
          this.builderParamValues.set(param.name, value);
        }
      }

      const result = this.renderNode(builder.body, depth);

      this.componentLocals = savedLocals;
      this.builderParamValues = savedBuilderParams;
      return result;
    }
    return this.indentLine(`{/* Builder: ${node.builderName} */}`, depth);
  }

  private renderComponentCall(node: ComponentCallIR, depth: number): string {
    const comp = this.componentRegistry.get(node.componentName);
    if (comp && depth <= this.maxInlineDepth) {
      return this.renderComponentInline(comp, node, depth);
    }

    const props: string[] = [];
    for (const prop of node.props) {
      const value = this.exprToCode(prop.value);
      props.push(`${prop.name}={${value}}`);
    }

    const propsStr = props.length > 0 ? ' ' + props.join(' ') : '';
    const children = node.children.map((child) => this.renderNode(child, depth + 1));

    if (children.length === 0) {
      return this.indentLine(`<${node.componentName}${propsStr} />`, depth);
    }

    const lines: string[] = [];
    lines.push(this.indentLine(`<${node.componentName}${propsStr}>`, depth));
    lines.push(...children);
    lines.push(this.indentLine(`</${node.componentName}>`, depth));
    return lines.join('\n');
  }

  private renderComponentInline(comp: ComponentIR, call: ComponentCallIR, depth: number): string {
    const savedParams = new Map(this.componentParams);
    const savedLocals = new Map(this.componentLocals);
    const savedBuilders = new Map(this.builders);

    for (const param of comp.params) {
      if (param.defaultValue !== undefined && param.defaultValue !== null) {
        const defaultVal = typeof param.defaultValue === 'object' && 'kind' in (param.defaultValue as unknown as Record<string, unknown>)
          ? this.evalExpr(param.defaultValue as ExprIR)
          : this.parseLiteral(param.defaultValue);
        this.componentParams.set(param.name, defaultVal);
        this.componentLocals.set(param.name, defaultVal);
      }
    }

    for (const prop of call.props) {
      const value = this.evalExpr(prop.value);
      this.componentParams.set(prop.name, value);
      this.componentLocals.set(prop.name, value);
    }

    for (const builder of comp.builders) {
      this.builders.set(builder.name, builder);
    }

    const result = this.renderNode(comp.build, depth);

    this.componentParams = savedParams;
    this.componentLocals = savedLocals;
    this.builders = savedBuilders;

    return result;
  }

  private parseLiteral(value: unknown): unknown {
    if (typeof value !== 'string') return value;
    if (value === 'true') return true;
    if (value === 'false') return false;
    if (value === 'undefined') return undefined;
    if (value === 'null') return null;
    if (/^-?\d+(\.\d+)?$/.test(value)) return Number(value);
    return value;
  }

  private renderProps(element: ElementIR): string {
    const props: string[] = [];
    const styles: Record<string, string> = this.baseStylesForElement(element);

    for (const mod of element.modifiers) {
      this.applyModifier(styles, props, mod);
    }

    if (Object.keys(styles).length > 0) {
      const styleStr = Object.entries(styles)
        .map(([k, v]) => `${k}: ${this.formatStyleValue(v)}`)
        .join(', ');
      props.push(`style={{ ${styleStr} }}`);
    }

    // Emit data-arkon-* props for WebUI metadata
    if (element.webui) {
      props.push(...this.renderWebuiProps(element.webui));
    }

    if (props.length === 0) {
      return '';
    }
    return ' ' + props.join(' ');
  }

  private baseStylesForElement(element: ElementIR): Record<string, string> {
    const styles: Record<string, string> = {};

    for (const arg of element.args) {
      if (arg.value.kind === 'object') {
        for (const prop of arg.value.properties) {
          if (prop.key === 'space') {
            styles['gap'] = this.cssLength(this.evalExpr(prop.value));
          }
          if (prop.key === 'direction') {
            const val = this.evalExpr(prop.value);
            styles['flexDirection'] = val === 'Column' || val === '1' ? 'column' : 'row';
          }
        }
      }
    }

    if (element.name === 'Flex') {
      styles['display'] = 'flex';
    }

    return styles;
  }

  private formatStyleValue(value: string): string {
    if (value.endsWith('px') || value.endsWith('%')) {
      return `'${value}'`;
    }
    if (/^\d+(\.\d+)?$/.test(value)) {
      return value;
    }
    if (/^#[0-9A-Fa-f]+$/.test(value)) {
      return `'${value}'`;
    }
    if (/^(flex|center|stretch|space-between|space-around|space-evenly|flex-start|flex-end)$/.test(value)) {
      return `'${value}'`;
    }
    return `'${value}'`;
  }

  private applyModifier(
    styles: Record<string, string>,
    props: string[],
    modifier: ModifierIR
  ): void {
    const value = modifier.args[0] ? this.evalExpr(modifier.args[0]) : undefined;

    if (isStyleModifier(modifier.name)) {
      switch (modifier.name) {
        case 'width':
          styles['width'] = this.cssLength(value);
          break;
        case 'height':
          styles['height'] = this.cssLength(value);
          break;
        case 'minWidth':
          styles['minWidth'] = this.cssLength(value);
          break;
        case 'maxWidth':
          styles['maxWidth'] = this.cssLength(value);
          break;
        case 'minHeight':
          styles['minHeight'] = this.cssLength(value);
          break;
        case 'maxHeight':
          styles['maxHeight'] = this.cssLength(value);
          break;
        case 'padding':
          styles['padding'] = this.cssBox(value);
          break;
        case 'margin':
          styles['margin'] = this.cssBox(value);
          break;
        case 'backgroundColor':
          styles['backgroundColor'] = this.cssColor(value);
          break;
        case 'borderRadius':
          styles['borderRadius'] = this.cssRadius(value);
          break;
        case 'borderWidth':
          styles['borderWidth'] = this.cssLength(value);
          break;
        case 'borderColor':
          styles['borderColor'] = this.cssColor(value);
          break;
        case 'fontColor':
          styles['color'] = this.cssColor(value);
          break;
        case 'fontSize':
          styles['fontSize'] = this.cssLength(value);
          break;
        case 'fontWeight':
          styles['fontWeight'] = String(value);
          break;
        case 'lineHeight':
          styles['lineHeight'] = this.cssLength(value);
          break;
        case 'letterSpacing':
          styles['letterSpacing'] = this.cssLength(value);
          break;
        case 'textAlign':
          styles['textAlign'] = this.cssTextAlign(value);
          break;
        case 'opacity':
          styles['opacity'] = String(value);
          break;
        case 'flexGrow':
          styles['flexGrow'] = String(value);
          break;
        case 'flexShrink':
          styles['flexShrink'] = String(value);
          break;
        case 'flexBasis':
          styles['flexBasis'] = this.cssLength(value);
          break;
        case 'justifyContent':
          styles['justifyContent'] = this.cssJustify(value);
          break;
        case 'alignItems':
          styles['alignItems'] = this.cssAlign(value);
          break;
        case 'position':
          styles['position'] = String(value);
          break;
        case 'zIndex':
          styles['zIndex'] = String(value);
          break;
        case 'overflow':
          styles['overflow'] = String(value);
          break;
        case 'shadow':
          styles['boxShadow'] = this.cssShadow(value);
          break;
      }
    }

    if (isEventModifier(modifier.name)) {
      const handler = this.exprToCode(modifier.args[0]);
      switch (modifier.name) {
        case 'onClick':
          props.push(`onClick={${handler}}`);
          break;
        case 'onAppear':
          props.push(`onMount={${handler}}`);
          break;
        case 'onChange':
          props.push(`onChange={${handler}}`);
          break;
        case 'onFocus':
          props.push(`onFocus={${handler}}`);
          break;
        case 'onBlur':
          props.push(`onBlur={${handler}}`);
          break;
      }
    }
  }

  private tagFor(name: string): string {
    const mapping: Record<string, string> = {
      Column: 'div',
      Row: 'div',
      Flex: 'div',
      Stack: 'div',
      Scroll: 'div',
      Grid: 'div',
      List: 'div',
      ListItem: 'div',
      WaterFlow: 'div',
      Swiper: 'div',
      Refresh: 'div',
      SideBarContainer: 'div',
      Navigation: 'nav',
      NavRouter: 'nav',
      NavDestination: 'div',
      Text: 'span',
      Span: 'span',
      ImageSpan: 'span',
      Button: 'button',
      Image: 'img',
      Divider: 'hr',
      TextInput: 'input',
      TextArea: 'textarea',
      Toggle: 'input',
      Slider: 'input',
      Progress: 'progress',
      LoadingProgress: 'progress',
      Video: 'video',
      Canvas: 'canvas',
      Blank: 'div',
      AlphabetIndexer: 'div',
      Marquee: 'marquee',
      RichEditor: 'div',
      SymbolGlyph: 'span',
    };
    return mapping[name] || 'div';
  }

  private hasChildren(element: ElementIR): boolean {
    return element.children.length > 0 || this.hasTextContent(element);
  }

  private hasTextContent(element: ElementIR): boolean {
    if (element.args.length === 0) return false;
    const firstArg = element.args[0]?.value;
    if (!firstArg) return false;
    if (firstArg.kind === 'object') return false;
    const textComponents = ['Text', 'Button', 'Span', 'ImageSpan', 'Marquee'];
    return textComponents.includes(element.name);
  }

  private extractTextFromElement(element: ElementIR): string {
    if (element.args.length > 0 && element.args[0]?.value) {
      const expr = element.args[0].value;
      if (expr.kind === 'literal' && typeof expr.value === 'string') {
        return expr.value;
      }
      if (expr.kind === 'template-literal') {
        return `{${this.renderTemplateLiteral(expr)}}`;
      }
      return `{${this.exprToCode(expr)}}`;
    }
    return '';
  }

  private renderTemplateLiteral(expr: import('../ir/types.js').TemplateLiteralIR): string {
    const parts = expr.parts.map((part) => {
      if (typeof part === 'string') {
        return part;
      }
      return `\${${this.exprToCode(part)}}`;
    });
    return `\`${parts.join('')}\``;
  }

  private exprToCode(expr: ExprIR | undefined): string {
    if (!expr) return 'undefined';

    switch (expr.kind) {
      case 'literal':
        return JSON.stringify(expr.value);
      case 'identifier':
        if (this.builderParamValues.has(expr.name)) {
          return JSON.stringify(this.builderParamValues.get(expr.name));
        }
        return expr.name;
      case 'member':
        if (expr.object.kind === 'identifier' && expr.object.name === 'this') {
          return expr.property;
        }
        return `${this.exprToCode(expr.object)}.${expr.property}`;
      case 'template-literal':
        return '`' + expr.parts
          .map((part) => (typeof part === 'string' ? part : `\${${this.exprToCode(part)}}`))
          .join('') + '`';
      case 'conditional':
        return `${this.exprToCode(expr.condition)} ? ${this.exprToCode(expr.consequent)} : ${this.exprToCode(expr.alternate)}`;
      case 'binary':
        return `(${this.exprToCode(expr.left)} ${expr.operator} ${this.exprToCode(expr.right)})`;
      case 'call':
        return `${this.exprToCode(expr.callee)}(${expr.args.map((a) => this.exprToCode(a)).join(', ')})`;
      case 'array':
        return `[${expr.elements.map((e) => this.exprToCode(e)).join(', ')}]`;
      case 'object':
        const props = expr.properties.map((p) => `${p.key}: ${this.exprToCode(p.value)}`).join(', ');
        return `{ ${props} }`;
      default:
        return 'undefined';
    }
  }

  private evalExpr(expr: ExprIR | undefined): unknown {
    if (!expr) return undefined;

    switch (expr.kind) {
      case 'literal':
        return expr.value;
      case 'identifier':
        const name = expr.name;
        if (this.componentLocals.has(name)) {
          return this.componentLocals.get(name);
        }
        if (this.componentParams.has(name)) {
          return this.componentParams.get(name);
        }
        const globalValue = resolveGlobal(name);
        if (globalValue !== undefined) {
          return globalValue;
        }
        return name;
      case 'member':
        return this.evalMember(expr);
      case 'array':
        return expr.elements.map((e) => this.evalExpr(e));
      case 'object':
        const objResult: Record<string, unknown> = {};
        for (const prop of expr.properties) {
          objResult[prop.key] = this.evalExpr(prop.value);
        }
        return objResult;
      default:
        return undefined;
    }
  }

  private evalMember(expr: import('../ir/types.js').MemberIR): unknown {
    const objName = this.getIdentifierName(expr.object);

    if (objName === 'this') {
      if (this.componentLocals.has(expr.property)) {
        return this.componentLocals.get(expr.property);
      }
      if (this.componentParams.has(expr.property)) {
        return this.componentParams.get(expr.property);
      }
    }

    if (objName === 'Style') {
      return (globals.Style as unknown as Record<string, unknown>)[expr.property];
    }

    if (objName === 'Color') {
      return globals.Color[expr.property];
    }

    const obj = this.evalExpr(expr.object);
    if (typeof obj === 'object' && obj !== null && expr.property in obj) {
      return (obj as unknown as Record<string, unknown>)[expr.property];
    }
    return `${String(obj)}.${expr.property}`;
  }

  private getIdentifierName(expr: ExprIR): string | null {
    if (expr.kind === 'identifier') {
      return expr.name;
    }
    return null;
  }

  private indentLine(text: string, depth: number): string {
    return this.indent.repeat(depth) + text;
  }

  private cssLength(value: unknown): string {
    if (typeof value === 'number') {
      return `${value}px`;
    }
    return String(value);
  }

  private cssBox(value: unknown): string {
    if (typeof value === 'number') {
      return `${value}px`;
    }
    if (typeof value === 'string') {
      return value;
    }
    return String(value);
  }

  private cssColor(value: unknown): string {
    if (typeof value === 'string') {
      return value;
    }
    return String(value);
  }

  private cssRadius(value: unknown): string {
    if (typeof value === 'number') {
      return `${value}px`;
    }
    return String(value);
  }

  private cssJustify(value: unknown): string {
    const mapping: Record<string, string> = {
      '1': 'flex-start',
      '2': 'center',
      '3': 'flex-end',
      '4': 'space-between',
      '5': 'space-around',
      '6': 'space-evenly',
    };
    if (typeof value === 'string' || typeof value === 'number') {
      return mapping[String(value)] || String(value);
    }
    return String(value);
  }

  private cssAlign(value: unknown): string {
    const mapping: Record<string, string> = {
      '1': 'flex-start',
      '2': 'center',
      '3': 'flex-end',
      '4': 'stretch',
    };
    if (typeof value === 'string' || typeof value === 'number') {
      return mapping[String(value)] || String(value);
    }
    return String(value);
  }

  private cssTextAlign(value: unknown): string {
    const mapping: Record<string, string> = {
      '0': 'start',
      '1': 'center',
      '2': 'end',
    };
    if (typeof value === 'string' || typeof value === 'number') {
      return mapping[String(value)] || String(value);
    }
    return String(value);
  }

  private cssShadow(value: unknown): string {
    if (typeof value === 'object' && value !== null) {
      const obj = value as unknown as Record<string, unknown>;
      const x = obj['dx'] ?? 0;
      const y = obj['dy'] ?? 0;
      const blur = obj['radius'] ?? 0;
      const color = obj['color'] ?? '#000';
      return `${x}px ${y}px ${blur}px ${color}`;
    }
    return String(value);
  }

  private renderWebuiProps(webui: WebUIMetadata): string[] {
    const props: string[] = [];

    if (webui.identity) {
      if ('componentId' in webui.identity && webui.identity.componentId) {
        props.push(`data-arkon-component-id="${webui.identity.componentId}"`);
      }
      if ('stableName' in webui.identity && webui.identity.stableName) {
        props.push(`data-arkon-stable-name="${webui.identity.stableName}"`);
      }
      if ('sourceKey' in webui.identity && webui.identity.sourceKey) {
        props.push(`data-arkon-source-key="${webui.identity.sourceKey}"`);
      }
      if ('nodeId' in webui.identity && webui.identity.nodeId) {
        props.push(`data-arkon-node-id="${webui.identity.nodeId}"`);
      }
      if ('key' in webui.identity && webui.identity.key) {
        props.push(`data-arkon-key="${webui.identity.key}"`);
      }
    }

    if (webui.renderMode) {
      props.push(`data-arkon-render-mode="${webui.renderMode}"`);
    }

    if (webui.actions && webui.actions.length > 0) {
      const actionNames = webui.actions.map(a => a.name).join(',');
      props.push(`data-arkon-actions="${actionNames}"`);
      for (const action of webui.actions) {
        if (action.event) {
          props.push(`data-arkon-action-${action.name}-event="${action.event}"`);
        }
      }
    }

    if (webui.island) {
      if (webui.island.islandId) {
        props.push(`data-arkon-island-id="${webui.island.islandId}"`);
      }
      if (webui.island.resumeKey) {
        props.push(`data-arkon-resume-key="${webui.island.resumeKey}"`);
      }
      if (webui.island.activation) {
        props.push(`data-arkon-activation="${webui.island.activation}"`);
      }
    }

    return props;
  }
}
