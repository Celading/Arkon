import type {
  ComponentIR,
  ParamIR,
  LocalIR,
  EventDefIR,
  StyleIR,
  BuilderIR,
  NodeIR,
  ElementIR,
  TextIR,
  FragmentIR,
  ComponentCallIR,
  BuilderCallIR,
  ForEachIR,
  IfIR,
  IfBranchIR,
  ModifierIR,
  ArgIR,
  PropIR,
  ExprIR,
  LiteralIR,
  IdentifierIR,
  MemberIR,
  CallIR,
  BinaryIR,
  UnaryIR,
  ConditionalIR,
  ObjectIR,
  ObjectPropertyIR,
  ArrayIR,
  ArrowFunctionIR,
  TemplateLiteralIR,
  UnknownIR,
  SourceLocation,
  ComponentIndex,
  BindingSummary,
  LossEntry,
  ProjectionPayload,
  ComponentIdentity,
  NodeIdentity,
  RenderMode,
  ActionDescriptor,
  IslandDescriptor,
  WebUIMetadata,
  WebUIProjection,
} from './types.js';

export function component(
  name: string,
  build: NodeIR,
  options?: {
    sourcePath?: string;
    sourceLocation?: SourceLocation;
    params?: readonly ParamIR[];
    locals?: readonly LocalIR[];
    events?: readonly EventDefIR[];
    styles?: readonly StyleIR[];
    builders?: readonly BuilderIR[];
    isExported?: boolean;
    decorators?: readonly string[];
    webui?: WebUIMetadata;
  }
): ComponentIR {
  return {
    kind: 'component',
    name,
    build,
    sourcePath: options?.sourcePath,
    sourceLocation: options?.sourceLocation,
    params: options?.params ?? [],
    locals: options?.locals ?? [],
    events: options?.events ?? [],
    styles: options?.styles ?? [],
    builders: options?.builders ?? [],
    metadata: {
      isExported: options?.isExported ?? false,
      decorators: options?.decorators ?? [],
    },
    webui: options?.webui,
  };
}

export function param(
  name: string,
  options?: {
    typeName?: string;
    isRequired?: boolean;
    defaultValue?: ExprIR;
    sourceLocation?: SourceLocation;
  }
): ParamIR {
  return {
    kind: 'param',
    name,
    typeName: options?.typeName,
    isRequired: options?.isRequired ?? false,
    defaultValue: options?.defaultValue,
    sourceLocation: options?.sourceLocation,
  };
}

export function local(
  name: string,
  options?: {
    typeName?: string;
    defaultValue?: ExprIR;
    monitor?: string;
    sourceLocation?: SourceLocation;
  }
): LocalIR {
  return {
    kind: 'local',
    name,
    typeName: options?.typeName,
    defaultValue: options?.defaultValue,
    monitor: options?.monitor,
    sourceLocation: options?.sourceLocation,
  };
}

export function eventDef(
  name: string,
  options?: {
    paramTypes?: readonly string[];
    sourceLocation?: SourceLocation;
  }
): EventDefIR {
  return {
    kind: 'event-def',
    name,
    paramTypes: options?.paramTypes,
    sourceLocation: options?.sourceLocation,
  };
}

export function style(
  name: string,
  modifiers: readonly ModifierIR[],
  options?: { sourceLocation?: SourceLocation }
): StyleIR {
  return {
    kind: 'style',
    name,
    modifiers,
    sourceLocation: options?.sourceLocation,
  };
}

export function builder(
  name: string,
  body: NodeIR,
  options?: {
    params?: readonly ParamIR[];
    isPrivate?: boolean;
    sourceLocation?: SourceLocation;
  }
): BuilderIR {
  return {
    kind: 'builder',
    name,
    body,
    params: options?.params ?? [],
    isPrivate: options?.isPrivate,
    sourceLocation: options?.sourceLocation,
  };
}

export function element(
  name: string,
  options?: {
    args?: readonly ArgIR[];
    children?: readonly NodeIR[];
    modifiers?: readonly ModifierIR[];
    sourceLocation?: SourceLocation;
    webui?: WebUIMetadata;
  }
): ElementIR {
  return {
    kind: 'element',
    name,
    args: options?.args ?? [],
    children: options?.children ?? [],
    modifiers: options?.modifiers ?? [],
    sourceLocation: options?.sourceLocation,
    webui: options?.webui,
  };
}

export function text(
  content: ExprIR,
  options?: {
    modifiers?: readonly ModifierIR[];
    sourceLocation?: SourceLocation;
  }
): TextIR {
  return {
    kind: 'text',
    content,
    modifiers: options?.modifiers ?? [],
    sourceLocation: options?.sourceLocation,
  };
}

export function fragment(
  children: readonly NodeIR[],
  options?: { sourceLocation?: SourceLocation }
): FragmentIR {
  return {
    kind: 'fragment',
    children,
    sourceLocation: options?.sourceLocation,
  };
}

