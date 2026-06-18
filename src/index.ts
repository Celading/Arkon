export * from './ir/index.js';
export * from './parser/index.js';
export * from './backend/index.js';

import { ArkTsParser } from './parser/arkts.js';
import { ArkTsAstParser } from './parser/arkts-ast.js';
import { HtmlParser } from './parser/html.js';
import { HtmlBackend } from './backend/html.js';
import { ReactBackend } from './backend/react.js';
import { VueBackend } from './backend/vue.js';
import type { ComponentIR, NodeIR, ExprIR, ArgIR } from './ir/types.js';

export interface CompileOptions {
  entry: string;
  component?: string;
  out?: string;
  target?: 'html' | 'react' | 'vue';
  legacyParser?: boolean;
}

export interface CompileResult {
  component: ComponentIR;
  html: string;
  errors: Array<{ message: string; line?: number }>;
}

export function compile(source: string, options: CompileOptions): CompileResult {
  const parser = options.legacyParser ? new ArkTsParser() : new ArkTsAstParser();
  const { components, errors } = parser.parse(source, options.entry);

  if (components.length === 0) {
    return {
      component: {} as ComponentIR,
      html: '',
      errors: [{ message: 'No components found' }],
    };
  }

  const targetComponent = options.component
    ? components.find((c) => c.name === options.component)
    : components[0];

  if (!targetComponent) {
    return {
      component: {} as ComponentIR,
      html: '',
      errors: [{ message: `Component ${options.component} not found` }],
    };
  }

  const backend = new HtmlBackend();
  const html = backend.generate(targetComponent);

  return {
    component: targetComponent,
    html,
    errors: errors.map((e) => ({ message: e.message, line: e.line })),
  };
}

export function compileToReact(source: string, options: CompileOptions): CompileResult {
  const parser = options.legacyParser ? new ArkTsParser() : new ArkTsAstParser();
  const { components, errors } = parser.parse(source, options.entry);

  if (components.length === 0) {
    return {
      component: {} as ComponentIR,
      html: '',
      errors: [{ message: 'No components found' }],
    };
  }

  const targetComponent = options.component
    ? components.find((c) => c.name === options.component)
    : components[0];

  if (!targetComponent) {
    return {
      component: {} as ComponentIR,
      html: '',
      errors: [{ message: `Component ${options.component} not found` }],
    };
  }

  const backend = new ReactBackend();
  const code = backend.generate(targetComponent);

  return {
    component: targetComponent,
    html: code,
    errors: errors.map((e) => ({ message: e.message, line: e.line })),
  };
}

export function compileToVue(source: string, options: CompileOptions): CompileResult {
  const parser = options.legacyParser ? new ArkTsParser() : new ArkTsAstParser();
  const { components, errors } = parser.parse(source, options.entry);

  if (components.length === 0) {
    return {
      component: {} as ComponentIR,
      html: '',
      errors: [{ message: 'No components found' }],
    };
  }

  const targetComponent = options.component
    ? components.find((c) => c.name === options.component)
    : components[0];

  if (!targetComponent) {
    return {
      component: {} as ComponentIR,
      html: '',
      errors: [{ message: `Component ${options.component} not found` }],
    };
  }

  const backend = new VueBackend();
  const code = backend.generate(targetComponent);

  return {
    component: targetComponent,
    html: code,
    errors: errors.map((e) => ({ message: e.message, line: e.line })),
  };
}

export interface CompileBundleOptions {
  entry: string;
  component?: string;
  out?: string;
  target?: 'html' | 'react' | 'vue';
  legacyParser?: boolean;
}

export interface CompileBundleResult {
  component: ComponentIR;
  components: readonly ComponentIR[];
  html: string;
  errors: Array<{ message: string; line?: number }>;
}

export function compileBundle(sources: readonly { source: string; path: string }[], options: CompileBundleOptions): CompileBundleResult {
  const parser = options.legacyParser ? new ArkTsParser() : new ArkTsAstParser();
  const allComponents: ComponentIR[] = [];
  const allErrors: Array<{ message: string; line?: number }> = [];

  for (const { source, path } of sources) {
    const { components, errors } = parser.parse(source, path);
    allComponents.push(...components);
    allErrors.push(...errors.map((e) => ({ message: e.message, line: e.line })));
  }

  if (allComponents.length === 0) {
    return {
      component: {} as ComponentIR,
      components: [],
      html: '',
      errors: [...allErrors, { message: 'No components found' }],
    };
  }

  const registry = new Map<string, ComponentIR>();
  for (const comp of allComponents) {
    registry.set(comp.name, comp);
  }

  const targetComponent = options.component
    ? allComponents.find((c) => c.name === options.component)
    : allComponents[0];

  if (!targetComponent) {
    return {
      component: {} as ComponentIR,
      components: allComponents,
      html: '',
      errors: [...allErrors, { message: `Component ${options.component} not found` }],
    };
  }

  const target = options.target ?? 'html';

  if (target === 'react') {
    const backend = new ReactBackend({ componentRegistry: registry });
    const code = backend.generate(targetComponent);
    return { component: targetComponent, components: allComponents, html: code, errors: allErrors };
  }

  if (target === 'vue') {
    const backend = new VueBackend({ componentRegistry: registry });
    const code = backend.generate(targetComponent);
    return { component: targetComponent, components: allComponents, html: code, errors: allErrors };
  }

  const backend = new HtmlBackend({ componentRegistry: registry });
  const html = backend.generate(targetComponent);

  return { component: targetComponent, components: allComponents, html, errors: allErrors };
}

