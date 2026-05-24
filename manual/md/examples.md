# 示例

## Hello World

```ats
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
```

## 计数器

```ats
@ComponentV2
export struct Counter {
  @Local count: number = 0

  build() {
    Column({ space: 12 }) {
      Text(`Count: ${this.count}`)
        .fontSize(24)

      Row({ space: 8 }) {
        Button('-')
          .onClick(() => { this.count-- })

        Button('+')
          .onClick(() => { this.count++ })
      }
    }
    .padding(20)
  }
}
```

## 条件渲染

```ats
@ComponentV2
export struct ConditionalRender {
  @Local isLoggedIn: boolean = false
  @Local userName: string = 'Guest'

  build() {
    Column({ space: 16 }) {
      if (this.isLoggedIn) {
        Text(`Welcome, ${this.userName}!`)
          .fontColor('#00AA00')
      } else {
        Text('Please log in')
          .fontColor('#AA0000')
      }
    }
    .padding(16)
  }
}
```

## 列表渲染

```ats
@ComponentV2
export struct MediaGrid {
  private items: string[] = ['Photo 1', 'Photo 2', 'Photo 3']

  build() {
    Grid({ columnsTemplate: '1fr 1fr' }) {
      ForEach(this.items, (item: string) => {
        GridItem() {
          Column() {
            Image(item)
              .width('100%')
              .height(120)
            Text(item)
              .fontSize(14)
              .margin({ top: 8 })
          }
        }
        .borderRadius(8)
        .backgroundColor('#F5F5F5')
      })
    }
    .padding(16)
  }
}
```

## 带 Builder 的组件

```ats
@ComponentV2
export struct BuilderExample {
  @Local title: string = 'Dashboard'

  @Builder
  HeaderSection(title: string) {
    Column() {
      Text(title)
        .fontSize(24)
        .fontWeight(600)
      Divider()
    }
    .margin({ bottom: 16 })
  }

  build() {
    Column({ space: 16 }) {
      this.HeaderSection(this.title)

      Text('Main content area')
        .fontSize(16)
    }
    .padding(24)
  }
}
```

## 带修饰符的按钮

```ats
@ComponentV2
export struct StyleModifiers {
  @Local isActive: boolean = false

  build() {
    Column({ space: 12 }) {
      Button('Primary')
        .backgroundColor('#007AFF')
        .fontColor('#FFF')
        .borderRadius(8)
        .padding({ left: 20, right: 20, top: 10, bottom: 10 })

      Button('Outlined')
        .borderWidth(1)
        .borderColor('#007AFF')
        .fontColor('#007AFF')
        .borderRadius(8)
        .padding({ left: 20, right: 20, top: 10, bottom: 10 })
    }
    .padding(16)
  }
}
```

## 切换到其他输出

```bash
# React
npx tsx bin/arkon-cli.ts Counter.ats -t react

# Vue
npx tsx bin/arkon-cli.ts Counter.ats -t vue
```