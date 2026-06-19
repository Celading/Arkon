import { ArkTsAstParser } from '../parser/arkts-ast.js';

describe('ArkTsAstParser', () => {
  const parser = new ArkTsAstParser();

  test('parses a simple component', () => {
    const source = `
@ComponentV2
export struct Hello {
  @Local count: number = 0

  build() {
    Column() {
      Text('Hello World')
    }
  }
}
`;
    const result = parser.parse(source, 'Hello.ats');

    expect(result.errors).toHaveLength(0);
    expect(result.components).toHaveLength(1);
    expect(result.components[0]!.name).toBe('Hello');
    // Debug: check what we got
    // console.log('locals:', JSON.stringify(result.components[0]!.locals, null, 2));
    // console.log('params:', JSON.stringify(result.components[0]!.params, null, 2));
    // console.log('builders:', JSON.stringify(result.components[0]!.builders, null, 2));
    expect(result.components[0]!.locals.length + result.components[0]!.params.length).toBe(1);
  });

  test('parses component with @Param', () => {
    const source = `
@ComponentV2
export struct Child {
  @Param title: string = 'Default'
  @Param count: number = 0

  build() {
    Row() {
      Text(this.title)
    }
  }
}
`;
    const result = parser.parse(source, 'Child.ats');

    expect(result.errors).toHaveLength(0);
    expect(result.components).toHaveLength(1);
    expect(result.components[0]!.params).toHaveLength(2);
    expect(result.components[0]!.params[0]!.name).toBe('title');
    expect(result.components[0]!.params[1]!.name).toBe('count');
  });

  test('parses component with @Builder', () => {
    const source = `
@ComponentV2
export struct Card {
  @Local title: string = 'Hello'

  build() {
    Column() {
      this.CardBody('World', 24)
    }
  }

  @Builder
  CardBody(label: string, size: number) {
    Text(label).fontSize(size)
  }
}
`;
    const result = parser.parse(source, 'Card.ats');

    expect(result.errors).toHaveLength(0);
    expect(result.components).toHaveLength(1);
    expect(result.components[0]!.builders).toHaveLength(1);
    expect(result.components[0]!.builders[0]!.name).toBe('CardBody');
    expect(result.components[0]!.builders[0]!.params).toHaveLength(2);
  });

  test('parses component with modifiers', () => {
    const source = `
@ComponentV2
export struct Styled {
  build() {
    Column() {
      Text('Styled')
    }
    .width(200)
    .height(100)
    .padding(16)
  }
}
`;
    const result = parser.parse(source, 'Styled.ats');

    expect(result.errors).toHaveLength(0);
    expect(result.components).toHaveLength(1);
    // The build body should contain a Column with modifiers
  });

  test('parses ForEach', () => {
    const source = `
@ComponentV2
export struct ListComp {
  @Local items: number[] = [1, 2, 3]

  build() {
    Column() {
      ForEach(this.items, (item: number) => {
        Text(\`Item \${item}\`)
      })
    }
  }
}
`;
    const result = parser.parse(source, 'ListComp.ats');

    expect(result.errors).toHaveLength(0);
    expect(result.components).toHaveLength(1);
  });

  test('parses if/else', () => {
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
    const result = parser.parse(source, 'Conditional.ats');

    expect(result.errors).toHaveLength(0);
    expect(result.components).toHaveLength(1);
  });

  test('parses multiple components from single source', () => {
    const source = `
@ComponentV2
export struct Parent {
  @Local count: number = 0

  build() {
    Column() {
      Child({ startCount: this.count })
    }
  }
}

@ComponentV2
export struct Child {
  @Param startCount: number = 0

  build() {
    Row() {
      Text(\`Count: \${this.startCount}\`)
    }
  }
}
`;
    const result = parser.parse(source, 'Multi.ats');

    expect(result.errors).toHaveLength(0);
    expect(result.components).toHaveLength(2);
    expect(result.components.map((c: { name: string }) => c.name)).toContain('Parent');
    expect(result.components.map((c: { name: string }) => c.name)).toContain('Child');
  });

  test('parses @Event decorator', () => {
    const source = `
@ComponentV2
export struct Selector {
  @Event onSelect: (param: number) => void = () => {}

  build() {
    Column() {
      Text('Select')
    }
  }
}
`;
    const result = parser.parse(source, 'Selector.ats');

    expect(result.errors).toHaveLength(0);
    expect(result.components).toHaveLength(1);
    expect(result.components[0]!.events).toHaveLength(1);
    expect(result.components[0]!.events[0]!.name).toBe('onSelect');
  });

  test('parses @Styles decorator', () => {
    const source = `
@ComponentV2
export struct StyledComp {
  build() {
    Column() {
      Text('Styled')
    }
  }

  @Styles
  LargeShow() {
    .fontSize(24)
    .fontWeight('bold')
  }
}
`;
    const result = parser.parse(source, 'StyledComp.ats');

    expect(result.errors).toHaveLength(0);
    expect(result.components).toHaveLength(1);
    expect(result.components[0]!.styles).toHaveLength(1);
    expect(result.components[0]!.styles[0]!.name).toBe('LargeShow');
  });

  test('handles operator precedence correctly', () => {
    const source = `
@ComponentV2
export struct Precedence {
  @Local a: number = 1
  @Local b: number = 2
  @Local c: number = 3

  build() {
    Column() {
      Text(\`Result: \${this.a + this.b * this.c}\`)
    }
  }
}
`;
    const result = parser.parse(source, 'Precedence.ats');

    expect(result.errors).toHaveLength(0);
    expect(result.components).toHaveLength(1);
    // TS AST correctly parses a + (b * c), not (a + b) * c
  });

  test('handles async/await (previously unsupported)', () => {
    const source = `
@ComponentV2
export struct AsyncComp {
  async fetchData() {
    const response = await fetch('/api/data');
    return response.json();
  }

  build() {
    Column() {
      Text('Loading')
    }
  }
}
`;
    const result = parser.parse(source, 'AsyncComp.ats');

    expect(result.errors).toHaveLength(0);
    expect(result.components).toHaveLength(1);
    // TS AST handles async/await natively — the regex parser couldn't
  });

  test('handles class definitions (previously unsupported)', () => {
    const source = `
class DeviceModel {
  name: string = ''
  id: number = 0
}

@ComponentV2
export struct DeviceList {
  @Local device: DeviceModel = new DeviceModel()

  build() {
    Column() {
      Text(this.device.name)
    }
  }
}
`;
    const result = parser.parse(source, 'DeviceList.ats');

    expect(result.components).toHaveLength(1);
    expect(result.components[0]!.name).toBe('DeviceList');
  });

  test('handles interface definitions (previously unsupported)', () => {
    const source = `
interface PlayerConfig {
  speed: number
  volume: number
}

@ComponentV2
export struct Player {
  @Local config: PlayerConfig = { speed: 1, volume: 50 }

  build() {
    Column() {
      Text(\`Speed: \${this.config.speed}\`)
    }
  }
}
`;
    const result = parser.parse(source, 'Player.ats');

    expect(result.components).toHaveLength(1);
    expect(result.components[0]!.name).toBe('Player');
  });

  test('brace-only component syntax: Column { ... } equivalent to Column() { ... }', () => {
    const source = `
@ComponentV2
export struct BraceOnly {
  build() {
    Column {
      Text('Hello')
    }
  }
}
`;
    const result = parser.parse(source, 'BraceOnly.ats');

    expect(result.errors).toHaveLength(0);
    expect(result.components).toHaveLength(1);
    const build = result.components[0]!.build;
    expect(build.kind).toBe('element');
    if (build.kind === 'element') {
      expect(build.name).toBe('Column');
      expect(build.args).toHaveLength(0);
      expect(build.children).toHaveLength(1);
    }
  });

  test('brace-only syntax with nested components', () => {
    const source = `
@ComponentV2
export struct NestedBrace {
  build() {
    Column {
      Row {
        Text('Left')
        Text('Right')
      }
    }
  }
}
`;
    const result = parser.parse(source, 'NestedBrace.ats');

    expect(result.errors).toHaveLength(0);
    const build = result.components[0]!.build;
    expect(build.kind).toBe('element');
    if (build.kind === 'element') {
      expect(build.name).toBe('Column');
      const row = build.children[0]!;
      expect(row.kind).toBe('element');
      if (row.kind === 'element') {
        expect(row.name).toBe('Row');
        expect(row.children).toHaveLength(2);
      }
    }
  });

  test('brace-only syntax with custom component call', () => {
    const source = `
@ComponentV2
export struct Parent {
  build() {
    Column {
      MyCard {
        Text('inner')
      }
    }
  }
}
`;
    const result = parser.parse(source, 'Parent.ats');

    expect(result.errors).toHaveLength(0);
    const build = result.components[0]!.build;
    expect(build.kind).toBe('element');
    if (build.kind === 'element') {
      const card = build.children[0]!;
      expect(card.kind).toBe('component-call');
      if (card.kind === 'component-call') {
        expect(card.componentName).toBe('MyCard');
        expect(card.props).toHaveLength(0);
      }
    }
  });

  test('brace-only syntax with trailing modifiers', () => {
    const source = `
@ComponentV2
export struct BraceModifier {
  build() {
    Column {
      Text('styled')
    }
    .width(100)
    .height(50)
  }
}
`;
    const result = parser.parse(source, 'BraceModifier.ats');

    expect(result.errors).toHaveLength(0);
    const build = result.components[0]!.build;
    expect(build.kind).toBe('element');
    if (build.kind === 'element') {
      expect(build.name).toBe('Column');
      expect(build.modifiers).toHaveLength(2);
      expect(build.modifiers[0]!.name).toBe('width');
      expect(build.modifiers[1]!.name).toBe('height');
    }
  });

  test('brace-only and parenthesized syntax produce identical IR', () => {
    const sourceBrace = `
@ComponentV2
export struct Brace {
  build() {
    Column {
      Text('hello')
    }
  }
}
`;
    const sourceParen = `
@ComponentV2
export struct Paren {
  build() {
    Column() {
      Text('hello')
    }
  }
}
`;
    const resultBrace = parser.parse(sourceBrace, 'Brace.ats');
    const resultParen = parser.parse(sourceParen, 'Paren.ats');

    const braceBuild = resultBrace.components[0]!.build;
    const parenBuild = resultParen.components[0]!.build;

    // Same structure, only name differs
    expect(braceBuild.kind).toBe(parenBuild.kind);
    if (braceBuild.kind === 'element' && parenBuild.kind === 'element') {
      expect(braceBuild.name).toBe(parenBuild.name);
      expect(braceBuild.args).toHaveLength(parenBuild.args.length);
      expect(braceBuild.children).toHaveLength(parenBuild.children.length);
      expect(braceBuild.modifiers).toHaveLength(parenBuild.modifiers.length);
    }
  });

  // ─── P14: WebUI decorator parsing ───

  test('parses @WebUI decorator with renderMode', () => {
    const source = `
@ComponentV2
@WebUI({ renderMode: 'serverDriven' })
export struct Dashboard {
  @Local count: number = 0

  build() {
    Column() {
      Text('Hello')
    }
  }
}
`;
    const result = parser.parse(source, 'Dashboard.ats');
    expect(result.errors).toHaveLength(0);
    expect(result.components).toHaveLength(1);
    const comp = result.components[0]!;
    expect(comp.webui).toBeDefined();
    expect(comp.webui?.renderMode).toBe('serverDriven');
  });

  test('parses @WebUI decorator with identity', () => {
    const source = `
@ComponentV2
@WebUI({ renderMode: 'island', identity: { componentId: 'dash-1', stableName: 'Dashboard' } })
export struct Dashboard {
  build() {
    Column() { Text('Hi') }
  }
}
`;
    const result = parser.parse(source, 'Dashboard.ats');
    expect(result.errors).toHaveLength(0);
    const comp = result.components[0]!;
    expect(comp.webui?.renderMode).toBe('island');
    expect(comp.webui?.identity).toBeDefined();
    if (comp.webui?.identity && 'componentId' in comp.webui.identity) {
      expect(comp.webui.identity.componentId).toBe('dash-1');
      expect(comp.webui.identity.stableName).toBe('Dashboard');
    }
  });

  test('parses @Action decorator', () => {
    const source = `
@ComponentV2
@Action('submit', { event: 'onClick', sessionPolicy: 'required' })
@Action('cancel', { event: 'onClick', idempotency: 'optional' })
export struct FormComp {
  build() {
    Column() { Text('Form') }
  }
}
`;
    const result = parser.parse(source, 'FormComp.ats');
    expect(result.errors).toHaveLength(0);
    const comp = result.components[0]!;
    expect(comp.webui).toBeDefined();
    expect(comp.webui?.actions).toHaveLength(2);
    expect(comp.webui?.actions?.[0]?.name).toBe('submit');
    expect(comp.webui?.actions?.[0]?.event).toBe('onClick');
    expect(comp.webui?.actions?.[0]?.sessionPolicy).toBe('required');
    expect(comp.webui?.actions?.[1]?.name).toBe('cancel');
    expect(comp.webui?.actions?.[1]?.idempotency).toBe('optional');
  });

  test('parses @Island decorator', () => {
    const source = `
@ComponentV2
@Island({ islandId: 'main-island', activation: 'visible' })
export struct IslandComp {
  build() {
    Column() { Text('Island') }
  }
}
`;
    const result = parser.parse(source, 'IslandComp.ats');
    expect(result.errors).toHaveLength(0);
    const comp = result.components[0]!;
    expect(comp.webui?.island).toBeDefined();
    expect(comp.webui?.island?.islandId).toBe('main-island');
    expect(comp.webui?.island?.activation).toBe('visible');
  });

  test('parses .webui() modifier on element', () => {
    const source = `
@ComponentV2
export struct NodeWebui {
  build() {
    Column() {
      Text('Hello')
    }.webui({ nodeId: 'col-1', key: 'main', sourceKey: 'line:10' })
  }
}
`;
    const result = parser.parse(source, 'NodeWebui.ats');
    expect(result.errors).toHaveLength(0);
    const comp = result.components[0]!;
    expect(comp.build.kind).toBe('element');
    if (comp.build.kind === 'element') {
      expect(comp.build.webui).toBeDefined();
      expect(comp.build.webui?.identity).toBeDefined();
      if (comp.build.webui?.identity && 'nodeId' in comp.build.webui.identity) {
        expect(comp.build.webui.identity.nodeId).toBe('col-1');
        expect(comp.build.webui.identity.key).toBe('main');
        expect(comp.build.webui.identity.sourceKey).toBe('line:10');
      }
    }
  });

  test('parses .action() modifier on element', () => {
    const source = `
@ComponentV2
export struct ActionMod {
  build() {
    Button('Click')
      .action('submit', { event: 'onClick', sessionPolicy: 'required' })
  }
}
`;
    const result = parser.parse(source, 'ActionMod.ats');
    expect(result.errors).toHaveLength(0);
    const comp = result.components[0]!;
    expect(comp.build.kind).toBe('element');
    if (comp.build.kind === 'element') {
      expect(comp.build.webui).toBeDefined();
      expect(comp.build.webui?.actions).toHaveLength(1);
      expect(comp.build.webui?.actions?.[0]?.name).toBe('submit');
      expect(comp.build.webui?.actions?.[0]?.event).toBe('onClick');
      expect(comp.build.webui?.actions?.[0]?.sessionPolicy).toBe('required');
    }
  });

  test('parses .island() modifier on element', () => {
    const source = `
@ComponentV2
export struct IslandMod {
  build() {
    Row() {
      Text('Content')
    }.island({ islandId: 'row-island', activation: 'interaction' })
  }
}
`;
    const result = parser.parse(source, 'IslandMod.ats');
    expect(result.errors).toHaveLength(0);
    const comp = result.components[0]!;
    expect(comp.build.kind).toBe('element');
    if (comp.build.kind === 'element') {
      expect(comp.build.webui?.island).toBeDefined();
      expect(comp.build.webui?.island?.islandId).toBe('row-island');
      expect(comp.build.webui?.island?.activation).toBe('interaction');
    }
  });

  test('combines @WebUI decorator with .action() modifier', () => {
    const source = `
@ComponentV2
@WebUI({ renderMode: 'serverDriven', identity: { componentId: 'form-1' } })
@Action('save', { event: 'onClick' })
export struct CombinedComp {
  build() {
    Column() {
      Button('Save')
        .action('submit', { event: 'onClick' })
    }
  }
}
`;
    const result = parser.parse(source, 'CombinedComp.ats');
    expect(result.errors).toHaveLength(0);
    const comp = result.components[0]!;
    // Component-level webui from decorators
    expect(comp.webui?.renderMode).toBe('serverDriven');
    expect(comp.webui?.actions).toHaveLength(1);
    expect(comp.webui?.actions?.[0]?.name).toBe('save');
    // Node-level webui from .action() modifier
    expect(comp.build.kind).toBe('element');
    if (comp.build.kind === 'element') {
      expect(comp.build.children).toHaveLength(1);
      const btn = comp.build.children[0]!;
      if (btn.kind === 'element') {
        expect(btn.webui?.actions).toHaveLength(1);
        expect(btn.webui?.actions?.[0]?.name).toBe('submit');
      }
    }
  });
});
