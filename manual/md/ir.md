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