export interface HtmlToAtsResult {
  component: ComponentIR;
  ats: string;
  errors: string[];
}

export function htmlToAts(html: string, componentName: string = 'GeneratedComponent'): HtmlToAtsResult {
  const parser = new HtmlParser();
  const { components, errors } = parser.parse(html, componentName);

  if (components.length === 0) {
    return {
      component: {} as ComponentIR,
      ats: '',
      errors: [...errors, 'No components generated'],
    };
  }

  const ir = components[0]!;
  const ats = irToAts(ir);

  return {
    component: ir,
    ats,
    errors,
  };
}

function irToAts(ir: ComponentIR): string {
  const lines: string[] = [];
  
  lines.push('@ComponentV2');
  lines.push(`export struct ${ir.name} {`);
  
  for (const local of ir.locals) {
    const defaultValue = local.defaultValue ? ` = ${exprToAts(local.defaultValue)}` : '';
    lines.push(`  @Local ${local.name}: number${defaultValue}`);
  }
  
  lines.push('');
  lines.push('  build() {');
  lines.push(nodeToAts(ir.build, 2));
  lines.push('  }');
  lines.push('}');
  
  return lines.join('\n');
}

function nodeToAts(node: NodeIR, indent: number): string {
  const spaces = '  '.repeat(indent);
  
  switch (node.kind) {
    case 'element':
      const args = node.args.length > 0 ? `(${argsToAts([...node.args])})` : '';
      const modifiers = node.modifiers.map(m => `.${m.name}(${m.args.map(exprToAts).join(', ')})`).join('');
      
      if (node.children.length === 0) {
        return `${spaces}${node.name}${args}${modifiers}`;
      }
      
      const childLines = node.children
        .map(c => nodeToAts(c, indent + 1))
        .filter(l => l.trim())
        .join('\n');
      
      return `${spaces}${node.name}${args} {
${childLines}
${spaces}}${modifiers}`;
    
    case 'fragment':
      return node.children.map(c => nodeToAts(c, indent)).filter(l => l.trim()).join('\n');
    
    default:
      return `${spaces}// unsupported: ${(node as { kind: string }).kind}`;
  }
}

function argsToAts(args: ArgIR[]): string {
  return args.map(a => {
    if (a.value.kind === 'object') {
      const props = a.value.properties.map(p => `${p.key}: ${exprToAts(p.value)}`).join(', ');
      return `{ ${props} }`;
    }
    return exprToAts(a.value);
  }).join(', ');
}

function exprToAts(expr: ExprIR): string {
  switch (expr.kind) {
    case 'literal':
      if (typeof expr.value === 'string') return `'${expr.value}'`;
      return String(expr.value);
    case 'identifier':
      return expr.name;
    case 'member':
      const obj = expr.object.kind === 'identifier' ? expr.object.name : exprToAts(expr.object);
      return `${obj}.${expr.property}`;
    case 'template-literal':
      const parts = expr.parts.map(p => typeof p === 'string' ? p : `\${${exprToAts(p)}}`).join('');
      return `\`${parts}\``;
    case 'unary':
      return `${exprToAts(expr.operand)}${expr.operator}`;
    case 'arrow-function':
      const params = expr.params.length > 0 ? `(${expr.params.join(', ')})` : '()';
      if (expr.body.kind === 'block') {
        const stmts = expr.body.statements
          .filter((s): s is ExprIR => s.kind !== 'return' && s.kind !== 'variable')
          .map(s => exprToAts(s)).join('; ');
        return `${params} => { ${stmts} }`;
      }
      return `${params} => ${exprToAts(expr.body)}`;
    case 'object':
      const objProps = expr.properties.map(p => `${p.key}: ${exprToAts(p.value)}`).join(', ');
      return `{ ${objProps} }`;
    default:
      return `/* ${(expr as { kind: string }).kind} */`;
  }
}
