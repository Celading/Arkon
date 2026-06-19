import { compileBundle } from '../index.js';
import { ArkTsParser } from '../parser/arkts.js';
import { HtmlBackend } from '../backend/html.js';
import { ReactBackend } from '../backend/react.js';
import { VueBackend } from '../backend/vue.js';

describe('Multi-component bundle compilation', () => {
  const parentSource = `
@ComponentV2
export struct Parent {
  @Local count: number = 0

  build() {
    Column({ space: 12 }) {
      Text(\`Count: \${this.count}\`).fontSize(24)
      Child({ startCount: this.count })
    }
    .padding(20)
  }
}
`;

  const childSource = `
@ComponentV2
export struct Child {
  @Param startCount: number = 0

  build() {
    Row({ space: 8 }) {
      Text(\`From parent: \${this.startCount}\`).fontSize(16)
      Button('Reset').onClick(() => {})
    }
  }
}
`;

  test('compileBundle parses multiple sources and finds all components', () => {
    const result = compileBundle(
      [
        { source: childSource, path: 'Child.ats' },
        { source: parentSource, path: 'Parent.ats' },
      ],
      { entry: 'bundle', component: 'Parent', target: 'html' }
    );

    expect(result.errors).toHaveLength(0);
    expect(result.components).toHaveLength(2);
    expect(result.components.map((c: { name: string }) => c.name)).toContain('Parent');
    expect(result.components.map((c: { name: string }) => c.name)).toContain('Child');
  });

  test('compileBundle inlines Child component into Parent HTML', () => {
    const result = compileBundle(
      [
        { source: childSource, path: 'Child.ats' },
        { source: parentSource, path: 'Parent.ats' },
      ],
      { entry: 'bundle', component: 'Parent', target: 'html' }
    );

    expect(result.errors).toHaveLength(0);
    // Child should be inlined, not rendered as placeholder
    expect(result.html).not.toContain('data-component="Child"');
    // Child's content should appear in the output
    expect(result.html).toContain('From parent:');
    expect(result.html).toContain('Reset');
  });

  test('compileBundle without componentRegistry renders placeholder', () => {
    const parser = new ArkTsParser();
    const { components } = parser.parse(parentSource, 'Parent.ats');

    const backend = new HtmlBackend();
    const html = backend.generate(components[0]!);

    // Without registry, Child should be a placeholder
    expect(html).toContain('data-component="Child"');
  });

  test('compileBundle with componentRegistry inlines Child', () => {
    const parser = new ArkTsParser();
    const parentResult = parser.parse(parentSource, 'Parent.ats');
    const childResult = parser.parse(childSource, 'Child.ats');

    const registry = new Map();
    for (const comp of [...parentResult.components, ...childResult.components]) {
      registry.set(comp.name, comp);
    }

    const backend = new HtmlBackend({ componentRegistry: registry });
    const html = backend.generate(parentResult.components[0]!);

    expect(html).not.toContain('data-component="Child"');
    expect(html).toContain('From parent:');
  });

  test('builder parameter substitution works in bundle mode', () => {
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

    const result = compileBundle(
      [{ source, path: 'Card.ats' }],
      { entry: 'bundle', component: 'Card', target: 'html' }
    );

    expect(result.errors).toHaveLength(0);
    // Builder param 'label' should resolve to 'World', not stay as 'label'
    expect(result.html).toContain('World');
    // Builder param 'size' should resolve to 24px, not stay as 'size'
    expect(result.html).toContain('24px');
  });
});

