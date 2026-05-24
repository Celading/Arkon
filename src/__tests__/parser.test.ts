import { ArkTsParser } from '../parser/arkts.js';

describe('ArkTsParser', () => {
  const parser = new ArkTsParser();

  describe('basic component parsing', () => {
    it('parses a simple component with @Local', () => {
      const source = `
@ComponentV2
export struct HelloWorld {
  @Local message: string = 'Hello, Arkon!'

  build() {
    Column({ space: 16 }) {
      Text(this.message)
        .fontColor('#333333')
        .fontSize(18)
    }
    .width('100%')
    .padding(16)
  }
}
`;

      const result = parser.parse(source, 'HelloWorld.ets');

      expect(result.errors).toHaveLength(0);
      expect(result.components).toHaveLength(1);

      const component = result.components[0]!;
      expect(component.name).toBe('HelloWorld');
      expect(component.locals).toHaveLength(1);
      expect(component.locals[0]!.name).toBe('message');
    });

    it('parses @Param decorator', () => {
      const source = `
@ComponentV2
export struct Greeting {
  @Param @Require name: string
  @Param count: number = 0

  build() {
    Text(this.name)
  }
}
`;

      const result = parser.parse(source, 'Greeting.ets');

      expect(result.errors).toHaveLength(0);
      expect(result.components).toHaveLength(1);

      const component = result.components[0]!;
      expect(component.params).toHaveLength(2);
      expect(component.params[0]!.name).toBe('name');
      expect(component.params[0]!.isRequired).toBe(true);
      expect(component.params[1]!.name).toBe('count');
      expect(component.params[1]!.isRequired).toBe(false);
    });
  });

  describe('element parsing', () => {
    it('parses Column with children', () => {
      const source = `
@ComponentV2
export struct Layout {
  build() {
    Column({ space: 12 }) {
      Text('Title')
      Text('Description')
    }
  }
}
`;

      const result = parser.parse(source, 'Layout.ets');

      expect(result.errors).toHaveLength(0);
      expect(result.components).toHaveLength(1);

      const component = result.components[0]!;
      expect(component.build.kind).toBe('element');
      
      if (component.build.kind === 'element') {
        expect(component.build.name).toBe('Column');
        expect(component.build.children).toHaveLength(2);
      }
    });

    it('parses modifiers', () => {
      const source = `
@ComponentV2
export struct Styled {
  build() {
    Text('Hello')
      .fontColor('#333')
      .fontSize(16)
      .padding(8)
  }
}
`;

      const result = parser.parse(source, 'Styled.ets');

      expect(result.errors).toHaveLength(0);

      const component = result.components[0]!;
      if (component.build.kind === 'element') {
        expect(component.build.modifiers).toHaveLength(3);
        expect(component.build.modifiers[0]!.name).toBe('fontColor');
        expect(component.build.modifiers[1]!.name).toBe('fontSize');
        expect(component.build.modifiers[2]!.name).toBe('padding');
      }
    });
  });

  describe('control flow parsing', () => {
    it('parses if/else', () => {
      const source = `
@ComponentV2
export struct Conditional {
  @Local show: boolean = true

  build() {
    Column() {
      if (this.show) {
        Text('Visible')
      } else {
        Text('Hidden')
      }
    }
  }
}
`;

      const result = parser.parse(source, 'Conditional.ets');

      expect(result.errors).toHaveLength(0);

      const component = result.components[0]!;
      if (component.build.kind === 'element') {
        const firstChild = component.build.children[0];
        expect(firstChild?.kind).toBe('if');
      }
    });

    it('parses ForEach', () => {
      const source = `
@ComponentV2
export struct List {
  private items: string[] = ['A', 'B', 'C']

  build() {
    Column() {
      ForEach(this.items, (item: string) => {
        Text(item)
      })
    }
  }
}
`;

      const result = parser.parse(source, 'List.ets');

      expect(result.errors).toHaveLength(0);

      const component = result.components[0]!;
      if (component.build.kind === 'element') {
        const firstChild = component.build.children[0];
        expect(firstChild?.kind).toBe('for-each');
      }
    });
  });

  describe('@Builder parsing', () => {
    it('parses @Builder method', () => {
      const source = `
@ComponentV2
export struct WithBuilder {
  @Builder
  StyledButton(label: string) {
    Button(label)
      .backgroundColor('#007AFF')
  }

  build() {
    Column() {
      this.StyledButton('Click me')
    }
  }
}
`;

      const result = parser.parse(source, 'WithBuilder.ets');

      expect(result.errors).toHaveLength(0);

      const component = result.components[0]!;
      expect(component.builders).toHaveLength(1);
      expect(component.builders[0]!.name).toBe('StyledButton');
    });
  });

  describe('expression parsing', () => {
    it('parses template literals', () => {
      const source = `
@ComponentV2
export struct Template {
  @Local name: string = 'World'

  build() {
    Text(\`Hello, \${this.name}!\`)
  }
}
`;

      const result = parser.parse(source, 'Template.ets');

      expect(result.errors).toHaveLength(0);

      const component = result.components[0]!;
      if (component.build.kind === 'element') {
        const firstArg = component.build.args[0];
        expect(firstArg?.value.kind).toBe('template-literal');
      }
    });

    it('parses member expressions', () => {
      const source = `
@ComponentV2
export struct Member {
  @Local user: object = { name: 'John' }

  build() {
    Text(this.user.name)
  }
}
`;

      const result = parser.parse(source, 'Member.ets');

      expect(result.errors).toHaveLength(0);
    });
  });
});