export function componentCall(
  componentName: string,
  options?: {
    props?: readonly PropIR[];
    children?: readonly NodeIR[];
    modifiers?: readonly ModifierIR[];
    sourceLocation?: SourceLocation;
    webui?: WebUIMetadata;
  }
): ComponentCallIR {
  return {
    kind: 'component-call',
    componentName,
    props: options?.props ?? [],
    children: options?.children ?? [],
    modifiers: options?.modifiers ?? [],
    sourceLocation: options?.sourceLocation,
    webui: options?.webui,
  };
}

export function builderCall(
  builderName: string,
  options?: {
    args?: readonly ExprIR[];
    children?: readonly NodeIR[];
    modifiers?: readonly ModifierIR[];
    sourceLocation?: SourceLocation;
  }
): BuilderCallIR {
  return {
    kind: 'builder-call',
    builderName,
    args: options?.args ?? [],
    children: options?.children ?? [],
    modifiers: options?.modifiers ?? [],
    sourceLocation: options?.sourceLocation,
  };
}

export function forEach(
  list: ExprIR,
  body: NodeIR,
  options?: {
    itemName?: string;
    indexName?: string;
    key?: ExprIR;
    sourceLocation?: SourceLocation;
  }
): ForEachIR {
  return {
    kind: 'for-each',
    list,
    body,
    itemName: options?.itemName ?? 'item',
    indexName: options?.indexName,
    key: options?.key,
    sourceLocation: options?.sourceLocation,
  };
}

export function ifStatement(
  branches: readonly IfBranchIR[],
  elseBranch?: NodeIR,
  options?: { sourceLocation?: SourceLocation }
): IfIR {
  return {
    kind: 'if',
    branches,
    elseBranch,
    sourceLocation: options?.sourceLocation,
  };
}

export function ifBranch(condition: ExprIR, body: NodeIR): IfBranchIR {
  return { condition, body };
}

export function modifier(
  name: string,
  args: readonly ExprIR[],
  options?: { sourceLocation?: SourceLocation }
): ModifierIR {
  return {
    kind: 'modifier',
    name,
    args,
    sourceLocation: options?.sourceLocation,
  };
}

export function arg(value: ExprIR, name?: string): ArgIR {
  return { kind: 'arg', name, value };
}

export function prop(name: string, value: ExprIR): PropIR {
  return { kind: 'prop', name, value };
}

export function literal(
  value: string | number | boolean | null | undefined
): LiteralIR {
  const literalType =
    typeof value === 'string'
      ? 'string'
      : typeof value === 'number'
        ? 'number'
        : typeof value === 'boolean'
          ? 'boolean'
          : value === null
            ? 'null'
            : 'undefined';
  return { kind: 'literal', value, literalType };
}

export function identifier(name: string): IdentifierIR {
  return { kind: 'identifier', name };
}

export function member(
  object: ExprIR,
  property: string,
  options?: { optional?: boolean }
): MemberIR {
  return { kind: 'member', object, property, optional: options?.optional };
}

export function call(callee: ExprIR, args: readonly ExprIR[]): CallIR {
  return { kind: 'call', callee, args };
}

export function binary(operator: string, left: ExprIR, right: ExprIR): BinaryIR {
  return { kind: 'binary', operator, left, right };
}

export function unary(operator: string, operand: ExprIR): UnaryIR {
  return { kind: 'unary', operator, operand };
}

export function conditional(
  condition: ExprIR,
  consequent: ExprIR,
  alternate: ExprIR
): ConditionalIR {
  return { kind: 'conditional', condition, consequent, alternate };
}

export function objectExpr(properties: readonly ObjectPropertyIR[]): ObjectIR {
  return { kind: 'object', properties };
}

export function objectProperty(
  key: string,
  value: ExprIR,
  options?: { computed?: boolean; shorthand?: boolean }
): ObjectPropertyIR {
  return {
    key,
    value,
    computed: options?.computed,
    shorthand: options?.shorthand,
  };
}

export function arrayExpr(elements: readonly ExprIR[]): ArrayIR {
  return { kind: 'array', elements };
}

export function arrowFunction(
  params: readonly ParamIR[],
  body: ExprIR
): ArrowFunctionIR {
  return { kind: 'arrow-function', params, body };
}

export function templateLiteral(parts: readonly (string | ExprIR)[]): TemplateLiteralIR {
  return { kind: 'template-literal', parts };
}

export function unknown(raw: string, reason: string): UnknownIR {
  return { kind: 'unknown', raw, reason };
}

export function thisExpr(): IdentifierIR {
  return identifier('this');
}

export function thisMember(property: string): MemberIR {
  return member(thisExpr(), property);
}

// ─── Projection Boundary (P12) ───

export function componentIndex(ir: ComponentIR): ComponentIndex {
  return {
    name: ir.name,
    sourcePath: ir.sourcePath,
    sourceLocation: ir.sourceLocation,
    exported: ir.metadata.isExported,
    decorators: ir.metadata.decorators,
    paramCount: ir.params.length,
    localCount: ir.locals.length,
    builderCount: ir.builders.length,
    styleCount: ir.styles.length,
    eventCount: ir.events.length,
  };
}

