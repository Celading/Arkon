export * from './ir/index.js';
export * from './parser/index.js';
export * from './backend/index.js';

import { ArkTsParser } from './parser/arkts.js';
import { HtmlBackend } from './backend/html.js';
import { ReactBackend } from './backend/react.js';
import { VueBackend } from './backend/vue.js';
import type { ComponentIR } from './ir/types.js';

export interface CompileOptions {
  entry: string;
  component?: string;
  out?: string;
  target?: 'html' | 'react' | 'vue';
}

export interface CompileResult {
  component: ComponentIR;
  html: string;
  errors: Array<{ message: string; line?: number }>;
}

export function compile(source: string, options: CompileOptions): CompileResult {
  const parser = new ArkTsParser();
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
  const parser = new ArkTsParser();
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
  const parser = new ArkTsParser();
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
