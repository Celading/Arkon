import { parse as parseHtml, HTMLElement, TextNode } from 'node-html-parser';
import type { ComponentIR, NodeIR, ExprIR, ModifierIR, ArgIR } from '../ir/types.js';
import { component, element, fragment, modifier, arg, literal, local } from '../ir/factory.js';

export interface HtmlParseResult {
  components: ComponentIR[];
  errors: string[];
}

const HTML_TO_ARK = {
  'div': 'Column',
  'span': 'Text',
  'button': 'Button',
  'img': 'Image',
  'input': 'TextInput',
  'hr': 'Divider',
  'canvas': 'Canvas',
  'video': 'Video',
  'nav': 'Navigation',
  'textarea': 'TextArea',
};

const CSS_TO_MODIFIER: Record<string, (value: string) => { name: string; args: ExprIR[] } | null> = {
  'width': (v) => ({ name: 'width', args: [literal(parseCssLength(v))] }),
  'height': (v) => ({ name: 'height', args: [literal(parseCssLength(v))] }),
  'padding': (v) => ({ name: 'padding', args: [literal(parseCssLength(v))] }),
  'margin': (v) => ({ name: 'margin', args: [literal(parseCssLength(v))] }),
  'background-color': (v) => ({ name: 'backgroundColor', args: [literal(v)] }),
  'border-radius': (v) => ({ name: 'borderRadius', args: [literal(parseCssLength(v))] }),
  'font-size': (v) => ({ name: 'fontSize', args: [literal(parseCssLength(v))] }),
  'font-weight': (v) => ({ name: 'fontWeight', args: [literal(v)] }),
  'color': (v) => ({ name: 'fontColor', args: [literal(v)] }),
};

function parseCssLength(value: string): number | string {
  const match = value.match(/^([\d.]+)(px|%)?$/);
  if (match) {
    const num = parseFloat(match[1]!);
    if (match[2] === '%') return `${num}%`;
    return num;
  }
  return value;
}

function parseStyle(style: string): Record<string, string> {
  const result: Record<string, string> = {};
  for (const part of style.split(';')) {
    const [key, value] = part.split(':').map(s => s.trim());
    if (key && value) {
      result[key] = value;
    }
  }
  return result;
}

function styleToModifiers(styles: Record<string, string>): ModifierIR[] {
  const modifiers: ModifierIR[] = [];
  for (const [key, value] of Object.entries(styles)) {
    const converter = CSS_TO_MODIFIER[key];
    if (converter) {
      const result = converter(value);
      if (result) {
        modifiers.push(modifier(result.name, result.args));
      }
    }
  }
  return modifiers;
}

function classToComponentName(classes: string): string | null {
  const classList = classes.split(/\s+/);
  for (const cls of classList) {
    if (cls.startsWith('ark-') && cls !== 'ark-node') {
      const name = cls.replace('ark-', '');
      const pascal = name.split('-').map(p => p.charAt(0).toUpperCase() + p.slice(1)).join('');
      return pascal;
    }
  }
  return null;
}

const TEXT_LIKE = new Set(['Text', 'Button', 'Span']);

export class HtmlParser {
  parse(html: string, componentName: string = 'GeneratedComponent'): HtmlParseResult {
    const errors: string[] = [];
    let root: HTMLElement;
    
    try {
      root = parseHtml(html);
    } catch (e) {
      errors.push(`Failed to parse HTML: ${e instanceof Error ? e.message : String(e)}`);
      return { components: [], errors };
    }

    const mainContent = root.querySelector('.preview-shell main, main.preview-shell, body main');
    const contentRoot = mainContent || root.querySelector('body') || root;
    
    const rawNode = this.parseNode(contentRoot);
    const buildNode = this.unwrapPreviewShell(rawNode);
    const locals = this.extractStateVariables(root);

    const ir: ComponentIR = component(componentName, buildNode, {
      sourcePath: `${componentName}.html`,
      locals,
      params: [],
      builders: [],
      isExported: true,
      decorators: ['ComponentV2'],
    });

    return { components: [ir], errors };
  }

  private unwrapPreviewShell(node: NodeIR): NodeIR {
    if (node.kind === 'element' && node.name === 'Column' && node.children.length === 1) {
      return node.children[0]!;
    }
    if (node.kind === 'element' && node.children.length === 1 && node.modifiers.length === 0 && node.args.length === 0) {
      return node.children[0]!;
    }
    return node;
  }

