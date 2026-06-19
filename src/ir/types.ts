export interface SourceLocation {
  file: string;
  startLine: number;
  startColumn: number;
  endLine: number;
  endColumn: number;
  /**
   * Origin of this location — makes source-origin truth explicit.
   * - 'original': position measured from unmodified source
   * - 'preprocessed': position measured after preprocessing (e.g. struct→class)
   * When preprocessing does not shift line/column offsets (as with same-length
   * replacements), 'preprocessed' positions are numerically identical to
   * 'original', but the label keeps the distinction honest.
   */
  origin?: 'original' | 'preprocessed';
}

export interface ComponentMetadata {
  isExported: boolean;
  decorators: readonly string[];
}

// ─── Projection Boundary (P12) ───
// Stable parser-facing projection payloads so consumer surfaces
// stop depending on parser-private detail.

export interface ComponentIndex {
  name: string;
  sourcePath?: string;
  sourceLocation?: SourceLocation;
  exported: boolean;
  decorators: readonly string[];
  paramCount: number;
  localCount: number;
  builderCount: number;
  styleCount: number;
  eventCount: number;
}

export interface BindingSummary {
  params: readonly { name: string; typeName?: string; isRequired: boolean; monitoredBy?: string }[];
  locals: readonly { name: string; typeName?: string; monitor?: string }[];
  monitors: readonly { field: string; method: string }[];
}

export interface LossEntry {
  kind: 'unsupported-syntax' | 'degraded-expansion' | 'backend-drop';
  message: string;
  location?: SourceLocation;
}

export interface ProjectionPayload {
  componentIndex: ComponentIndex;
  bindingSummary: BindingSummary;
  lossReport: LossEntry[];
  parserIdentity: {
    name: 'ArkTsAstParser' | 'ArkTsParser';
    preprocessed: boolean;
  };
  webui?: WebUIProjection;
}

// ─── Parser Evidence Bundle (P12) ───
// Debug/diagnostic payload for regression, golden diff, and
// future backend/importer diagnosis.

// ─── WebUI IR Extension (P13) ───
// Stable IR-level surface for downstream consumers (IgniteKit.WebUI, etc.)
// that need component/node identity, render mode, action placeholders,
// and island/resume metadata — without depending on parser-private detail
// or backend-specific output format.

export type RenderMode = 'static' | 'serverDriven' | 'island' | 'clientRuntime';

export interface ComponentIdentity {
  readonly componentId?: string;
  readonly stableName?: string;
  readonly sourceKey?: string;
}

export interface NodeIdentity {
  readonly nodeId?: string;
  readonly key?: string;
  readonly sourceKey?: string;
}

export interface ActionDescriptor {
  readonly name: string;
  readonly event?: string;
  readonly payloadHint?: string;
  readonly permissionHint?: string;
  readonly sessionPolicy?: 'required' | 'optional' | 'none';
  readonly idempotency?: 'required' | 'optional' | 'none';
}

export interface IslandDescriptor {
  readonly islandId?: string;
  readonly resumeKey?: string;
  readonly activation?: 'none' | 'visible' | 'interaction' | 'manual';
}

export interface WebUIMetadata {
  readonly identity?: ComponentIdentity | NodeIdentity;
  readonly renderMode?: RenderMode;
  readonly actions?: readonly ActionDescriptor[];
  readonly island?: IslandDescriptor;
}

export interface WebUIProjection {
  readonly componentIdentity: ComponentIdentity;
  readonly renderMode?: RenderMode;
  readonly nodeIdentities: readonly NodeIdentity[];
  readonly actionDescriptors: readonly ActionDescriptor[];
  readonly islandDescriptors: readonly IslandDescriptor[];
}

