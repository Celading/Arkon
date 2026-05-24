import { compile } from '../index.js';

describe('compile', () => {
  it('compiles a simple component to HTML', () => {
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

    const result = compile(source, { entry: 'HelloWorld.ats' });

    expect(result.errors).toHaveLength(0);
    expect(result.component.name).toBe('HelloWorld');
    expect(result.html).toContain('<!doctype html>');
    expect(result.html).toContain('HelloWorld');
  });

  it('compiles component with modifiers', () => {
    const source = `
@ComponentV2
export struct Styled {
  build() {
    Column() {
      Text('Title')
        .fontColor('#000')
        .fontSize(24)
        .fontWeight(700)
    }
    .backgroundColor('#FFF')
    .borderRadius(12)
    .padding(20)
  }
}
`;

    const result = compile(source, { entry: 'Styled.ats' });

    expect(result.errors).toHaveLength(0);
    expect(result.html).toContain('color:#000');
    expect(result.html).toContain('font-size:24px');
    expect(result.html).toContain('font-weight:700');
    expect(result.html).toContain('background-color:#FFF');
    expect(result.html).toContain('border-radius:12px');
    expect(result.html).toContain('padding:20px');
  });

  it('compiles component with multiple children', () => {
    const source = `
@ComponentV2
export struct Layout {
  build() {
    Column({ space: 12 }) {
      Text('Header')
      Row({ space: 8 }) {
        Text('Left')
        Text('Right')
      }
      Text('Footer')
    }
  }
}
`;

    const result = compile(source, { entry: 'Layout.ats' });

    expect(result.errors).toHaveLength(0);
    expect(result.html).toContain('Header');
    expect(result.html).toContain('Left');
    expect(result.html).toContain('Right');
    expect(result.html).toContain('Footer');
    expect(result.html).toContain('ark-row');
  });

  it('returns error for no components', () => {
    const source = `
// No component here
const x = 1;
`;

    const result = compile(source, { entry: 'empty.ats' });

    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]!.message).toContain('No components found');
  });

  it('compiles specific component by name', () => {
    const source = `
@ComponentV2
export struct First {
  build() { Text('First') }
}

@ComponentV2
export struct Second {
  build() { Text('Second') }
}
`;

    const result = compile(source, { entry: 'multi.ats', component: 'Second' });

    expect(result.errors).toHaveLength(0);
    expect(result.component.name).toBe('Second');
    expect(result.html).toContain('Second');
    expect(result.html).not.toContain('First');
  });
});