  private parseNode(node: HTMLElement | TextNode): NodeIR {
    if (node instanceof TextNode) {
      const text = node.text.trim();
      if (!text) {
        return fragment([]);
      }
      return element('Text', { args: [arg(literal(text))], children: [], modifiers: [] });
    }

    const tagName = node.tagName?.toLowerCase();
    if (!tagName) {
      const children = this.parseChildren(node);
      return children;
    }

    const classes = node.getAttribute('class') || '';
    const style = node.getAttribute('style') || '';
    const stateBinding = node.getAttribute('data-state-binding');
    const onclick = node.getAttribute('onclick');

    let arkName = classToComponentName(classes) || HTML_TO_ARK[tagName as keyof typeof HTML_TO_ARK] || 'Column';
    
    if (tagName === 'input') {
      const type = node.getAttribute('type');
      if (type === 'range') arkName = 'Slider';
      if (type === 'checkbox') arkName = 'Toggle';
    }

    const styles = parseStyle(style);
    const modifiers: ModifierIR[] = styleToModifiers(styles);

    if (arkName === 'Column' || arkName === 'Row' || arkName === 'Flex') {
      if (styles['display'] === 'flex') {
        if (styles['flex-direction'] === 'row') {
          arkName = 'Row';
        } else if (styles['flex-direction'] === 'column') {
          arkName = 'Column';
        }
      }
    }

    const args: ArgIR[] = [];
    
    if (styles['gap']) {
      args.push(arg({
        kind: 'object',
        properties: [{ key: 'space', value: literal(parseCssLength(styles['gap'])) }],
      }));
    }

    if (stateBinding) {
      const textMatch = stateBinding.match(/`([^`]*)\$\{this\.(\w+)\}([^`]*)`/);
      if (textMatch) {
        args.length = 0;
        args.push(arg({
          kind: 'template-literal',
          parts: [textMatch[1]!, { kind: 'member', object: { kind: 'identifier', name: 'this' }, property: textMatch[2]! }, textMatch[3]!],
        }));
      }
    } else if (arkName === 'Text' || arkName === 'Button') {
      const text = node.text.trim();
      if (text) {
        args.push(arg(literal(text)));
      }
    }

    if (onclick) {
      const match = onclick.match(/__updateState__\('(\w+)',\s*(-?\d+)\)/);
      if (match) {
        const varName = match[1]!;
        const delta = parseInt(match[2]!, 10);
        const op = delta > 0 ? '++' : '--';
        modifiers.push(modifier('onClick', [{
          kind: 'arrow-function',
          params: [],
          body: {
            kind: 'block',
            statements: [{
              kind: 'unary',
              operator: op,
              operand: { kind: 'member', object: { kind: 'identifier', name: 'this' }, property: varName },
            }],
          },
        }]));
      }
    }

    const hasTextArg = TEXT_LIKE.has(arkName) && args.length > 0;
    const children = hasTextArg ? fragment([]) : this.parseChildren(node);
    
    return element(arkName, { args, children: children.kind === 'fragment' ? [...children.children] : [children], modifiers });
  }

  private parseChildren(node: HTMLElement): NodeIR {
    const children: NodeIR[] = [];
    
    for (const child of node.childNodes) {
      if (child instanceof TextNode) {
        const text = child.text.trim();
        if (text) {
          children.push(element('Text', { args: [arg(literal(text))], children: [], modifiers: [] }));
        }
      } else if (child instanceof HTMLElement) {
        children.push(this.parseNode(child));
      }
    }

    return children.length === 1 ? children[0]! : fragment(children);
  }

  private extractStateVariables(node: HTMLElement): import('../ir/types.js').LocalIR[] {
    const locals: import('../ir/types.js').LocalIR[] = [];
    const stateVars = new Set<string>();

    const scriptTag = node.querySelector('script');
    if (scriptTag) {
      const script = scriptTag.text;
      const match = script.match(/const\s+__state__\s*=\s*(\{[^}]+\})/);
      if (match && match[1]) {
        try {
          const stateObj = JSON.parse(match[1]);
          for (const [key, value] of Object.entries(stateObj)) {
            stateVars.add(key);
            locals.push(local(key, { defaultValue: literal(value as string | number | boolean) }));
          }
        } catch {}
      }
    }

    const allElements = node.querySelectorAll('[data-state-binding]');
    for (const el of allElements) {
      const binding = el.getAttribute('data-state-binding');
      if (binding) {
        const matches = binding.matchAll(/this\.(\w+)/g);
        for (const m of matches) {
          stateVars.add(m[1]!);
        }
      }
    }

    const onclickElements = node.querySelectorAll('[onclick]');
    for (const el of onclickElements) {
      const onclick = el.getAttribute('onclick');
      if (onclick) {
        const match = onclick.match(/__updateState__\('(\w+)'/);
        if (match) {
          stateVars.add(match[1]!);
        }
      }
    }

    return locals;
  }
}
