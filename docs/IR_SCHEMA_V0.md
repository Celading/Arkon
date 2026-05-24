# IR Schema v0

This document defines the initial Intermediate Representation schema for the Arkon compiler.

## Design Principles

1. **Backend-agnostic**: IR should not contain backend-specific concepts
2. **Lossless for supported features**: Supported patterns must be fully representable
3. **Explicit gaps**: Unsupported features should be marked, not silently dropped
4. **Serializable**: IR must be JSON-serializable for snapshots and debugging

## Core Types

### ComponentIR

The root IR node for any component definition.

```typescript
interface ComponentIR {
  kind: 'component';
  name: string;
  sourcePath?: string;
  sourceLocation?: SourceLocation;
  
  params: ParamIR[];
  locals: LocalIR[];
  events: EventDefIR[];
  
  builders: BuilderIR[];
  build: NodeIR;
  
  metadata: ComponentMetadata;
}

interface ComponentMetadata {
  isExported: boolean;
  decorators: string[];
}

interface SourceLocation {
  file: string;
  startLine: number;
  startColumn: number;
  endLine: number;
  endColumn: number;
}
```

### NodeIR

Represents a single element in the component tree.

```typescript
type NodeIR = 
  | ElementIR 
  | TextIR 
  | FragmentIR 
  | ComponentCallIR 
  | BuilderCallIR
  | ForEachIR 
  | IfIR;

interface BaseNodeIR {
  kind: string;
  sourceLocation?: SourceLocation;
}

interface ElementIR extends BaseNodeIR {
  kind: 'element';
  name: string;
  args: ArgIR[];
  children: NodeIR[];
  modifiers: ModifierIR[];
}

interface TextIR extends BaseNodeIR {
  kind: 'text';
  content: ExprIR;
  modifiers: ModifierIR[];
}

interface FragmentIR extends BaseNodeIR {
  kind: 'fragment';
  children: NodeIR[];
}

interface ComponentCallIR extends BaseNodeIR {
  kind: 'component-call';
  componentName: string;
  props: PropIR[];
  children: NodeIR[];
  modifiers: ModifierIR[];
}

interface BuilderCallIR extends BaseNodeIR {
  kind: 'builder-call';
  builderName: string;
  args: ExprIR[];
  children: NodeIR[];
  modifiers: ModifierIR[];
}
```

### Control Flow IR

```typescript
interface ForEachIR extends BaseNodeIR {
  kind: 'for-each';
  list: ExprIR;
  itemName: string;
  indexName?: string;
  body: NodeIR;
  key?: ExprIR;
}

interface IfIR extends BaseNodeIR {
  kind: 'if';
  branches: IfBranchIR[];
  elseBranch?: NodeIR;
}

interface IfBranchIR {
  condition: ExprIR;
  body: NodeIR;
}
```

### State and Props IR

```typescript
interface ParamIR {
  kind: 'param';
  name: string;
  typeName?: string;
  isRequired: boolean;
  defaultValue?: ExprIR;
  sourceLocation?: SourceLocation;
}

interface LocalIR {
  kind: 'local';
  name: string;
  typeName?: string;
  defaultValue?: ExprIR;
  monitor?: string;
  sourceLocation?: SourceLocation;
}

interface EventDefIR {
  kind: 'event-def';
  name: string;
  paramTypes?: string[];
  sourceLocation?: SourceLocation;
}
```

### Style IR

```typescript
interface ModifierIR {
  kind: 'modifier';
  name: string;
  args: ExprIR[];
  sourceLocation?: SourceLocation;
}

interface StyleIR {
  properties: StylePropertyIR[];
}

interface StylePropertyIR {
  name: string;
  value: ExprIR;
  important?: boolean;
}
```

### Expression IR

```typescript
type ExprIR = 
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
  | UnknownIR;

interface LiteralIR {
  kind: 'literal';
  value: string | number | boolean | null | undefined;
  literalType: 'string' | 'number' | 'boolean' | 'null' | 'undefined';
}

interface IdentifierIR {
  kind: 'identifier';
  name: string;
}

interface MemberIR {
  kind: 'member';
  object: ExprIR;
  property: string;
  optional?: boolean;
}

interface CallIR {
  kind: 'call';
  callee: ExprIR;
  args: ExprIR[];
}

interface BinaryIR {
  kind: 'binary';
  operator: string;
  left: ExprIR;
  right: ExprIR;
}

interface UnaryIR {
  kind: 'unary';
  operator: string;
  operand: ExprIR;
}

interface ConditionalIR {
  kind: 'conditional';
  condition: ExprIR;
  consequent: ExprIR;
  alternate: ExprIR;
}

interface ObjectIR {
  kind: 'object';
  properties: ObjectPropertyIR[];
}

interface ObjectPropertyIR {
  key: string;
  value: ExprIR;
  computed?: boolean;
  shorthand?: boolean;
}

interface ArrayIR {
  kind: 'array';
  elements: ExprIR[];
}

interface ArrowFunctionIR {
  kind: 'arrow-function';
  params: ParamIR[];
  body: ExprIR | BlockIR;
}

interface BlockIR {
  kind: 'block';
  statements: StatementIR[];
}

interface UnknownIR {
  kind: 'unknown';
  raw: string;
  reason: string;
}
```

