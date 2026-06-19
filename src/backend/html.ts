import type { ComponentIR, NodeIR, ElementIR, TextIR, ModifierIR, ExprIR, ComponentCallIR, BuilderCallIR, ForEachIR, IfIR, BuilderIR, WebUIMetadata } from '../ir/types.js';
import { isStyleModifier, isEventModifier } from '../ir/types.js';
import { globals, resolveGlobal } from '../ir/globals.js';

export interface HtmlBackendOptions {
  indent?: string;
  componentRegistry?: Map<string, ComponentIR>;
  maxInlineDepth?: number;
}

export class HtmlBackend {
  private readonly indent: string;
  private builders: Map<string, BuilderIR> = new Map();
  private componentLocals: Map<string, unknown> = new Map();
  private componentParams: Map<string, unknown> = new Map();
  private stateVariables: Map<string, unknown> = new Map();
  private componentRegistry: Map<string, ComponentIR>;
  private readonly maxInlineDepth: number;

  constructor(options?: HtmlBackendOptions) {
    this.indent = options?.indent ?? '  ';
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
    this.stateVariables = new Map();
    
    for (const builder of component.builders) {
      this.builders.set(builder.name, builder);
    }
    
    for (const local of component.locals) {
      if (local.defaultValue) {
        const value = this.evalExpr(local.defaultValue);
        this.componentLocals.set(local.name, value);
        this.stateVariables.set(local.name, value);
      }
    }
    
    for (const param of component.params) {
      if (param.defaultValue) {
        this.componentParams.set(param.name, this.evalExpr(param.defaultValue));
      }
    }
    
    const body = this.renderNode(component.build, 1);

    // Inject component-level WebUI metadata into the root element
    let finalBody = body;
    if (component.webui) {
      const compWebuiAttrs = this.renderWebuiAttrs(component.webui);
      if (compWebuiAttrs.length > 0) {
        // Find the first opening tag and inject component-level data-arkon-* attributes
        const tagEnd = finalBody.indexOf('>');
        if (tagEnd !== -1) {
          finalBody = finalBody.slice(0, tagEnd) + ' ' + compWebuiAttrs.join('') + finalBody.slice(tagEnd);
        }
      }
    }

    return this.pageShell(component.name, finalBody);
  }

  private renderNode(node: NodeIR, depth: number): string {
    switch (node.kind) {
      case 'element':
        return this.renderElement(node, depth);
      case 'text':
        return this.renderText(node, depth);
      case 'fragment':
        return node.children.map((child) => this.renderNode(child, depth)).join('\n');
      case 'component-call':
        return this.renderComponentCall(node, depth);
      case 'builder-call':
        return this.renderBuilderCall(node, depth);
      case 'for-each':
        return this.renderForEach(node, depth);
      case 'if':
        return this.renderIf(node, depth);
      default:
        return this.indentLine(`<!-- unsupported: ${(node as { kind: string }).kind} -->`, depth);
    }
  }

