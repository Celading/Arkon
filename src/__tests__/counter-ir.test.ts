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

  it('parses onClick with arrow function', () => {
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
    if (build.kind === 'element') {
      expect(build.name).toBe('Button');
      expect(build.modifiers.length).toBeGreaterThan(0);
      
      const onClick = build.modifiers[0];
      console.log('onClick modifier:', JSON.stringify(onClick, null, 2));
    }
  });
});