export function bindingSummary(ir: ComponentIR): BindingSummary {
  // Build monitor reverse-map: which locals are monitored by which methods
  const monitorMap = new Map<string, string>();
  for (const loc of ir.locals) {
    if (loc.monitor) {
      monitorMap.set(loc.name, loc.monitor);
    }
  }

  return {
    params: ir.params.map((p) => ({
      name: p.name,
      typeName: p.typeName,
      isRequired: p.isRequired,
      monitoredBy: monitorMap.get(p.name),
    })),
    locals: ir.locals.map((l) => ({
      name: l.name,
      typeName: l.typeName,
      monitor: l.monitor,
    })),
    monitors: ir.locals
      .filter((l) => l.monitor)
      .map((l) => ({ field: l.name, method: l.monitor! })),
  };
}

export function projectionPayload(
  ir: ComponentIR,
  options: {
    parserName: 'ArkTsAstParser' | 'ArkTsParser';
    preprocessed: boolean;
    lossReport?: LossEntry[];
    renderMode?: RenderMode;
  }
): ProjectionPayload {
  return {
    componentIndex: componentIndex(ir),
    bindingSummary: bindingSummary(ir),
    lossReport: options.lossReport ?? [],
    parserIdentity: {
      name: options.parserName,
      preprocessed: options.preprocessed,
    },
    webui: ir.webui ? webuiProjection(ir, { renderMode: options.renderMode }) : undefined,
  };
}

// ─── WebUI IR Extension (P13) ───

export function componentIdentity(options?: {
  componentId?: string;
  stableName?: string;
  sourceKey?: string;
}): ComponentIdentity {
  return {
    componentId: options?.componentId,
    stableName: options?.stableName,
    sourceKey: options?.sourceKey,
  };
}

export function nodeIdentity(options?: {
  nodeId?: string;
  key?: string;
  sourceKey?: string;
}): NodeIdentity {
  return {
    nodeId: options?.nodeId,
    key: options?.key,
    sourceKey: options?.sourceKey,
  };
}

export function actionDescriptor(
  name: string,
  options?: {
    event?: string;
    payloadHint?: string;
    permissionHint?: string;
    sessionPolicy?: 'required' | 'optional' | 'none';
    idempotency?: 'required' | 'optional' | 'none';
  }
): ActionDescriptor {
  return {
    name,
    event: options?.event,
    payloadHint: options?.payloadHint,
    permissionHint: options?.permissionHint,
    sessionPolicy: options?.sessionPolicy,
    idempotency: options?.idempotency,
  };
}

export function islandDescriptor(options?: {
  islandId?: string;
  resumeKey?: string;
  activation?: 'none' | 'visible' | 'interaction' | 'manual';
}): IslandDescriptor {
  return {
    islandId: options?.islandId,
    resumeKey: options?.resumeKey,
    activation: options?.activation,
  };
}

export function webuiMetadata(options?: {
  identity?: ComponentIdentity;
  renderMode?: RenderMode;
  actions?: readonly ActionDescriptor[];
  island?: IslandDescriptor;
}): WebUIMetadata {
  return {
    identity: options?.identity,
    renderMode: options?.renderMode,
    actions: options?.actions,
    island: options?.island,
  };
}

export function webuiProjection(
  ir: ComponentIR,
  options?: {
    renderMode?: RenderMode;
  }
): WebUIProjection {
  const actions: ActionDescriptor[] = [];
  const islands: IslandDescriptor[] = [];
  const nodeIdentities: NodeIdentity[] = [];

  // Collect from component-level webui metadata
  if (ir.webui) {
    if (ir.webui.identity) {
      // Component identity is the projection's componentIdentity
    }
    if (ir.webui.actions) {
      actions.push(...ir.webui.actions);
    }
    if (ir.webui.island) {
      islands.push(ir.webui.island);
    }
  }

  // Walk the build tree to collect node-level webui metadata
  function walkNode(node: NodeIR): void {
    if ('webui' in node && node.webui) {
      if (node.webui.identity) {
        nodeIdentities.push(node.webui.identity);
      }
      if (node.webui.actions) {
        actions.push(...node.webui.actions);
      }
      if (node.webui.island) {
        islands.push(node.webui.island);
      }
    }
    // Recurse into children
    if ('children' in node && Array.isArray((node as { children?: readonly NodeIR[] }).children)) {
      for (const child of (node as { children: readonly NodeIR[] }).children) {
        walkNode(child);
      }
    }
    if ('body' in node && (node as { body?: NodeIR }).body) {
      walkNode((node as { body: NodeIR }).body);
    }
    if ('branches' in node && Array.isArray((node as { branches?: readonly IfBranchIR[] }).branches)) {
      for (const branch of (node as { branches: readonly IfBranchIR[] }).branches) {
        walkNode(branch.body);
      }
    }
    if ('elseBranch' in node && (node as { elseBranch?: NodeIR }).elseBranch) {
      walkNode((node as { elseBranch: NodeIR }).elseBranch);
    }
  }

  walkNode(ir.build);

  return {
    componentIdentity: ir.webui?.identity ?? { stableName: ir.name, sourceKey: ir.sourcePath },
    renderMode: options?.renderMode ?? ir.webui?.renderMode,
    nodeIdentities,
    actionDescriptors: actions,
    islandDescriptors: islands,
  };
}