  private renderElement(element: ElementIR, depth: number): string {
    const tag = this.tagFor(element.name);
    const attrs = this.renderAttrs(element);
    const children = element.children.map((child) => this.renderNode(child, depth + 1));

    if (element.name === 'Image') {
      const label = this.imageLabel(element.args[0]?.value);
      return this.indentLine(`<div${attrs}><span>${this.escapeHtml(label)}</span></div>`, depth);
    }

    if (element.name === 'SymbolGlyph') {
      const label = this.iconLabel(element.args[0]?.value);
      return this.indentLine(`<span${attrs}>${this.escapeHtml(label)}</span>`, depth);
    }

    if (element.name === 'Slider') {
      return this.indentLine(`<input${attrs} type="range" min="0" max="100" value="45" />`, depth);
    }

    if (element.name === 'Divider') {
      return this.indentLine(`<hr${attrs} />`, depth);
    }

    if (element.name === 'Tabs') {
      const tabsAttrs = attrs + ' role="tablist"';
      if (children.length === 0) {
        return this.indentLine(`<div${tabsAttrs}></div>`, depth);
      }
      return [
        this.indentLine(`<div${tabsAttrs}>`, depth),
        children.join('\n'),
        this.indentLine(`</div>`, depth),
      ].join('\n');
    }

    if (element.name === 'TabContent') {
      const tabAttrs = attrs + ' role="tabpanel"';
      if (children.length === 0) {
        return this.indentLine(`<div${tabAttrs}></div>`, depth);
      }
      return [
        this.indentLine(`<div${tabAttrs}>`, depth),
        children.join('\n'),
        this.indentLine(`</div>`, depth),
      ].join('\n');
    }

    if (element.name === 'Scroll') {
      const scrollAttrs = attrs;
      if (children.length === 0) {
        return this.indentLine(`<div${scrollAttrs}></div>`, depth);
      }
      return [
        this.indentLine(`<div${scrollAttrs}>`, depth),
        children.join('\n'),
        this.indentLine(`</div>`, depth),
      ].join('\n');
    }

    if (element.name === 'Stack') {
      const stackAttrs = attrs;
      if (children.length === 0) {
        return this.indentLine(`<div${stackAttrs}></div>`, depth);
      }
      return [
        this.indentLine(`<div${stackAttrs}>`, depth),
        children.join('\n'),
        this.indentLine(`</div>`, depth),
      ].join('\n');
    }

    if (element.name === 'RelativeContainer') {
      const relAttrs = attrs;
      if (children.length === 0) {
        return this.indentLine(`<div${relAttrs}></div>`, depth);
      }
      return [
        this.indentLine(`<div${relAttrs}>`, depth),
        children.join('\n'),
        this.indentLine(`</div>`, depth),
      ].join('\n');
    }

    if (element.name === 'Grid') {
      const gridAttrs = attrs;
      if (children.length === 0) {
        return this.indentLine(`<div${gridAttrs}></div>`, depth);
      }
      return [
        this.indentLine(`<div${gridAttrs}>`, depth),
        children.join('\n'),
        this.indentLine(`</div>`, depth),
      ].join('\n');
    }

    if (element.name === 'GridItem') {
      const gridItemAttrs = attrs;
      if (children.length === 0) {
        return this.indentLine(`<div${gridItemAttrs}></div>`, depth);
      }
      return [
        this.indentLine(`<div${gridItemAttrs}>`, depth),
        children.join('\n'),
        this.indentLine(`</div>`, depth),
      ].join('\n');
    }

    if (element.name === 'Flex') {
      const flexAttrs = attrs;
      if (children.length === 0) {
        return this.indentLine(`<div${flexAttrs}></div>`, depth);
      }
      return [
        this.indentLine(`<div${flexAttrs}>`, depth),
        children.join('\n'),
        this.indentLine(`</div>`, depth),
      ].join('\n');
    }

    if (element.name === 'TextInput') {
      const inputAttrs = attrs + ' type="text"';
      return this.indentLine(`<input${inputAttrs} />`, depth);
    }

    if (element.name === 'TextArea') {
      const taAttrs = attrs;
      return this.indentLine(`<textarea${taAttrs}></textarea>`, depth);
    }

    if (element.name === 'Toggle') {
      const toggleAttrs = attrs + ' type="checkbox"';
      return this.indentLine(`<input${toggleAttrs} />`, depth);
    }

    if (element.name === 'Progress') {
      const progressAttrs = attrs;
      return this.indentLine(`<progress${progressAttrs} value="50" max="100"></progress>`, depth);
    }

    if (element.name === 'LoadingProgress') {
      const lpAttrs = attrs + ' aria-label="Loading"';
      return this.indentLine(`<div${lpAttrs}><span>⏳</span></div>`, depth);
    }

    if (element.name === 'List') {
      const listAttrs = attrs + ' role="list"';
      if (children.length === 0) {
        return this.indentLine(`<div${listAttrs}></div>`, depth);
      }
      return [
        this.indentLine(`<div${listAttrs}>`, depth),
        children.join('\n'),
        this.indentLine(`</div>`, depth),
      ].join('\n');
    }

    if (element.name === 'ListItem') {
      const liAttrs = attrs + ' role="listitem"';
      if (children.length === 0) {
        return this.indentLine(`<div${liAttrs}></div>`, depth);
      }
      return [
        this.indentLine(`<div${liAttrs}>`, depth),
        children.join('\n'),
        this.indentLine(`</div>`, depth),
      ].join('\n');
    }

    if (element.name === 'Swiper') {
      const swiperAttrs = attrs + ' role="region" aria-label="carousel"';
      if (children.length === 0) {
        return this.indentLine(`<div${swiperAttrs}></div>`, depth);
      }
      return [
        this.indentLine(`<div${swiperAttrs}>`, depth),
        children.join('\n'),
        this.indentLine(`</div>`, depth),
      ].join('\n');
    }

    if (element.name === 'Navigation') {
      const navAttrs = attrs + ' role="navigation"';
      if (children.length === 0) {
        return this.indentLine(`<nav${navAttrs}></nav>`, depth);
      }
      return [
        this.indentLine(`<nav${navAttrs}>`, depth),
        children.join('\n'),
        this.indentLine(`</nav>`, depth),
      ].join('\n');
    }

    if (element.name === 'Canvas') {
      return this.indentLine(`<canvas${attrs}></canvas>`, depth);
    }

    if (element.name === 'Video') {
      const videoAttrs = attrs + ' controls';
      return this.indentLine(`<video${videoAttrs}></video>`, depth);
    }

    if (element.name === 'Blank') {
      return this.indentLine(`<div${attrs} aria-hidden="true"></div>`, depth);
    }

    if (element.name === 'RichEditor') {
      const reAttrs = attrs + ' contenteditable="true" role="textbox"';
      return this.indentLine(`<div${reAttrs}></div>`, depth);
    }

    if (element.name === 'AlphabetIndexer') {
      const aiAttrs = attrs + ' role="listbox" aria-label="alphabet index"';
      return this.indentLine(`<div${aiAttrs}>A-Z</div>`, depth);
    }

    if (element.name === 'Marquee') {
      const mqAttrs = attrs;
      return this.indentLine(`<marquee${mqAttrs}></marquee>`, depth);
    }

    if (element.name === 'ImageSpan') {
      const isLabel = this.imageLabel(element.args[0]?.value);
      return this.indentLine(`<span${attrs}>${this.escapeHtml(isLabel)}</span>`, depth);
    }

    if (element.name === 'Span') {
      const spanText = this.extractTextFromElement(element);
      return this.indentLine(`<span${attrs}>${this.escapeHtml(spanText)}</span>`, depth);
    }

    if (element.name === 'WaterFlow') {
      const wfAttrs = attrs;
      if (children.length === 0) {
        return this.indentLine(`<div${wfAttrs}></div>`, depth);
      }
      return [
        this.indentLine(`<div${wfAttrs}>`, depth),
        children.join('\n'),
        this.indentLine(`</div>`, depth),
      ].join('\n');
    }

    if (element.name === 'Refresh') {
      const refAttrs = attrs + ' role="region" aria-label="refreshable"';
      if (children.length === 0) {
        return this.indentLine(`<div${refAttrs}></div>`, depth);
      }
      return [
        this.indentLine(`<div${refAttrs}>`, depth),
        children.join('\n'),
        this.indentLine(`</div>`, depth),
      ].join('\n');
    }

    if (element.name === 'SideBarContainer') {
      const sbAttrs = attrs;
      if (children.length === 0) {
        return this.indentLine(`<div${sbAttrs}></div>`, depth);
      }
      return [
        this.indentLine(`<div${sbAttrs}>`, depth),
        children.join('\n'),
        this.indentLine(`</div>`, depth),
      ].join('\n');
    }

    if (element.name === 'Button') {
      const buttonText = this.extractTextFromElement(element);
      if (children.length === 0) {
        return this.indentLine(`<${tag}${attrs}>${this.escapeHtml(buttonText)}</${tag}>`, depth);
      }
    }

    if (element.name === 'Text') {
      const textContent = this.extractTextFromElement(element);
      const stateBinding = this.extractStateBinding(element.args[0]?.value);
      const bindingAttr = stateBinding ? ` data-state-binding="${this.escapeAttr(stateBinding)}"` : '';
      if (children.length === 0) {
        return this.indentLine(`<${tag}${attrs}${bindingAttr}>${this.escapeHtml(textContent)}</${tag}>`, depth);
      }
    }

    if (children.length === 0) {
      return this.indentLine(`<${tag}${attrs}></${tag}>`, depth);
    }

    const indentedChildren = children.join('\n');
    return [
      this.indentLine(`<${tag}${attrs}>`, depth),
      indentedChildren,
      this.indentLine(`</${tag}>`, depth),
    ].join('\n');
  }