export interface ParserEvidence {
  /** Which parser produced this evidence */
  parserName: 'ArkTsAstParser' | 'ArkTsParser';
  /** Source file path */
  filePath: string;
  /** Preprocessing stage result (if applicable) */
  preprocess?: {
    transform: string;
    applied: boolean;
    replacementCount: number;
    notes: string[];
  };
  /** TS parse diagnostics captured during parsing */
  diagnostics: readonly ParserDiagnostic[];
  /** Per-component projection payloads */
  projections: readonly ProjectionPayload[];
  /** Timestamp of when this evidence was captured */
  capturedAt: string;
}

export interface ParserDiagnostic {
  code: number;
  category: 'error' | 'warning' | 'suggestion' | 'message';
  message: string;
  file?: string;
  startLine?: number;
  startColumn?: number;
}

export interface ComponentIR {
  readonly kind: 'component';
  readonly name: string;
  readonly sourcePath?: string;
  readonly sourceLocation?: SourceLocation;
  readonly params: readonly ParamIR[];
  readonly locals: readonly LocalIR[];
  readonly events: readonly EventDefIR[];
  readonly styles: readonly StyleIR[];
  readonly builders: readonly BuilderIR[];
  readonly build: NodeIR;
  readonly metadata: ComponentMetadata;
  readonly webui?: WebUIMetadata;
}

export interface ParamIR {
  readonly kind: 'param';
  readonly name: string;
  readonly typeName?: string;
  readonly isRequired: boolean;
  readonly defaultValue?: ExprIR;
  readonly sourceLocation?: SourceLocation;
}

export interface LocalIR {
  readonly kind: 'local';
  readonly name: string;
  readonly typeName?: string;
  readonly defaultValue?: ExprIR;
  readonly monitor?: string;
  readonly sourceLocation?: SourceLocation;
}

export interface EventDefIR {
  readonly kind: 'event-def';
  readonly name: string;
  readonly paramTypes?: readonly string[];
  readonly sourceLocation?: SourceLocation;
}

export interface StyleIR {
  readonly kind: 'style';
  readonly name: string;
  readonly modifiers: readonly ModifierIR[];
  readonly sourceLocation?: SourceLocation;
}

export interface BuilderIR {
  readonly kind: 'builder';
  readonly name: string;
  readonly params: readonly ParamIR[];
  readonly body: NodeIR;
  readonly isPrivate?: boolean;
  readonly sourceLocation?: SourceLocation;
}

export type NodeIR =
  | ElementIR
  | TextIR
  | FragmentIR
  | ComponentCallIR
  | BuilderCallIR
  | ForEachIR
  | IfIR;

interface BaseNodeIR {
  readonly kind: string;
  readonly sourceLocation?: SourceLocation;
  readonly webui?: WebUIMetadata;
}

export interface ElementIR extends BaseNodeIR {
  readonly kind: 'element';
  readonly name: string;
  readonly args: readonly ArgIR[];
  readonly children: readonly NodeIR[];
  readonly modifiers: readonly ModifierIR[];
}

export interface TextIR extends BaseNodeIR {
  readonly kind: 'text';
  readonly content: ExprIR;
  readonly modifiers: readonly ModifierIR[];
}

export interface FragmentIR extends BaseNodeIR {
  readonly kind: 'fragment';
  readonly children: readonly NodeIR[];
}

export interface ComponentCallIR extends BaseNodeIR {
  readonly kind: 'component-call';
  readonly componentName: string;
  readonly props: readonly PropIR[];
  readonly children: readonly NodeIR[];
  readonly modifiers: readonly ModifierIR[];
}

export interface BuilderCallIR extends BaseNodeIR {
  readonly kind: 'builder-call';
  readonly builderName: string;
  readonly args: readonly ExprIR[];
  readonly children: readonly NodeIR[];
  readonly modifiers: readonly ModifierIR[];
}

export interface ForEachIR extends BaseNodeIR {
  readonly kind: 'for-each';
  readonly list: ExprIR;
  readonly itemName: string;
  readonly indexName?: string;
  readonly body: NodeIR;
  readonly key?: ExprIR;
}

export interface IfIR extends BaseNodeIR {
  readonly kind: 'if';
  readonly branches: readonly IfBranchIR[];
  readonly elseBranch?: NodeIR;
}

