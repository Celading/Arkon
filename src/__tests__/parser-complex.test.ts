import { ArkTsParser } from '../parser/arkts.js';

describe('ArkTsParser complex syntax', () => {
  const parser = new ArkTsParser();

  describe('nested objects', () => {
    it('parses nested object in modifier', () => {
      const source = `
@ComponentV2
export struct NestedObject {
  build() {
    Column() {
      Text('Test')
        .constraintSize({ minWidth: 100, maxWidth: 200 })
    }
  }
}
`;
      const result = parser.parse(source, 'NestedObject.ats');
      expect(result.errors).toHaveLength(0);
      expect(result.components).toHaveLength(1);
    });

    it('parses deeply nested object', () => {
      const source = `
@ComponentV2
export struct DeepNested {
  build() {
    Column() {
      Text('Test')
        .style({ container: { padding: { left: 10, right: 10 } } })
    }
  }
}
`;
      const result = parser.parse(source, 'DeepNested.ats');
      expect(result.errors).toHaveLength(0);
    });
  });

  describe('arrow functions', () => {
    it('parses arrow function in event handler', () => {
      const source = `
@ComponentV2
export struct ArrowFunc {
  @Local count: number = 0

  build() {
    Column() {
      Button('Click')
        .onClick(() => { this.count++ })
    }
  }
}
`;
      const result = parser.parse(source, 'ArrowFunc.ats');
      expect(result.errors).toHaveLength(0);
    });

    it('parses arrow function with parameters', () => {
      const source = `
@ComponentV2
export struct ArrowWithParams {
  build() {
    Column() {
      TextInput()
        .onChange((value: string) => { console.log(value) })
    }
  }
}
`;
      const result = parser.parse(source, 'ArrowWithParams.ats');
      expect(result.errors).toHaveLength(0);
    });
  });

  describe('complex expressions', () => {
    it('parses ternary expression', () => {
      const source = `
@ComponentV2
export struct Ternary {
  @Local isActive: boolean = true

  build() {
    Text(this.isActive ? 'Active' : 'Inactive')
  }
}
`;
      const result = parser.parse(source, 'Ternary.ats');
      expect(result.errors).toHaveLength(0);
    });

    it('parses binary expression', () => {
      const source = `
@ComponentV2
export struct Binary {
  @Local a: number = 10
  @Local b: number = 20

  build() {
    Text(this.a + this.b)
  }
}
`;
      const result = parser.parse(source, 'Binary.ats');
      expect(result.errors).toHaveLength(0);
    });

    it('parses comparison expression', () => {
      const source = `
@ComponentV2
export struct Comparison {
  @Local count: number = 5

  build() {
    Text(this.count > 0 ? 'Positive' : 'Non-positive')
  }
}
`;
      const result = parser.parse(source, 'Comparison.ats');
      expect(result.errors).toHaveLength(0);
    });
  });

  describe('multiple modifiers', () => {
    it('parses many chained modifiers', () => {
      const source = `
@ComponentV2
export struct ChainedModifiers {
  build() {
    Text('Styled')
      .fontColor('#333')
      .fontSize(16)
      .fontWeight(500)
      .lineHeight(24)
      .textAlign(1)
      .padding({ left: 8, right: 8, top: 4, bottom: 4 })
      .margin(8)
      .backgroundColor('#FFF')
      .borderRadius(4)
  }
}
`;
      const result = parser.parse(source, 'ChainedModifiers.ats');
      expect(result.errors).toHaveLength(0);
      
      const component = result.components[0]!;
      if (component.build.kind === 'element') {
        expect(component.build.modifiers.length).toBeGreaterThan(5);
      }
    });
  });

  describe('complex ForEach', () => {
    it('parses ForEach with index', () => {
      const source = `
@ComponentV2
export struct ForEachWithIndex {
  private items: string[] = ['A', 'B', 'C']

  build() {
    Column() {
      ForEach(this.items, (item: string, index: number) => {
        Text(\`\${index}: \${item}\`)
      })
    }
  }
}
`;
      const result = parser.parse(source, 'ForEachWithIndex.ats');
      expect(result.errors).toHaveLength(0);
    });

    it('parses nested ForEach', () => {
      const source = `
@ComponentV2
export struct NestedForEach {
  private rows: string[][] = [['A', 'B'], ['C', 'D']]

  build() {
    Column() {
      ForEach(this.rows, (row: string[]) => {
        Row() {
          ForEach(row, (item: string) => {
            Text(item)
          })
        }
      })
    }
  }
}
`;
      const result = parser.parse(source, 'NestedForEach.ats');
      expect(result.errors).toHaveLength(0);
    });
  });

  describe('complex if/else', () => {
    it('parses else if chain', () => {
      const source = `
@ComponentV2
export struct ElseIfChain {
  @Local status: string = 'loading'

  build() {
    Column() {
      if (this.status === 'loading') {
        Text('Loading...')
      } else if (this.status === 'error') {
        Text('Error!')
      } else if (this.status === 'success') {
        Text('Success!')
      } else {
        Text('Unknown')
      }
    }
  }
}
`;
      const result = parser.parse(source, 'ElseIfChain.ats');
      expect(result.errors).toHaveLength(0);
      
      const component = result.components[0]!;
      if (component.build.kind === 'element') {
        const ifNode = component.build.children[0];
        if (ifNode?.kind === 'if') {
          expect(ifNode.branches.length).toBeGreaterThanOrEqual(2);
        }
      }
    });
  });

  describe('type annotations', () => {
    it('parses optional type', () => {
      const source = `
@ComponentV2
export struct OptionalType {
  @Param name?: string
  @Param count?: number = 0

  build() {
    Text(this.name ?? 'Default')
  }
}
`;
      const result = parser.parse(source, 'OptionalType.ats');
      expect(result.errors).toHaveLength(0);
    });

    it('parses union type', () => {
      const source = `
@ComponentV2
export struct UnionType {
  @Param value: string | number = 'test'

  build() {
    Text(String(this.value))
  }
}
`;
      const result = parser.parse(source, 'UnionType.ats');
      expect(result.errors).toHaveLength(0);
    });
  });

  describe('comments', () => {
    it('handles single line comments', () => {
      const source = `
@ComponentV2
export struct WithComments {
  // This is a comment
  @Local count: number = 0

  build() {
    Column() {
      // Another comment
      Text('Hello')
    }
  }
}
`;
      const result = parser.parse(source, 'WithComments.ats');
      expect(result.errors).toHaveLength(0);
    });

    it('handles multi-line comments', () => {
      const source = `
@ComponentV2
export struct WithMultiComment {
  /*
   * Multi-line comment
   */
  @Local value: string = 'test'

  build() {
    Text(this.value)
  }
}
`;
      const result = parser.parse(source, 'WithMultiComment.ats');
      expect(result.errors).toHaveLength(0);
    });
  });

  describe('string escapes', () => {
    it('handles escaped quotes in strings', () => {
      const source = `
@ComponentV2
export struct EscapedQuotes {
  build() {
    Text('It\\'s a test')
  }
}
`;
      const result = parser.parse(source, 'EscapedQuotes.ats');
      expect(result.errors).toHaveLength(0);
    });

    it('handles escaped characters in template literals', () => {
      const source = `
@ComponentV2
export struct EscapedTemplate {
  @Local name: string = 'Test'

  build() {
    Text(\`Hello \\n \${this.name}\`)
  }
}
`;
      const result = parser.parse(source, 'EscapedTemplate.ats');
      expect(result.errors).toHaveLength(0);
    });
  });
});