  private renderText(text: TextIR, depth: number): string {
    const content = this.evalExpr(text.content);
    const contentStr = content === undefined || content === null ? '' : String(content);
    const attrs = this.renderTextAttrs(text);
    return this.indentLine(`<span${attrs}>${this.escapeHtml(contentStr)}</span>`, depth);
  }

  private renderComponentCall(node: ComponentCallIR, depth: number): string {
    const comp = this.componentRegistry.get(node.componentName);
    if (comp && depth <= this.maxInlineDepth) {
      return this.renderComponentInline(comp, node, depth);
    }

    const attrs = ` class="ark-component ark-component-${this.kebab(node.componentName)}" data-component="${this.escapeAttr(node.componentName)}"`;
    const children = node.children.map((child) => this.renderNode(child, depth + 1));
    
    if (children.length === 0) {
      return this.indentLine(`<div${attrs}></div>`, depth);
    }

    return [
      this.indentLine(`<div${attrs}>`, depth),
      children.join('\n'),
      this.indentLine(`</div>`, depth),
    ].join('\n');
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

  private renderBuilderCall(node: BuilderCallIR, depth: number): string {
    const builder = this.builders.get(node.builderName);
    if (builder) {
      const savedLocals = new Map(this.componentLocals);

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
        }
      }

      const result = this.renderNode(builder.body, depth);

      this.componentLocals = savedLocals;
      return result;
    }
    const children = node.children.map((child) => this.renderNode(child, depth));
    return children.join('\n');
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

  private renderForEach(node: ForEachIR, depth: number): string {
    const listValue = this.evalExpr(node.list);
    
    if (Array.isArray(listValue)) {
      const lines: string[] = [];
      for (let i = 0; i < listValue.length; i++) {
        const item = listValue[i];
        const previousItem = this.componentLocals.get(node.itemName);
        this.componentLocals.set(node.itemName, item);
        const previousIndex = this.componentLocals.get('__index__');
        this.componentLocals.set('__index__', i);
        
        lines.push(this.renderNode(node.body, depth));
        
        if (previousItem !== undefined) {
          this.componentLocals.set(node.itemName, previousItem);
        } else {
          this.componentLocals.delete(node.itemName);
        }
        if (previousIndex !== undefined) {
          this.componentLocals.set('__index__', previousIndex);
        } else {
          this.componentLocals.delete('__index__');
        }
      }
      return lines.join('\n');
    }

    if (listValue && typeof listValue === 'object' && !Array.isArray(listValue)) {
      return this.renderNode(node.body, depth);
    }

    return this.indentLine(
      `<!-- ForEach: ${node.itemName} (list not evaluable) -->`,
      depth
    );
  }

  private renderIf(node: IfIR, depth: number): string {
    for (const branch of node.branches) {
      const cond = this.evalExpr(branch.condition);
      if (cond) {
        return this.renderNode(branch.body, depth);
      }
    }
    
    if (node.elseBranch) {
      return this.renderNode(node.elseBranch, depth);
    }
    
    return this.indentLine('<!-- if/else: no branch matched -->', depth);
  }

