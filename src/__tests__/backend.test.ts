import { HtmlBackend } from '../backend/html.js';
import { component, element, local, modifier, literal, thisMember } from '../ir/factory.js';

describe('HtmlBackend', () => {
  const backend = new HtmlBackend();

  describe('basic HTML generation', () => {
    it('generates HTML for a simple component', () => {
      const ir = component(
        'SimpleComponent',
        element('Column', {
          children: [
            element('Text', {
              args: [{ kind: 'arg', value: literal('Hello') }],
            }),
          ],
        }),
        { isExported: true, decorators: ['ComponentV2'] }
      );

      const html = backend.generate(ir);

      expect(html).toContain('<!doctype html>');
      expect(html).toContain('SimpleComponent');
      expect(html).toContain('Hello');
    });

    it('generates CSS classes for elements', () => {
      const ir = component(
        'StyledComponent',
        element('Column', {
          children: [element('Text')],
        })
      );

      const html = backend.generate(ir);

      expect(html).toContain('ark-column');
      expect(html).toContain('ark-text');
    });
  });

  describe('style modifiers', () => {
    it('converts width and height to CSS', () => {
      const ir = component(
        'SizedComponent',
        element('Column', {
          modifiers: [
            modifier('width', [literal('100%')]),
            modifier('height', [literal(200)]),
          ],
        })
      );

      const html = backend.generate(ir);

      expect(html).toContain('width:100%');
      expect(html).toContain('height:200px');
    });

    it('converts padding and margin to CSS', () => {
      const ir = component(
        'SpacedComponent',
        element('Column', {
          modifiers: [
            modifier('padding', [literal(16)]),
            modifier('margin', [literal(8)]),
          ],
        })
      );

      const html = backend.generate(ir);

      expect(html).toContain('padding:16px');
      expect(html).toContain('margin:8px');
    });

    it('converts backgroundColor to CSS', () => {
      const ir = component(
        'ColoredComponent',
        element('Column', {
          modifiers: [modifier('backgroundColor', [literal('#FF0000')])],
        })
      );

      const html = backend.generate(ir);

      expect(html).toContain('background-color:#FF0000');
    });

    it('converts borderRadius to CSS', () => {
      const ir = component(
        'RoundedComponent',
        element('Column', {
          modifiers: [modifier('borderRadius', [literal(12)])],
        })
      );

      const html = backend.generate(ir);

      expect(html).toContain('border-radius:12px');
    });
  });

  describe('text content', () => {
    it('renders text from literal', () => {
      const ir = component(
        'TextComponent',
        element('Text', {
          args: [{ kind: 'arg', value: literal('Hello, World!') }],
        })
      );

      const html = backend.generate(ir);

      expect(html).toContain('Hello, World!');
    });

    it('renders text from this.member', () => {
      const ir = component(
        'DynamicText',
        element('Text', {
          args: [{ kind: 'arg', value: thisMember('message') }],
        }),
        { locals: [local('message', { defaultValue: literal('Default') })] }
      );

      const html = backend.generate(ir);

      expect(html).toContain('Default');
    });
  });

  describe('special elements', () => {
    it('renders Image as placeholder div', () => {
      const ir = component(
        'ImageComponent',
        element('Image', {
          args: [{ kind: 'arg', value: literal('photo.png') }],
        })
      );

      const html = backend.generate(ir);

      expect(html).toContain('ark-image');
      expect(html).toContain('photo.png');
    });

    it('renders Button as button element', () => {
      const ir = component(
        'ButtonComponent',
        element('Button', {
          args: [{ kind: 'arg', value: literal('Click me') }],
        })
      );

      const html = backend.generate(ir);

      expect(html).toContain('<button');
      expect(html).toContain('Click me');
    });

    it('renders Divider as hr', () => {
      const ir = component(
        'DividerComponent',
        element('Divider')
      );

      const html = backend.generate(ir);

      expect(html).toContain('<hr');
    });

    it('renders Slider as input range', () => {
      const ir = component(
        'SliderComponent',
        element('Slider')
      );

      const html = backend.generate(ir);

      expect(html).toContain('type="range"');
    });
  });

  describe('layout elements', () => {
    it('renders Column with gap', () => {
      const ir = component(
        'ColumnLayout',
        element('Column', {
          args: [{ kind: 'arg', value: { kind: 'object', properties: [{ key: 'space', value: literal(16) }] } }],
          children: [
            element('Text', { args: [{ kind: 'arg', value: literal('A') }] }),
            element('Text', { args: [{ kind: 'arg', value: literal('B') }] }),
          ],
        })
      );

      const html = backend.generate(ir);

      expect(html).toContain('gap:16px');
    });

    it('renders Row as flex row', () => {
      const ir = component(
        'RowLayout',
        element('Row', {
          children: [
            element('Text', { args: [{ kind: 'arg', value: literal('Left') }] }),
            element('Text', { args: [{ kind: 'arg', value: literal('Right') }] }),
          ],
        })
      );

      const html = backend.generate(ir);

      expect(html).toContain('ark-row');
    });
  });

  describe('page shell', () => {
    it('includes component name in title', () => {
      const ir = component('MyComponent', element('Column'));

      const html = backend.generate(ir);

      expect(html).toContain('<title>MyComponent - Arkon Preview</title>');
    });

    it('includes base styles', () => {
      const ir = component('Styled', element('Column'));

      const html = backend.generate(ir);

      expect(html).toContain('.ark-column');
      expect(html).toContain('.ark-row');
      expect(html).toContain('.ark-text');
    });
  });
});
