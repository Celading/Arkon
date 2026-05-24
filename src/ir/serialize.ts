import type { ComponentIR } from './types.js';

export function serializeIR(ir: ComponentIR): string {
  return JSON.stringify(ir, null, 2);
}

export function deserializeIR(json: string): ComponentIR {
  const ir = JSON.parse(json) as ComponentIR;
  return ir;
}

export function validateIR(ir: unknown): ir is ComponentIR {
  if (typeof ir !== 'object' || ir === null) {
    return false;
  }
  const obj = ir as Record<string, unknown>;
  return obj.kind === 'component' && typeof obj.name === 'string';
}
