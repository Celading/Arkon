# 修饰符参考

修饰符是链式方法来配置组件的样式和行为。

## 样式修饰符

### 尺寸

| 修饰符 | 示例 | CSS 等价 |
|--------|------|----------|
| `.width('100%')` | 宽度 | `width: 100%` |
| `.height(200)` | 高度 (px) | `height: 200px` |
| `.minWidth(100)` | 最小宽度 | `min-width: 100px` |
| `.maxWidth(800)` | 最大宽度 | `max-width: 800px` |
| `.minHeight(50)` | 最小高度 | `min-height: 50px` |
| `.maxHeight(600)` | 最大高度 | `max-height: 600px` |

### 间距

| 修饰符 | 示例 | CSS 等价 |
|--------|------|----------|
| `.padding(16)` | 内边距 | `padding: 16px` |
| `.margin(8)` | 外边距 | `margin: 8px` |
| `.padding({ left: 8, right: 8 })` | 方向内边距 | `padding: 8px` |

### 背景

| 修饰符 | 示例 | CSS 等价 |
|--------|------|----------|
| `.backgroundColor('#FFF')` | 背景色 | `background-color: #FFF` |
| `.linearGradient({ ... })` | 渐变背景 | `linear-gradient(...)` |

### 边框

| 修饰符 | 示例 | CSS 等价 |
|--------|------|----------|
| `.borderRadius(8)` | 圆角 | `border-radius: 8px` |
| `.borderWidth(1)` | 边框宽度 | `border-width: 1px` |
| `.borderColor('#DDD')` | 边框颜色 | `border-color: #DDD` |

### 文字

| 修饰符 | 示例 | CSS 等价 |
|--------|------|----------|
| `.fontColor('#333')` | 文字颜色 | `color: #333` |
| `.fontSize(18)` | 字号 | `font-size: 18px` |
| `.fontWeight(500)` | 字重 | `font-weight: 500` |
| `.lineHeight(24)` | 行高 | `line-height: 24px` |
| `.letterSpacing(1)` | 字间距 | `letter-spacing: 1px` |
| `.textAlign(1)` | 对齐 | `text-align: center` |

### 弹性布局

| 修饰符 | 示例 | CSS 等价 |
|--------|------|----------|
| `.justifyContent(2)` | 主轴对齐 | `justify-content: center` |
| `.alignItems(2)` | 交叉轴对齐 | `align-items: center` |
| `.flexGrow(1)` | 弹性增长 | `flex-grow: 1` |
| `.flexShrink(0)` | 弹性收缩 | `flex-shrink: 0` |
| `.flexBasis(200)` | 弹性基础 | `flex-basis: 200px` |

### 其他

| 修饰符 | 示例 | CSS 等价 |
|--------|------|----------|
| `.opacity(0.5)` | 透明度 | `opacity: 0.5` |
| `.position('absolute')` | 定位 | `position: absolute` |
| `.zIndex(10)` | 层级 | `z-index: 10` |
| `.shadow({ radius: 4, color: '#00000020' })` | 阴影 | `box-shadow: ...` |

### 对齐/方向常量

| 值 | 含义 |
|----|------|
| `0` | Start / Left |
| `1` | Center |
| `2` | End / Right |
| `3` | SpaceBetween |
| `4` | SpaceAround |
| `5` | SpaceEvenly |

## 事件修饰符

| 修饰符 | 说明 | React | Vue |
|--------|------|-------|-----|
| `.onClick(() => { ... })` | 点击 | `onClick` | `@click` |
| `.onAppear(() => { ... })` | 挂载 | `onMount` | `@vue:mounted` |
| `.onChange((v) => { ... })` | 变化 | `onChange` | `@change` |
| `.onFocus(() => { ... })` | 聚焦 | `onFocus` | `@focus` |
| `.onBlur(() => { ... })` | 失焦 | `onBlur` | `@blur` |