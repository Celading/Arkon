# Arkon

Arkon 是一个 **ArkUI 启发的跨 UI 编译器**。用一种声明式语法写组件，编译为 HTML、React 或 Vue。

```bash
npx tsx bin/arkon-cli.ts Button.ats -t react -o dist/Button.tsx
```

---

## 编译管道

```
.ats 源文件 → Parser → IR → Backend → 目标代码
                           ├── HtmlBackend  → HTML
                           ├── ReactBackend → React Component
                           └── VueBackend   → Vue SFC
```

## 快速开始

```bash
npm install
npm test          # 142 个测试全部通过
npm run typecheck # TypeScript strict check
npm run build     # 编译 TypeScript
```

**命令行**

```bash
# HTML 预览
npx tsx bin/arkon-cli.ts fixtures/ark-like/basic/HelloWorld.ats

# React 组件
npx tsx bin/arkon-cli.ts fixtures/ark-like/basic/Counter.ats -t react

# Vue SFC
npx tsx bin/arkon-cli.ts fixtures/ark-like/basic/ConditionalRender.ats -t vue
```

**代码调用**

```typescript
import { compile, compileToReact, compileToVue } from '@arkon/compiler';

const source = `
@ComponentV2
export struct Hello {
  build() {
    Text('Hello, Arkon!').fontSize(24)
  }
}
`;

const result = compile(source, { entry: 'Hello.ats' });
console.log(result.html); // HTML 输出
```

## 目录

```
Arkon/
├── src/
│   ├── ir/             # IR 类型定义、工厂函数、全局上下文
│   ├── parser/         # .ats 解析器
│   ├── backend/        # HTML / React / Vue 代码生成后端
│   └── index.ts        # 公共 API
├── bin/                # CLI 入口
├── fixtures/           # .ats 测试用例
│   ├── ark-like/       # Ark-like 语体
│   └── golden/         # Golden test 期望输出
├── manual/
│   ├── md/             # 用户文档 (Markdown)
│   └── skill/          # Agent skill (待添加)
├── docs/               # IR Schema 设计文档
└── tools/              # 工具和遗留原型
```

## 语法

### 组件

```
@ComponentV2
export struct Counter {
  @Local count: number = 0

  build() {
    Column({ space: 12 }) {
      Text(`Count: ${this.count}`).fontSize(24)
      Row({ space: 8 }) {
        Button('-').onClick(() => { this.count-- })
        Button('+').onClick(() => { this.count++ })
      }
    }
    .padding(20)
  }
}
```

### 控制流

```
if (this.isLoggedIn) {
  Text(`Welcome, ${this.name}`)
} else {
  Text('Please log in')
}

ForEach(this.items, (item: string, index: number) => {
  Text(`${index}: ${item}`)
})
```

### 修饰符

```
Text('Hello')
  .fontSize(18)
  .fontColor('#333')
  .fontWeight(600)
  .padding({ left: 12, right: 12 })
  .backgroundColor('#F0F0F0')
  .borderRadius(8)
```

### Builder

```
@Builder
Card(title: string, content: string) {
  Column() {
    Text(title).fontSize(20).fontWeight(600)
    Text(content).fontSize(14)
  }
  .padding(16)
  .backgroundColor('#FFF')
  .borderRadius(12)
}
```

## 输出目标

| 目标 | CLI 参数 | 输出 |
|------|---------|------|
| HTML | `-t html` | 自包含 HTML 页面 |
| React | `-t react` | 函数组件 + JSX + hooks |
| Vue | `-t vue` | SFC + script setup |

## API

```typescript
import {
  compile,              // .ats → HTML
  compileBundle,        // 多文件 / 多组件编译
  compileToReact,       // .ats → React
  compileToVue,         // .ats → Vue
  ArkTsAstParser,       // 默认 AST 解析器
  ArkTsParser,          // .ats → IR
  HtmlBackend,          // IR → HTML
  ReactBackend,         // IR → React
  VueBackend,           // IR → Vue
} from '@arkon/compiler';
```

详见 [API 文档](manual/md/api.md)。

## 当前能力边界

- 默认解析器是基于 TypeScript compiler API 的 `ArkTsAstParser`，旧正则解析器保留为 `legacyParser` 诊断回退。
- 支持 HTML、React、Vue 三类输出目标，以及多文件 `compileBundle()` 编译。
- WebUI metadata 已进入 IR 和后端输出，可通过 `data-arkon-*` 属性供 IgniteKit.WebUI 等运行时消费。
- Arkon 只负责语法、IR、投影和目标代码生成；WebSocket、HTTP、SSR/LiveView runtime 不在当前包内。
- 本项目是 ArkUI-inspired 编译器，不是 ArkUI、ArkUI-X、HarmonyOS 或 OpenHarmony 官方实现。

## 文档

- [用户手册](manual/md/index.md) — 快速开始和 .ats 语法
- [修饰符参考](manual/md/modifiers.md) — 84+ 样式修饰符
- [IR Schema](manual/md/ir.md) — 中间表示类型系统
- [示例](manual/md/examples.md) — 组件示例代码
- [Web 站点](../arkon-web-pages/index.html) — 静态主页