  private renderAttrs(element: ElementIR): string {
    const classes = ['ark-node', `ark-${this.kebab(element.name)}`];
    const styles: Record<string, string> = this.baseStylesForElement(element);
    const events: string[] = [];
    const dataAttrs: string[] = [];

    for (const mod of element.modifiers) {
      this.applyModifier(styles, classes, mod);

      if (isEventModifier(mod.name)) {
        if (mod.name === 'onClick' && mod.args[0]) {
          const handlerCode = this.generateEventHandler(mod.args[0]);
          if (handlerCode) {
            events.push(` onclick="${handlerCode}"`);
          }
        }
      }
    }

    // Emit data-arkon-* attributes for WebUI metadata
    if (element.webui) {
      dataAttrs.push(...this.renderWebuiAttrs(element.webui));
    }

    const classAttr = ` class="${this.escapeAttr(classes.join(' '))}"`;
    const styleAttr = Object.keys(styles).length > 0
      ? ` style="${this.escapeAttr(Object.entries(styles).map(([k, v]) => `${k}:${v}`).join(';'))}"`
      : '';

    return classAttr + styleAttr + events.join('') + dataAttrs.join('');
  }

  private renderTextAttrs(text: TextIR): string {
    const classes = ['ark-node', 'ark-text'];
    const styles: Record<string, string> = {};

    for (const mod of text.modifiers) {
      this.applyModifier(styles, classes, mod);
    }

    const classAttr = ` class="${this.escapeAttr(classes.join(' '))}"`;
    const styleAttr = Object.keys(styles).length > 0
      ? ` style="${this.escapeAttr(Object.entries(styles).map(([k, v]) => `${k}:${v}`).join(';'))}"`
      : '';

    return classAttr + styleAttr;
  }

  private baseStylesForElement(element: ElementIR): Record<string, string> {
    const styles: Record<string, string> = {};
    
    if (element.name === 'Column') {
      styles['display'] = 'flex';
      styles['flex-direction'] = 'column';
    }
    
    if (element.name === 'Row') {
      styles['display'] = 'flex';
      styles['flex-direction'] = 'row';
      styles['align-items'] = 'center';
    }
    
    if (element.name === 'Flex') {
      styles['display'] = 'flex';
    }
    
    for (const arg of element.args) {
      if (arg.value.kind === 'object') {
        for (const prop of arg.value.properties) {
          if (prop.key === 'space') {
            styles['gap'] = this.cssLength(this.evalExpr(prop.value));
          }
          if (prop.key === 'direction') {
            const val = this.evalExpr(prop.value);
            styles['flex-direction'] = val === 'Column' || val === '1' ? 'column' : 'row';
          }
        }
      }
    }

    return styles;
  }

