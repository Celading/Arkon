import { ArkTsParser } from '../parser/arkts.js';

describe('Counter.ats IR', () => {
  it('parses Column with space arg', () => {
    const source = `
@ComponentV2
export struct Counter {
  @Local count: number = 0

  build() {
    Column({ space: 12 }) {
      Text(\`Count: \${this.count}\`)
        .fontSize(24)
    }
    .padding(20)
  }
}
`;
    const parser = new ArkTsParser();
    const result = parser.parse(source, 'Counter.ats');
    
    expect(result.errors).toHaveLength(0);
    expect(result.components).toHaveLength(1);
    
    const build = result.components[0]!.build;
    if (build.kind === 'element') {
      expect(build.name).toBe('Column');
    }
  });

  it('parses onClick with arrow function (no params)', () => {
    const source = `
@ComponentV2
export struct Counter {
  @Local count: number = 0

  build() {
    Button('Click')
      .onClick(() => { this.count++ })
  }
}
`;
    const parser = new ArkTsParser();
    const result = parser.parse(source, 'Counter.ats');
    
    expect(result.errors).toHaveLength(0);
    
    const build = result.components[0]!.build;
    expect(build.kind).toBe('element');
    if (build.kind === 'element') {
      expect(build.name).toBe('Button');
      expect(build.modifiers.length).toBe(1);
      
      const onClick = build.modifiers[0]!;
      expect(onClick.name).toBe('onClick');
      expect(onClick.args.length).toBe(1);
      
      const arrowFn = onClick.args[0]!;
      expect(arrowFn.kind).toBe('arrow-function');
      if (arrowFn.kind === 'arrow-function') {
        expect(arrowFn.params).toHaveLength(0);
        expect(arrowFn.body.kind).toBe('block');
      }
    }
  });

  it('parses arrow function with single param', () => {
    const source = `
@ComponentV2
export struct List {
  build() {
    ForEach([1, 2, 3], (item) => { Text(item.toString()) })
  }
}
`;
    const parser = new ArkTsParser();
    const result = parser.parse(source, 'List.ats');
    
    expect(result.errors).toHaveLength(0);
    
    const build = result.components[0]!.build;
    expect(build.kind).toBe('for-each');
  });

  it('parses arrow function with multiple params', () => {
    const source = `
@ComponentV2
export struct List {
  build() {
    ForEach([1, 2, 3], (item, index) => { Text(item.toString()) })
  }
}
`;
    const parser = new ArkTsParser();
    const result = parser.parse(source, 'List.ats');
    
    expect(result.errors).toHaveLength(0);
    
    const build = result.components[0]!.build;
    expect(build.kind).toBe('for-each');
    if (build.kind === 'for-each') {
      expect(build.itemName).toBe('item');
      expect(build.indexName).toBe('index');
    }
  });

  it('parses arrow function with expression body', () => {
    const source = `
@ComponentV2
export struct Calc {
  build() {
    Button('Add')
      .onClick(() => this.add())
  }
}
`;
    const parser = new ArkTsParser();
    const result = parser.parse(source, 'Calc.ats');
    
    expect(result.errors).toHaveLength(0);
    
    const build = result.components[0]!.build;
    expect(build.kind).toBe('element');
    if (build.kind === 'element') {
      const onClick = build.modifiers[0]!;
      const arrowFn = onClick.args[0]!;
      expect(arrowFn.kind).toBe('arrow-function');
      if (arrowFn.kind === 'arrow-function') {
        expect(arrowFn.body.kind).toBe('call');
      }
    }
  });
});