describe('Multi-component React backend', () => {
  const parentSource = `
@ComponentV2
export struct Parent {
  @Local count: number = 0

  build() {
    Column({ space: 12 }) {
      Text(\`Count: \${this.count}\`).fontSize(24)
      Child({ startCount: this.count })
    }
    .padding(20)
  }
}
`;

  const childSource = `
@ComponentV2
export struct Child {
  @Param startCount: number = 0

  build() {
    Row({ space: 8 }) {
      Text(\`From parent: \${this.startCount}\`).fontSize(16)
      Button('Reset').onClick(() => {})
    }
  }
}
`;

  test('compileBundle with target=react inlines Child component', () => {
    const result = compileBundle(
      [
        { source: childSource, path: 'Child.ats' },
        { source: parentSource, path: 'Parent.ats' },
      ],
      { entry: 'bundle', component: 'Parent', target: 'react' }
    );

    expect(result.errors).toHaveLength(0);
    // Child content should be inlined
    expect(result.html).toContain('From parent:');
    expect(result.html).toContain('Reset');
    // Should not have Child as a separate JSX tag
    expect(result.html).not.toContain('<Child');
  });

  test('ReactBackend without registry renders component as JSX tag', () => {
    const parser = new ArkTsParser();
    const { components } = parser.parse(parentSource, 'Parent.ats');

    const backend = new ReactBackend();
    const code = backend.generate(components[0]!);

    // Without registry, Child should be a JSX component tag
    expect(code).toContain('<Child');
  });

  test('ReactBackend with registry inlines Child', () => {
    const parser = new ArkTsParser();
    const parentResult = parser.parse(parentSource, 'Parent.ats');
    const childResult = parser.parse(childSource, 'Child.ats');

    const registry = new Map();
    for (const comp of [...parentResult.components, ...childResult.components]) {
      registry.set(comp.name, comp);
    }

    const backend = new ReactBackend({ componentRegistry: registry });
    const code = backend.generate(parentResult.components[0]!);

    expect(code).not.toContain('<Child');
    expect(code).toContain('From parent:');
  });

  test('React builder parameter substitution works', () => {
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

    const result = compileBundle(
      [{ source, path: 'Card.ats' }],
      { entry: 'bundle', component: 'Card', target: 'react' }
    );

    expect(result.errors).toHaveLength(0);
    // Builder param 'label' should resolve to 'World'
    expect(result.html).toContain('World');
    // Builder param 'size' should resolve to 24
    expect(result.html).toContain('24');
  });
});

describe('Multi-component Vue backend', () => {
  const parentSource = `
@ComponentV2
export struct Parent {
  @Local count: number = 0

  build() {
    Column({ space: 12 }) {
      Text(\`Count: \${this.count}\`).fontSize(24)
      Child({ startCount: this.count })
    }
    .padding(20)
  }
}
`;

  const childSource = `
@ComponentV2
export struct Child {
  @Param startCount: number = 0

  build() {
    Row({ space: 8 }) {
      Text(\`From parent: \${this.startCount}\`).fontSize(16)
      Button('Reset').onClick(() => {})
    }
  }
}
`;

  test('compileBundle with target=vue inlines Child component', () => {
    const result = compileBundle(
      [
        { source: childSource, path: 'Child.ats' },
        { source: parentSource, path: 'Parent.ats' },
      ],
      { entry: 'bundle', component: 'Parent', target: 'vue' }
    );

    expect(result.errors).toHaveLength(0);
    // Child content should be inlined
    expect(result.html).toContain('From parent:');
    expect(result.html).toContain('Reset');
    // Should not have Child as a separate tag
    expect(result.html).not.toContain('<Child');
  });

  test('VueBackend without registry renders component as tag', () => {
    const parser = new ArkTsParser();
    const { components } = parser.parse(parentSource, 'Parent.ats');

    const backend = new VueBackend();
    const code = backend.generate(components[0]!);

    // Without registry, Child should be a component tag
    expect(code).toContain('<Child');
  });

  test('VueBackend with registry inlines Child', () => {
    const parser = new ArkTsParser();
    const parentResult = parser.parse(parentSource, 'Parent.ats');
    const childResult = parser.parse(childSource, 'Child.ats');

    const registry = new Map();
    for (const comp of [...parentResult.components, ...childResult.components]) {
      registry.set(comp.name, comp);
    }

    const backend = new VueBackend({ componentRegistry: registry });
    const code = backend.generate(parentResult.components[0]!);

    expect(code).not.toContain('<Child');
    expect(code).toContain('From parent:');
  });

  test('Vue builder parameter substitution works', () => {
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

    const result = compileBundle(
      [{ source, path: 'Card.ats' }],
      { entry: 'bundle', component: 'Card', target: 'vue' }
    );

    expect(result.errors).toHaveLength(0);
    // Builder param 'label' should resolve to 'World'
    expect(result.html).toContain('World');
    // Builder param 'size' should resolve to 24
    expect(result.html).toContain('24');
  });
});
