# Arkon 用户手册

Arkon 是一个 ArkUI 启发的跨 UI 编译器。你用一种声明式语法写组件，Arkon 将它们编译成目标 UI 框架的代码。

## 快速开始

### 安装

```bash
cd Arkon
npm install
npm test
npm run typecheck
npm run build
```

### 编译一个组件

```bash
# 编译为 HTML 预览
npx tsx bin/arkon-cli.ts fixtures/ark-like/basic/HelloWorld.ats

# 编译为 React 组件
npx tsx bin/arkon-cli.ts fixtures/ark-like/basic/HelloWorld.ats -t react

# 编译为 Vue SFC
npx tsx bin/arkon-cli.ts fixtures/ark-like/basic/HelloWorld.ats -t vue
```

### 在代码中使用

```typescript
import { compile, compileToReact, compileToVue } from '@arkon/compiler';

const source = `
@ComponentV2
export struct HelloWorld {
  @Local message: string = 'Hello, Arkon!'

  build() {
    Column({ space: 16 }) {
      Text(this.message)
        .fontColor('#333')
        .fontSize(18)
    }
    .width('100%')
    .padding(16)
  }
}
`;

const result = compile(source, { entry: 'HelloWorld.ats' });
console.log(result.html);
```

## .ats 语法

Arkon 使用 `.ats` 文件扩展名。语法基于 ArkUI 的声明式范式。
当前默认解析器是 `ArkTsAstParser`，旧解析器只作为 `legacyParser` 兼容/诊断回退。

### 组件定义

```
@ComponentV2
export struct 组件名 {
  // 局部状态
  @Local 变量名: 类型 = 初始值

  // 外部参数
  @Param 参数名: 类型

  build() {
    // UI 树
  }
}
```

### 内置组件

| 组件 | 说明 | HTML 输出 |
|------|------|-----------|
| `Column` | 垂直布局容器 | `<div>` |
| `Row` | 水平布局容器 | `<div>` |
| `Flex` | 弹性布局 | `<div>` |
| `Stack` | 层叠布局 | `<div>` |
| `Text` | 文本 | `<span>` |
| `Button` | 按钮 | `<button>` |
| `Image` | 图片 | `<img>` |
| `TextInput` | 文本输入 | `<input>` |
| `TextArea` | 多行输入 | `<textarea>` |
| `Toggle` | 开关 | `<input>` |
| `Slider` | 滑块 | `<input>` |
| `Progress` | 进度条 | `<progress>` |
| `Divider` | 分割线 | `<hr>` |

### 控制流

**条件渲染**

```
if (条件) {
  Text('A')
} else if (另一个条件) {
  Text('B')
} else {
  Text('C')
}
```

**列表渲染**

```
ForEach(数据源, (item: 类型, index: number) => {
  Text(item)
})
```

### Builder

可复用的 UI 片段：

```
@Builder
MyButton(label: string) {
  Button(label)
    .backgroundColor('#007AFF')
}

build() {
  Column() {
    this.MyButton('点击')
  }
}
```

## WebUI 元数据

Arkon 可以把服务端驱动 UI 所需的 metadata 写入 IR，并在 HTML / React / Vue 输出中保留为 `data-arkon-*` 属性。这个能力面向 IgniteKit.WebUI 一类运行时消费。

```ats
@ComponentV2
@WebUI({ renderMode: 'server' })
@Action('save', { event: 'click' })
export struct SavePanel {
  build() {
    Button('Save')
      .action('save', { event: 'click' })
      .webui({ sourceKey: 'save-button' })
  }
}
```

边界说明：

- Arkon 负责 parser、IR、projection 和 target backend。
- Arkon 不内置 HTTP、WebSocket、SSE、SSR runtime 或浏览器 patch runtime。
- WebUI action transport、JSON envelope、session 与 stream 能力应由下游运行时实现。