export interface IfBranchIR {
  readonly condition: ExprIR;
  readonly body: NodeIR;
}

export interface ModifierIR {
  readonly kind: 'modifier';
  readonly name: string;
  readonly args: readonly ExprIR[];
  readonly sourceLocation?: SourceLocation;
}

export interface ArgIR {
  readonly kind: 'arg';
  readonly name?: string;
  readonly value: ExprIR;
}

export interface PropIR {
  readonly kind: 'prop';
  readonly name: string;
  readonly value: ExprIR;
}

export type ExprIR =
  | LiteralIR
  | IdentifierIR
  | MemberIR
  | CallIR
  | BinaryIR
  | UnaryIR
  | ConditionalIR
  | ObjectIR
  | ArrayIR
  | ArrowFunctionIR
  | TemplateLiteralIR
  | UnknownIR;

export interface LiteralIR {
  readonly kind: 'literal';
  readonly value: string | number | boolean | null | undefined;
  readonly literalType: 'string' | 'number' | 'boolean' | 'null' | 'undefined';
}

export interface IdentifierIR {
  readonly kind: 'identifier';
  readonly name: string;
}

export interface MemberIR {
  readonly kind: 'member';
  readonly object: ExprIR;
  readonly property: string;
  readonly optional?: boolean;
}

export interface CallIR {
  readonly kind: 'call';
  readonly callee: ExprIR;
  readonly args: readonly ExprIR[];
}

export interface BinaryIR {
  readonly kind: 'binary';
  readonly operator: string;
  readonly left: ExprIR;
  readonly right: ExprIR;
}

export interface UnaryIR {
  readonly kind: 'unary';
  readonly operator: string;
  readonly operand: ExprIR;
}

export interface ConditionalIR {
  readonly kind: 'conditional';
  readonly condition: ExprIR;
  readonly consequent: ExprIR;
  readonly alternate: ExprIR;
}

export interface ObjectIR {
  readonly kind: 'object';
  readonly properties: readonly ObjectPropertyIR[];
}

export interface ObjectPropertyIR {
  readonly key: string;
  readonly value: ExprIR;
  readonly computed?: boolean;
  readonly shorthand?: boolean;
}

export interface ArrayIR {
  readonly kind: 'array';
  readonly elements: readonly ExprIR[];
}

export interface ArrowFunctionIR {
  readonly kind: 'arrow-function';
  readonly params: readonly ParamIR[];
  readonly body: ExprIR | BlockIR;
}

export interface BlockIR {
  readonly kind: 'block';
  readonly statements: readonly StatementIR[];
}

export interface TemplateLiteralIR {
  readonly kind: 'template-literal';
  readonly parts: readonly TemplatePartIR[];
}

export type TemplatePartIR = string | ExprIR;

export interface UnknownIR {
  readonly kind: 'unknown';
  readonly raw: string;
  readonly reason: string;
}

export type StatementIR = ExprIR | ReturnStatementIR | VariableStatementIR;

export interface ReturnStatementIR {
  readonly kind: 'return';
  readonly value?: ExprIR;
}

export interface VariableStatementIR {
  readonly kind: 'variable';
  readonly name: string;
  readonly initializer: ExprIR;
}

export const NATIVE_COMPONENTS: readonly string[] = [
  'AlphabetIndexer',
  'Blank',
  'Button',
  'Canvas',
  'Column',
  'Divider',
  'Flex',
  'Grid',
  'GridItem',
  'Image',
  'ImageSpan',
  'List',
  'ListItem',
  'LoadingProgress',
  'Marquee',
  'NavDestination',
  'NavRouter',
  'Navigation',
  'Progress',
  'Refresh',
  'RelativeContainer',
  'RichEditor',
  'Row',
  'Scroll',
  'SideBarContainer',
  'Slider',
  'Span',
  'Stack',
  'Swiper',
  'SymbolGlyph',
  'TabContent',
  'Tabs',
  'Text',
  'TextArea',
  'TextInput',
  'Toggle',
  'Video',
  'WaterFlow',
] as const;

