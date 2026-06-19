# IR Schema

Arkon 的中间表示（IR）是编译器管道的核心。所有后端（HTML、React、Vue）都从相同的 IR 生成代码。

## 编译管道

```
.ats 源文件 → ArkTsParser → ComponentIR → Backend → 目标代码
```

## 核心类型

### ComponentIR

组件的顶层表示。

```typescript
interface ComponentIR {
  kind: 'component';
  name: string;
  params: ParamIR[];
  locals: LocalIR[];
  builders: BuilderIR[];
  build: NodeIR;
  webui?: WebUIMetadata;
}
```

### NodeIR

UI 树节点，可以是以下之一：

- `ElementIR` — 原生组件实例
- `TextIR` — 文本内容
- `FragmentIR` — 节点集合
- `ForEachIR` — 循环控制流
- `IfIR` — 条件控制流
- `BuilderCallIR` — Builder 调用

### ExprIR

表达式表示：

| 类型 | 说明 |
|------|------|
| `LiteralIR` | 字面量（字符串、数字、布尔） |
| `IdentifierIR` | 标识符引用 |
| `MemberIR` | 成员访问（`a.b`） |
| `BinaryIR` | 二元运算（`a + b`） |
| `ConditionalIR` | 三元条件（`a ? b : c`） |
| `CallIR` | 函数调用 |
| `ArrayIR` / `ObjectIR` | 数据结构 |
| `TemplateLiteralIR` | 模板字符串 |

### ModifierIR

修饰符表示：

```typescript
interface ModifierIR {
  kind: 'modifier';
  name: string;
  args: ExprIR[];
}
```

## 序列化

IR 可以序列化为 JSON：

```typescript
import { serializeIR } from '@arkon/compiler';

const json = serializeIR(componentIR);
// 可用于 golden tests 或调试
```

## Projection Payload

Parser 会输出稳定的 projection 边界，供后端、运行时或诊断工具消费，而不是依赖 parser 私有细节。

```typescript
interface ProjectionPayload {
  components: ComponentIndex[];
  bindings: BindingSummary[];
  losses: LossEntry[];
  webui?: WebUIProjection;
}
```

## WebUI Metadata

`WebUIMetadata` 可挂在组件或节点上，用来表达运行时需要的身份与交互信息：

- `identity`：组件或节点稳定身份。
- `renderMode`：如 `static`、`server`、`island` 等渲染模式。
- `actions`：运行时 action 描述。
- `island`：局部激活/恢复边界描述。

这些字段是运行时契约材料，不代表 Arkon 内置了服务端驱动 UI runtime。