  private applyModifier(
    styles: Record<string, string>,
    classes: string[],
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
        case 'padding':
          styles['padding'] = this.cssBox(value);
          break;
        case 'margin':
          styles['margin'] = this.cssBox(value);
          break;
        case 'backgroundColor':
          styles['background-color'] = this.cssColor(value);
          break;
        case 'linearGradient':
          styles['background'] = String(value);
          break;
        case 'borderRadius':
          styles['border-radius'] = this.cssRadius(value);
          break;
        case 'fontColor':
          styles['color'] = this.cssColor(value);
          break;
        case 'fontSize':
          styles['font-size'] = this.cssLength(value);
          break;
        case 'fontWeight':
          styles['font-weight'] = String(value);
          break;
        case 'opacity':
          styles['opacity'] = String(value);
          break;
        case 'visibility':
          if (value === '2' || value === 2) {
            styles['display'] = 'none';
          }
          break;
        case 'zIndex':
          styles['z-index'] = String(value);
          break;
        case 'flexGrow':
          styles['flex-grow'] = String(value);
          break;
        case 'layoutWeight':
          styles['flex'] = `${Number(value) || 1} 1 0`;
          break;
        case 'justifyContent':
          styles['justify-content'] = this.cssJustify(value);
          break;
        case 'alignItems':
          styles['align-items'] = this.cssAlign(value);
          break;
        case 'aspectRatio':
          styles['aspect-ratio'] = String(value);
          break;
        case 'constraintSize':
          if (value && typeof value === 'object') {
            const v = value as unknown as Record<string, unknown>;
            if (v['minWidth'] !== undefined) styles['min-width'] = this.cssLength(v['minWidth']);
            if (v['maxWidth'] !== undefined) styles['max-width'] = this.cssLength(v['maxWidth']);
            if (v['minHeight'] !== undefined) styles['min-height'] = this.cssLength(v['minHeight']);
            if (v['maxHeight'] !== undefined) styles['max-height'] = this.cssLength(v['maxHeight']);
          }
          break;
        case 'position':
          if (value && typeof value === 'object') {
            styles['position'] = 'absolute';
            const v = value as unknown as Record<string, unknown>;
            if (v['x'] !== undefined) styles['left'] = this.cssLength(v['x']);
            if (v['y'] !== undefined) styles['top'] = this.cssLength(v['y']);
            if (v['left'] !== undefined) styles['left'] = this.cssLength(v['left']);
            if (v['right'] !== undefined) styles['right'] = this.cssLength(v['right']);
            if (v['top'] !== undefined) styles['top'] = this.cssLength(v['top']);
            if (v['bottom'] !== undefined) styles['bottom'] = this.cssLength(v['bottom']);
          }
          break;
        case 'padding':
          styles['padding'] = this.cssBox(value);
          break;
        case 'margin':
          styles['margin'] = this.cssBox(value);
          break;
        case 'backgroundColor':
          styles['background-color'] = this.cssColor(value);
          break;
        case 'linearGradient':
          styles['background'] = String(value);
          break;
        case 'borderRadius':
          styles['border-radius'] = this.cssRadius(value);
          break;
        case 'fontColor':
          styles['color'] = this.cssColor(value);
          break;
        case 'fontSize':
          styles['font-size'] = this.cssLength(value);
          break;
        case 'fontWeight':
          styles['font-weight'] = String(value);
          break;
        case 'opacity':
          styles['opacity'] = String(value);
          break;
        case 'visibility':
          if (value === '2' || value === 2) {
            styles['display'] = 'none';
          }
          break;
        case 'zIndex':
          styles['z-index'] = String(value);
          break;
        case 'flexGrow':
          styles['flex-grow'] = String(value);
          break;
        case 'layoutWeight':
          styles['flex'] = `${Number(value) || 1} 1 0`;
          break;
        case 'justifyContent':
          styles['justify-content'] = this.cssJustify(value);
          break;
        case 'alignItems':
          styles['align-items'] = this.cssAlign(value);
          break;
        case 'aspectRatio':
          styles['aspect-ratio'] = String(value);
          break;
        case 'constraintSize':
          if (value && typeof value === 'object') {
            const v = value as unknown as Record<string, unknown>;
            if (v['minWidth'] !== undefined) styles['min-width'] = this.cssLength(v['minWidth']);
            if (v['maxWidth'] !== undefined) styles['max-width'] = this.cssLength(v['maxWidth']);
            if (v['minHeight'] !== undefined) styles['min-height'] = this.cssLength(v['minHeight']);
            if (v['maxHeight'] !== undefined) styles['max-height'] = this.cssLength(v['maxHeight']);
          }
          break;
        case 'position':
          if (value && typeof value === 'object') {
            styles['position'] = 'absolute';
            const v = value as unknown as Record<string, unknown>;
            if (v['x'] !== undefined) styles['left'] = this.cssLength(v['x']);
            if (v['y'] !== undefined) styles['top'] = this.cssLength(v['y']);
            if (v['left'] !== undefined) styles['left'] = this.cssLength(v['left']);
            if (v['right'] !== undefined) styles['right'] = this.cssLength(v['right']);
            if (v['top'] !== undefined) styles['top'] = this.cssLength(v['top']);
            if (v['bottom'] !== undefined) styles['bottom'] = this.cssLength(v['bottom']);
          }
          break;
        case 'textAlign':
          styles['text-align'] = String(value);
          break;
        case 'clip':
          if (value) styles['overflow'] = 'hidden';
          break;
        case 'border':
          styles['border'] = '1px solid rgba(255,255,255,0.18)';
          break;
        case 'shadow':
          styles['box-shadow'] = String(value);
          break;
        case 'minWidth':
          styles['min-width'] = this.cssLength(value);
          break;
        case 'maxWidth':
          styles['max-width'] = this.cssLength(value);
          break;
        case 'minHeight':
          styles['min-height'] = this.cssLength(value);
          break;
        case 'maxHeight':
          styles['max-height'] = this.cssLength(value);
          break;
        case 'overflow':
          styles['overflow'] = String(value);
          break;
        case 'lineHeight':
          styles['line-height'] = this.cssLength(value);
          break;
        case 'letterSpacing':
          styles['letter-spacing'] = this.cssLength(value);
          break;
        case 'textDecoration':
          styles['text-decoration'] = String(value);
          break;
        case 'whiteSpace':
          styles['white-space'] = String(value);
          break;
        case 'wordBreak':
          styles['word-break'] = String(value);
          break;
        case 'fontFamily':
          styles['font-family'] = String(value);
          break;
        case 'fontStyle':
          styles['font-style'] = String(value);
          break;
        case 'rotate':
          styles['transform'] = `rotate(${value})`;
          break;
        case 'scale':
          styles['transform'] = `scale(${value})`;
          break;
        case 'translate':
          styles['transform'] = `translate(${value})`;
          break;
        case 'transition':
          styles['transition'] = String(value);
          break;
        case 'animation':
          classes.push('ark-animated');
          break;
        case 'backdropBlur':
          styles['backdrop-filter'] = `blur(${this.cssLength(value)})`;
          break;
        case 'blur':
          styles['filter'] = `blur(${this.cssLength(value)})`;
          break;
        case 'brightness':
          styles['filter'] = `brightness(${value})`;
          break;
        case 'contrast':
          styles['filter'] = `contrast(${value})`;
          break;
        case 'grayscale':
          styles['filter'] = `grayscale(${value})`;
          break;
        case 'saturate':
          styles['filter'] = `saturate(${value})`;
          break;
        case 'flex':
          styles['flex'] = String(value);
          break;
        case 'flexWrap':
          styles['flex-wrap'] = String(value);
          break;
        case 'alignSelf':
          styles['align-self'] = String(value);
          break;
        case 'order':
          styles['order'] = String(value);
          break;
        case 'cursor':
          styles['cursor'] = String(value);
          break;
        case 'expandSafeArea':
        case 'lightUpEffect':
        case 'gesture':
          classes.push(`ark-${this.kebab(modifier.name)}`);
          break;
      }
    }

    if (isEventModifier(modifier.name)) {
      classes.push(`ark-has-${this.kebab(modifier.name)}`);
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
      case 'template-literal':
        return expr.parts
          .map((part) => (typeof part === 'string' ? part : String(this.evalExpr(part))))
          .join('');
      case 'conditional':
        const cond = this.evalExpr(expr.condition);
        if (cond) {
          return this.evalExpr(expr.consequent);
        }
        return this.evalExpr(expr.alternate);
      case 'binary':
        const left = this.evalExpr(expr.left);
        const right = this.evalExpr(expr.right);
        return this.evalBinaryOp(expr.operator, left, right);
      case 'call':
        return this.evalCall(expr);
      case 'array':
        return expr.elements.map((e) => this.evalExpr(e));
      case 'object':
        const objResult: Record<string, unknown> = {};
        for (const prop of expr.properties) {
          objResult[prop.key] = this.evalExpr(prop.value);
        }
        return objResult;
      case 'unknown':
        return undefined;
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
      const styleValue = (globals.Style as unknown as Record<string, unknown>)[expr.property];
      if (typeof styleValue === 'function') {
        return styleValue;
      }
      return styleValue;
    }
    
    if (objName === 'Color') {
      return globals.Color[expr.property];
    }
    
    if (objName === 'Icons') {
      return expr.property;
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

  private evalBinaryOp(operator: string, left: unknown, right: unknown): unknown {
    switch (operator) {
      case '+':
        if (typeof left === 'number' && typeof right === 'number') return left + right;
        return String(left) + String(right);
      case '-':
        if (typeof left === 'number' && typeof right === 'number') return left - right;
        return 0;
      case '*':
        if (typeof left === 'number' && typeof right === 'number') return left * right;
        return 0;
      case '/':
        if (typeof left === 'number' && typeof right === 'number' && right !== 0) return left / right;
        return 0;
      case '%':
        if (typeof left === 'number' && typeof right === 'number' && right !== 0) return left % right;
        return 0;
      case '===':
      case '==':
        return left === right;
      case '!==':
      case '!=':
        return left !== right;
      case '<':
        if (typeof left === 'number' && typeof right === 'number') return left < right;
        return false;
      case '<=':
        if (typeof left === 'number' && typeof right === 'number') return left <= right;
        return false;
      case '>':
        if (typeof left === 'number' && typeof right === 'number') return left > right;
        return false;
      case '>=':
        if (typeof left === 'number' && typeof right === 'number') return left >= right;
        return false;
      case '&&':
        return Boolean(left) && Boolean(right);
      case '||':
        return Boolean(left) || Boolean(right);
      default:
        return undefined;
    }
  }

  private evalCall(expr: import('../ir/types.js').CallIR): unknown {
    const callee = this.evalExpr(expr.callee);
    const args = expr.args.map((a) => this.evalExpr(a));
    
    if (typeof callee === 'function') {
      try {
        return callee(...args);
      } catch {
        return undefined;
      }
    }
    
    return undefined;
  }

  private extractTextFromElement(element: ElementIR): string {
    const firstArg = element.args[0]?.value;
    if (firstArg) {
      const value = this.evalExpr(firstArg);
      return value === undefined || value === null ? '' : String(value);
    }
    return '';
  }

  private extractStateBinding(expr: ExprIR | undefined): string | null {
    if (!expr) return null;
    
    if (expr.kind === 'template-literal') {
      const parts: string[] = [];
      for (const part of expr.parts) {
        if (typeof part === 'string') {
          parts.push(part);
        } else if (part.kind === 'member') {
          const objName = this.getIdentifierName(part.object);
          if (objName === 'this') {
            parts.push(`\${this.${part.property}}`);
          } else {
            parts.push(`\${${this.extractStateBinding(part) || ''}}`);
          }
        }
      }
      return '`' + parts.join('') + '`';
    }
    
    if (expr.kind === 'member') {
      const objName = this.getIdentifierName(expr.object);
      if (objName === 'this') {
        return `this.${expr.property}`;
      }
    }
    
    return null;
  }

  private tagFor(name: string): string {
    if (name === 'Button') return 'button';
    if (name === 'Text') return 'span';
    if (name === 'Divider') return 'hr';
    if (name === 'Canvas') return 'canvas';
    if (name === 'Video') return 'video';
    if (name === 'Navigation' || name === 'NavRouter' || name === 'NavDestination') return 'nav';
    return 'div';
  }

  private cssLength(value: unknown): string {
    if (value === undefined || value === null) return '';
    if (typeof value === 'number') return `${Math.round(value * 100) / 100}px`;
    const text = String(value);
    if (/^-?\d+(\.\d+)?$/.test(text)) return `${text}px`;
    return text;
  }

  private cssBox(value: unknown): string {
    if (value === undefined || value === null) return '';
    if (typeof value === 'number' || typeof value === 'string') {
      return this.cssLength(value);
    }
    if (typeof value === 'object' && value !== null) {
      const v = value as unknown as Record<string, unknown>;
      const top = v['top'] ?? 0;
      const right = v['right'] ?? 0;
      const bottom = v['bottom'] ?? 0;
      const left = v['left'] ?? 0;
      return `${this.cssLength(top)} ${this.cssLength(right)} ${this.cssLength(bottom)} ${this.cssLength(left)}`;
    }
    return '';
  }

  private cssRadius(value: unknown): string {
    if (value === undefined || value === null) return '';
    if (typeof value === 'object' && value !== null) {
      const v = value as unknown as Record<string, unknown>;
      return [
        this.cssLength(v['topLeft'] ?? 0),
        this.cssLength(v['topRight'] ?? 0),
        this.cssLength(v['bottomRight'] ?? 0),
        this.cssLength(v['bottomLeft'] ?? 0),
      ].join(' ');
    }
    return this.cssLength(value);
  }

  private cssColor(value: unknown): string {
    if (value === undefined || value === null) return '';
    return String(value);
  }

  private cssJustify(value: unknown): string {
    if (typeof value === 'string') return value;
    const table: Record<number, string> = {
      0: 'flex-start',
      1: 'center',
      2: 'flex-end',
      3: 'space-between',
      4: 'space-around',
      5: 'space-evenly',
    };
    return table[Number(value)] ?? 'flex-start';
  }

  private cssAlign(value: unknown): string {
    if (typeof value === 'string') return value;
    const table: Record<number, string> = {
      0: 'stretch',
      1: 'center',
      2: 'flex-start',
      3: 'flex-end',
    };
    return table[Number(value)] ?? 'stretch';
  }

  private imageLabel(expr: ExprIR | undefined): string {
    const value = this.evalExpr(expr);
    if (value === undefined || value === null) return 'image';
    return String(value).replace(/^app\.media\./, '');
  }

  private iconLabel(expr: ExprIR | undefined): string {
    const value = this.evalExpr(expr);
    if (value === undefined || value === null) return 'icon';
    return String(value)
      .replace(/^Icons\./, '')
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .toLowerCase();
  }

  private kebab(value: string): string {
    return value
      .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
      .replace(/[^A-Za-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .toLowerCase();
  }

  private escapeHtml(value: string): string {
    return value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  private escapeAttr(value: string): string {
    return this.escapeHtml(value).replace(/"/g, '&quot;');
  }

  private renderWebuiAttrs(webui: WebUIMetadata): string[] {
    const attrs: string[] = [];

    if (webui.identity) {
      if ('componentId' in webui.identity && webui.identity.componentId) {
        attrs.push(` data-arkon-component-id="${this.escapeAttr(webui.identity.componentId)}"`);
      }
      if ('stableName' in webui.identity && webui.identity.stableName) {
        attrs.push(` data-arkon-stable-name="${this.escapeAttr(webui.identity.stableName)}"`);
      }
      if ('sourceKey' in webui.identity && webui.identity.sourceKey) {
        attrs.push(` data-arkon-source-key="${this.escapeAttr(webui.identity.sourceKey)}"`);
      }
      if ('nodeId' in webui.identity && webui.identity.nodeId) {
        attrs.push(` data-arkon-node-id="${this.escapeAttr(webui.identity.nodeId)}"`);
      }
      if ('key' in webui.identity && webui.identity.key) {
        attrs.push(` data-arkon-key="${this.escapeAttr(webui.identity.key)}"`);
      }
    }

    if (webui.renderMode) {
      attrs.push(` data-arkon-render-mode="${this.escapeAttr(webui.renderMode)}"`);
    }

    if (webui.actions && webui.actions.length > 0) {
      const actionNames = webui.actions.map(a => a.name).join(',');
      attrs.push(` data-arkon-actions="${this.escapeAttr(actionNames)}"`);
      for (const action of webui.actions) {
        if (action.event) {
          attrs.push(` data-arkon-action-${this.kebab(action.name)}-event="${this.escapeAttr(action.event)}"`);
        }
      }
    }

    if (webui.island) {
      if (webui.island.islandId) {
        attrs.push(` data-arkon-island-id="${this.escapeAttr(webui.island.islandId)}"`);
      }
      if (webui.island.resumeKey) {
        attrs.push(` data-arkon-resume-key="${this.escapeAttr(webui.island.resumeKey)}"`);
      }
      if (webui.island.activation) {
        attrs.push(` data-arkon-activation="${this.escapeAttr(webui.island.activation)}"`);
      }
    }

    return attrs;
  }

  private indentLine(text: string, depth: number): string {
    return this.indent.repeat(depth) + text;
  }

  private pageShell(componentName: string, body: string): string {
    return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${this.escapeHtml(componentName)} - Arkon Preview</title>
  <style>
    * { box-sizing: border-box; }
    html, body {
      min-height: 100%;
      margin: 0;
      background: #16191c;
      color: #f2f2f2;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", sans-serif;
    }
    body {
      display: grid;
      place-items: center;
      padding: 28px;
    }
    .preview-shell {
      width: min(430px, 100vw - 28px);
      min-height: min(900px, calc(100vh - 56px));
      overflow: hidden;
      border: 1px solid rgba(255,255,255,0.12);
      border-radius: 28px;
      background: #101010;
      box-shadow: 0 28px 70px rgba(0,0,0,0.5);
    }
    .ark-component { width: 100%; min-height: 100%; }
    .ark-node { min-width: 0; }
    .ark-column { display: flex; flex-direction: column; }
    .ark-row { display: flex; flex-direction: row; align-items: center; }
    .ark-flex { display: flex; }
    .ark-stack, .ark-relative-container { position: relative; }
    .ark-scroll { overflow: auto; }
    .ark-grid { display: grid; }
    .ark-grid-item { min-width: 0; }
    .ark-list { display: flex; flex-direction: column; }
    .ark-list-item { min-width: 0; }
    .ark-swiper { display: flex; overflow: hidden; }
    .ark-water-flow { display: grid; grid-template-columns: repeat(2, 1fr); }
    .ark-refresh { position: relative; }
    .ark-side-bar-container { display: flex; }
    .ark-button {
      border: 0;
      color: inherit;
      cursor: default;
      font: inherit;
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }
    .ark-text {
      display: inline-block;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .ark-image {
      display: grid;
      place-items: center;
      background: #2a2a2a;
      color: rgba(255,255,255,0.48);
      font-size: 11px;
      text-align: center;
      overflow: hidden;
    }
    .ark-divider { width: 100%; border: 0; height: 1px; background: rgba(255,255,255,0.18); }
    .ark-slider { width: 100%; accent-color: #4a9eff; }
    .ark-progress { width: 100%; accent-color: #4a9eff; }
    .ark-loading-progress { display: flex; align-items: center; justify-content: center; padding: 16px; }
    .ark-text-input, .ark-text-area {
      background: #2a2a2a;
      border: 1px solid rgba(255,255,255,0.12);
      border-radius: 8px;
      padding: 8px 12px;
      color: inherit;
      font: inherit;
      width: 100%;
    }
    .ark-text-input:focus, .ark-text-area:focus { outline: none; border-color: #4a9eff; }
    .ark-toggle { accent-color: #4a9eff; width: 18px; height: 18px; }
    .ark-symbol-glyph { display: inline-flex; align-items: center; justify-content: center; }
    .ark-rich-editor {
      min-height: 100px;
      background: #2a2a2a;
      border: 1px solid rgba(255,255,255,0.12);
      border-radius: 8px;
      padding: 8px 12px;
      color: inherit;
      font: inherit;
    }
    .ark-rich-editor:focus { outline: none; border-color: #4a9eff; }
    .ark-canvas { background: #2a2a2a; border-radius: 8px; }
    .ark-video { background: #000; border-radius: 8px; width: 100%; }
    .ark-blank { flex: 1; }
    .ark-alphabet-indexer {
      display: flex;
      flex-direction: column;
      font-size: 10px;
      color: rgba(255,255,255,0.48);
      padding: 4px;
    }
    .ark-marquee { padding: 8px 0; }
    .ark-nav { display: flex; flex-direction: column; }
    .ark-animated { transition: all 0.3s ease; }
  </style>
</head>
<body>
  <main class="preview-shell">
${body}
  </main>
  <script>
    // Arkon Preview Runtime
    const __state__ = ${JSON.stringify(Object.fromEntries(this.stateVariables))};
    
    function __updateState__(key, delta) {
      if (typeof __state__[key] === 'number') {
        __state__[key] += delta;
      }
      __render__();
    }
    
    function __render__() {
      // Re-render text nodes with state bindings
      document.querySelectorAll('[data-state-binding]').forEach(el => {
        const expr = el.getAttribute('data-state-binding');
        if (expr) {
          try {
            const value = eval(expr.replace(/this\./g, '__state__.'));
            el.textContent = value;
          } catch (e) {}
        }
      });
    }
  </script>
</body>
</html>`;
  }

  private generateEventHandler(expr: ExprIR): string {
    if (expr.kind === 'arrow-function') {
      const body = expr.body;
      if (body.kind === 'block' && body.statements.length > 0) {
        const stmt = body.statements[0]!;
        if (stmt.kind === 'binary' || stmt.kind === 'unary') {
          return this.generateStatementCode(stmt);
        }
      }
      if (body.kind === 'binary') {
        return this.generateBinaryCode(body);
      }
      if (body.kind === 'unary') {
        return this.generateUnaryCode(body);
      }
    }
    return '';
  }

  private generateStatementCode(expr: import('../ir/types.js').BinaryIR | import('../ir/types.js').UnaryIR): string {
    if (expr.kind === 'binary') {
      return this.generateBinaryCode(expr);
    }
    return this.generateUnaryCode(expr);
  }

  private generateUnaryCode(expr: import('../ir/types.js').UnaryIR): string {
    if (expr.operator === '++' || expr.operator === '--') {
      const operandCode = this.generateExprCode(expr.operand);
      if (operandCode) {
        return `__updateState__('${operandCode}', ${expr.operator === '++' ? 1 : -1})`;
      }
    }
    return '';
  }

  private generateBinaryCode(expr: import('../ir/types.js').BinaryIR): string {
    if (expr.operator === '+' || expr.operator === '-') {
      const leftCode = this.generateExprCode(expr.left);
      if (expr.right.kind === 'literal' && expr.right.value === 1) {
        return `__updateState__('${leftCode}', ${expr.operator === '+' ? 1 : -1})`;
      }
    }
    return '';
  }

  private generateExprCode(expr: ExprIR): string {
    if (expr.kind === 'member') {
      const objName = this.getIdentifierName(expr.object);
      if (objName === 'this') {
        return expr.property;
      }
    }
    return '';
  }
}