export type NativeComponent = (typeof NATIVE_COMPONENTS)[number];

export function isNativeComponent(name: string): name is NativeComponent {
  return NATIVE_COMPONENTS.includes(name as NativeComponent);
}

export const STYLE_MODIFIERS: readonly string[] = [
  'width',
  'height',
  'padding',
  'margin',
  'backgroundColor',
  'linearGradient',
  'borderRadius',
  'fontColor',
  'fontSize',
  'fontWeight',
  'letterSpacing',
  'opacity',
  'visibility',
  'position',
  'zIndex',
  'flexGrow',
  'layoutWeight',
  'justifyContent',
  'alignItems',
  'aspectRatio',
  'constraintSize',
  'translate',
  'rowsGap',
  'columnsTemplate',
  'textAlign',
  'clip',
  'border',
  'shadow',
  'backgroundImage',
  'borderWidth',
  'borderColor',
  'borderStyle',
  'minWidth',
  'maxWidth',
  'minHeight',
  'maxHeight',
  'flex',
  'flexBasis',
  'flexShrink',
  'flexWrap',
  'alignSelf',
  'order',
  'overflow',
  'cursor',
  'backdropBlur',
  'blur',
  'brightness',
  'contrast',
  'grayscale',
  'hueRotate',
  'invert',
  'saturate',
  'sepia',
  'rotate',
  'scale',
  'transform',
  'transformOrigin',
  'transition',
  'animation',
  'animationDuration',
  'animationTimingFunction',
  'animationDelay',
  'animationIterationCount',
  'animationDirection',
  'animationFillMode',
  'animationPlayState',
  'lineHeight',
  'textDecoration',
  'textOverflow',
  'whiteSpace',
  'wordBreak',
  'wordSpacing',
  'fontFamily',
  'fontStyle',
  'fontVariant',
  'content',
  'expandSafeArea',
  'lightUpEffect',
  'gesture',
] as const;

export type StyleModifier = (typeof STYLE_MODIFIERS)[number];

export function isStyleModifier(name: string): name is StyleModifier {
  return STYLE_MODIFIERS.includes(name as StyleModifier);
}

export const EVENT_MODIFIERS: readonly string[] = [
  'onClick',
  'onTouch',
  'onHover',
  'onAppear',
  'onDisappear',
  'gesture',
  'animation',
  'bindSheet',
  'onAreaChange',
  'onKeyEvent',
  'onFocus',
  'onBlur',
  'onMouse',
  'onDragStart',
  'onDragEnter',
  'onDragMove',
  'onDragLeave',
  'onDrop',
  'onDragEnd',
  'onScroll',
  'onScrollBegin',
  'onScrollEnd',
  'onScrollIndex',
  'onReachStart',
  'onReachEnd',
  'onRefresh',
  'onLoad',
  'onError',
  'onComplete',
  'onPlay',
  'onPause',
  'onFinish',
  'onSeeking',
  'onSeeked',
  'onTimeUpdate',
  'onVolumeChange',
  'onFullscreenChange',
  'onPrepared',
  'onReset',
  'onStop',
  'onRenderExit',
  'onReady',
  'onChange',
  'onSelect',
  'onConfirm',
  'onSubmit',
  'onCancel',
  'onInput',
  'onEditChange',
  'onTextChange',
  'onSelectionChange',
  'onContentScroll',
  'onContentSizeChange',
  'onWillShow',
  'onWillHide',
  'onShown',
  'onHidden',
  'onBackPressed',
  'onBackPress',
  'onPageShow',
  'onPageHide',
  'aboutToAppear',
  'aboutToDisappear',
] as const;

export type EventModifier = (typeof EVENT_MODIFIERS)[number];

export function isEventModifier(name: string): name is EventModifier {
  return EVENT_MODIFIERS.includes(name as EventModifier);
}
