# Arkon Implementation Lane

This directory is the default implementation lane for the `Arkon` workspace.

## Current State

**P1 In Progress**

- P0 document family has landed (see `../docs/`)
- IR Schema v0 implemented in TypeScript
- ArkTS parser and HTML backend created
- First fixtures created under `fixtures/ark-like/`
- 30 unit tests passing

## Directory Structure

```text
Arkon/
├── src/
│   ├── ir/
│   │   ├── types.ts           # IR type definitions
│   │   ├── factory.ts         # IR factory functions
│   │   └── serialize.ts       # IR serialization
│   ├── parser/
│   │   └── arkts.ts           # ArkTS -> IR parser
│   ├── backend/
│   │   └── html.ts            # IR -> HTML backend
│   └── index.ts               # Main entry point
├── docs/
│   └── IR_SCHEMA_V0.md        # IR schema design document
├── fixtures/
│   └── ark-like/
│       ├── basic/             # Basic component fixtures (.ats)
│       ├── components/        # Copied component examples
│       └── PlayerController.ats
├── tools/
│   └── arkts-html/
│       └── build.js           # Legacy prototype
├── package.json
└── tsconfig.json
```

## Compiler Pipeline

```text
.ats source → ArkTsParser → ComponentIR → HtmlBackend → HTML output
```

### Usage

```typescript
import { compile } from '@arkon/compiler';
import fs from 'fs';

const source = fs.readFileSync('Component.ats', 'utf-8');
const result = compile(source, { entry: 'Component.ats' });

console.log(result.component);  // ComponentIR
console.log(result.html);       // HTML output
```

## IR Types

Core IR types defined in `src/ir/types.ts`:

| Type | Description |
|------|-------------|
| `ComponentIR` | Root component representation |
| `NodeIR` | Element tree nodes (element, text, fragment, etc.) |
| `ExprIR` | Expression representation |
| `ModifierIR` | Style/behavior modifiers |
| `ForEachIR` | Loop control flow |
| `IfIR` | Conditional control flow |

## Parser

The `ArkTsParser` supports:

- `@ComponentV2` struct parsing
- `@Local`, `@Param`, `@Require`, `@Monitor`, `@Event` decorators
- `@Builder` reusable UI functions
- `ForEach`, `if/else` control flow
- Native components: Column, Row, Text, Image, Button, Grid, etc.
- Style modifiers: width, height, padding, margin, backgroundColor, etc.

## Backend

The `HtmlBackend` generates:

- Self-contained HTML preview
- CSS styles from modifiers
- Component wrapper divs

## Fixtures

Basic fixtures under `fixtures/ark-like/basic/`:

| Fixture | Features |
|---------|----------|
| HelloWorld | @Local, Text, Column, modifiers |
| Counter | State, Button, onClick |
| MediaGrid | Grid, GridItem, ForEach |
| ConditionalRender | if/else, boolean state |
| BuilderExample | @Builder, this.Builder() |
| StyleModifiers | Various style modifiers |

## Next Steps

1. **P1-G**: Golden IR tests for all fixtures
2. **P1-I**: Migrate existing prototype to IR pipeline
3. **P2-A**: React host backend

## References

- [PROJECT_CHARTER.md](../docs/PROJECT_CHARTER.md)
- [ROUTE_DECISION_RECORD.md](../docs/ROUTE_DECISION_RECORD.md)
- [TERMINOLOGY_MAP.md](../docs/TERMINOLOGY_MAP.md)
- [LICENSE_POLICY.md](../docs/LICENSE_POLICY.md)
- [REFERENCE_CORPUS.md](../docs/REFERENCE_CORPUS.md)