### Builder IR

```typescript
interface BuilderIR {
  kind: 'builder';
  name: string;
  params: ParamIR[];
  body: NodeIR;
  isPrivate?: boolean;
  sourceLocation?: SourceLocation;
}
```

### Arg and Prop IR

```typescript
interface ArgIR {
  kind: 'arg';
  name?: string;
  value: ExprIR;
}

interface PropIR {
  kind: 'prop';
  name: string;
  value: ExprIR;
}
```

## Native Components (P1)

The following native components are supported in IR v0:

| Component | Description | Args |
|-----------|-------------|------|
| `Column` | Vertical flex container | `space` |
| `Row` | Horizontal flex container | `space` |
| `Flex` | Generic flex container | `direction`, `justifyContent`, `alignItems` |
| `Stack` | Stacked container | - |
| `RelativeContainer` | Positioned container | - |
| `Scroll` | Scrollable container | - |
| `Grid` | Grid container | `columnsTemplate`, `rowsGap` |
| `GridItem` | Grid item wrapper | - |
| `Text` | Text element | content (via args) |
| `Image` | Image element | `src` |
| `Button` | Button element | - |
| `Divider` | Horizontal divider | - |
| `Slider` | Range slider | - |
| `SymbolGlyph` | Icon/symbol | `icon` |
| `Tabs` | Tab container | - |
| `TabContent` | Tab content | - |

## Supported Modifiers (P1)

| Modifier | CSS Mapping | Notes |
|----------|-------------|-------|
| `width` | `width` | Length value |
| `height` | `height` | Length value |
| `padding` | `padding` | Box value |
| `margin` | `margin` | Box value |
| `backgroundColor` | `background-color` | Color value |
| `linearGradient` | `background` | Gradient string |
| `borderRadius` | `border-radius` | Radius value |
| `fontColor` | `color` | Color value |
| `fontSize` | `font-size` | Length value |
| `fontWeight` | `font-weight` | Number/string |
| `opacity` | `opacity` | Number |
| `visibility` | `display` | 0=visible, 2=none |
| `position` | `position: absolute` + offsets | Position object |
| `zIndex` | `z-index` | Number |
| `flexGrow` | `flex-grow` | Number |
| `layoutWeight` | `flex` | Flex shorthand |
| `justifyContent` | `justify-content` | Flex alignment |
| `alignItems` | `align-items` | Flex alignment |
| `aspectRatio` | `aspect-ratio` | Number |
| `constraintSize` | `min/max-width/height` | Constraint object |
| `translate` | `transform` | Translate object |

## Event Modifiers (P2+)

These modifiers are recognized but not fully implemented in P1:

| Modifier | Notes |
|----------|-------|
| `onClick` | Click handler |
| `onTouch` | Touch handler |
| `onHover` | Hover handler |
| `onAppear` | Lifecycle: appear |
| `onDisappear` | Lifecycle: disappear |
| `gesture` | Gesture handler |
| `animation` | Animation config |

## JSON Example

```json
{
  "kind": "component",
  "name": "DeviceCard",
  "sourcePath": "fixtures/ark-like/components/DeviceCard.ets",
  "params": [],
  "locals": [],
  "events": [],
  "builders": [],
  "build": {
    "kind": "element",
    "name": "Column",
    "args": [],
    "children": [
      {
        "kind": "element",
        "name": "Text",
        "args": [
          {
            "kind": "arg",
            "value": {
              "kind": "literal",
              "value": "Xiaoyi AISpeak 2",
              "literalType": "string"
            }
          }
        ],
        "children": [],
        "modifiers": [
          {
            "kind": "modifier",
            "name": "fontColor",
            "args": [
              {
                "kind": "member",
                "object": { "kind": "identifier", "name": "Style" },
                "property": "ColorsBg"
              }
            ]
          },
          {
            "kind": "modifier",
            "name": "fontSize",
            "args": [
              { "kind": "literal", "value": 16, "literalType": "number" }
            ]
          }
        ]
      }
    ],
    "modifiers": [
      {
        "kind": "modifier",
        "name": "width",
        "args": [
          { "kind": "literal", "value": "100%", "literalType": "string" }
        ]
      },
      {
        "kind": "modifier",
        "name": "borderRadius",
        "args": [
          { "kind": "literal", "value": 6, "literalType": "number" }
        ]
      }
    ]
  },
  "metadata": {
    "isExported": true,
    "decorators": ["ComponentV2"]
  }
}
```

## Acceptance Gate

IR Schema v0 is accepted when:

- [ ] Existing `PlayerController` can be represented without losing tree shape
- [ ] At least 10 small fixtures compile to valid IR
- [ ] IR is JSON-serializable
- [ ] Source locations are preserved for diagnostics

## References

- [PROJECT_CHARTER.md](../../docs/PROJECT_CHARTER.md)
- [TERMINOLOGY_MAP.md](../../docs/TERMINOLOGY_MAP.md)
- [REFERENCE_CORPUS.md](../../docs/REFERENCE_CORPUS.md)
- [build.js](./tools/arkts-html/build.js) - Current prototype
