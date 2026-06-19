# API 参考

## compile()

将 `.ats` 源文件编译为 HTML。

```typescript
function compile(source: string, options: CompileOptions): CompileResult
```

**参数**

| 参数 | 类型 | 说明 |
|------|------|------|
| `source` | `string` | `.ats` 源文件内容 |
| `options.entry` | `string` | 源文件路径（用于错误报告） |
| `options.component` | `string` | 可选，指定要编译的组件名 |
| `options.target` | `'html' \| 'react' \| 'vue'` | 可选，目标格式 |

**返回值**

```typescript
interface CompileResult {
  component: ComponentIR;  // 中间表示
  html: string;            // 输出代码
  projection?: ProjectionPayload;
  errors: Array<{
    message: string;
    line?: number;
  }>;
}
```

`CompileOptions` 支持：

| 参数 | 类型 | 说明 |
|------|------|------|
| `legacyParser` | `boolean` | 使用旧正则解析器作为诊断回退 |
| `renderMode` | `RenderMode` | 为 WebUI projection 设置渲染模式 |

## compileToReact()

将 `.ats` 源文件编译为 React 函数组件。

```typescript
function compileToReact(source: string, options: CompileOptions): CompileResult
```

## compileToVue()

将 `.ats` 源文件编译为 Vue SFC（单文件组件）。

```typescript
function compileToVue(source: string, options: CompileOptions): CompileResult
```

## compileBundle()

将多个 `.ats` 源文件作为一个组件包编译。适用于组件间调用、Builder 参数替换和跨文件内联。

```typescript
function compileBundle(sources: Array<{
  path: string;
  source: string;
}>, options?: CompileBundleOptions): CompileBundleResult
```

返回值包含主组件输出、组件注册表、投影信息和错误列表。

## ArkTsAstParser

默认底层解析器，将 `.ats` 源码解析为 IR。它基于 TypeScript compiler API，并提供 source location、preprocess stage、parser evidence 和 projection 信息。

```typescript
import { ArkTsAstParser } from '@arkon/compiler';

const parser = new ArkTsAstParser();
const { components, errors } = parser.parse(source, 'Component.ats');
```

## ArkTsParser

旧正则解析器，保留用于 `legacyParser` 诊断回退，不建议作为新能力入口。

## HtmlBackend

IR 到 HTML 的后端。

```typescript
import { HtmlBackend } from '@arkon/compiler';

const backend = new HtmlBackend({ indent: '  ' });
const html = backend.generate(componentIR);
```

## ReactBackend

IR 到 React 的后端。

```typescript
import { ReactBackend } from '@arkon/compiler';

const backend = new ReactBackend({ indent: '  ' });
const code = backend.generate(componentIR);
// 输出: React 函数组件 + import 语句
```

## VueBackend

IR 到 Vue SFC 的后端。

```typescript
import { VueBackend } from '@arkon/compiler';

const backend = new VueBackend({
  indent: '  ',
  useScriptSetup: true  // 默认值
});
const code = backend.generate(componentIR);
// 输出: <template> + <script setup lang="ts">
```

## IR 工厂函数

用于程序化构造中间表示的辅助函数。

```typescript
import {
  component, element, modifier, literal,
  local, param, builder, thisMember,
  forEach, ifStatement, ifBranch
} from '@arkon/compiler';

const ir = component('MyComponent',
  element('Column', {
    children: [
      element('Text', {
        args: [{ kind: 'arg', value: literal('Hello') }]
      })
    ],
    modifiers: [
      modifier('width', [literal('100%')]),
      modifier('padding', [literal(16)])
    ]
  }),
  {
    locals: [local('message', { defaultValue: literal('World') })],
  }
);
```

## WebUI Projection

WebUI metadata 是可选 IR 扩展，用于让运行时消费组件身份、节点身份、action、island 和 render mode。

```typescript
import { compile } from '@arkon/compiler';

const result = compile(source, {
  entry: 'Panel.ats',
  renderMode: 'server'
});

console.log(result.projection?.webui);
```

Arkon 只生成 metadata 和目标代码，不负责 action transport、HTTP/WS runtime、JSON patch 或 session 状态。

## CLI

```bash
arkon <entry.ats> [options]

选项:
  -o, --out <path>       输出文件路径（默认：stdout）
  -t, --target <target>  输出目标：html | react | vue（默认：html）
  -c, --component <name> 要编译的组件名（默认：第一个）
  -b, --bundle           多文件 bundle 模式
  -d, --dir <path>       递归读取目录中的 .ats/.ets 文件
      --legacy-parser    使用旧解析器作为诊断回退
  -h, --help             显示帮助
  -v, --version          显示版本
```
