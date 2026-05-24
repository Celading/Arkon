import { ReactBackend } from '../backend/react.js';
import { VueBackend } from '../backend/vue.js';
import { component, element, local, modifier, literal, thisMember, identifier, member, arrayExpr } from '../ir/factory.js';

describe('ReactBackend', () => {
  const backend = new ReactBackend();

  describe('basic React generation', () => {
    it('generates React function component', () => {
      const ir = component(
        'SimpleComponent',
        element('Column', {
          children: [
            element('Text', {
              args: [{ kind: 'arg', value: literal('Hello') }],
            }),
          ],
        })
      );

      const code = backend.generate(ir);

      expect(code).toContain("import React from 'react'");
      expect(code).toContain('export function SimpleComponent()');
      expect(code).toContain('<div');
      expect(code).toContain('Hello');
    });

    it('generates correct tag mappings', () => {
      const ir = component(
        'TagTest',
        element('Column', {
          children: [
            element('Text', { args: [{ kind: 'arg', value: literal('Text') }] }),
            element('Button', { args: [{ kind: 'arg', value: literal('Button') }] }),
            element('Image', { args: [{ kind: 'arg', value: literal('img.png') }] }),
          ],
        })
      );

      const code = backend.generate(ir);

      expect(code).toContain('<span');
      expect(code).toContain('<button');
      expect(code).toContain('<img');
    });
  });

  describe('style modifiers', () => {
    it('generates style object from modifiers', () => {
      const ir = component(
        'StyledComponent',
        element('Column', {
          modifiers: [
            modifier('width', [literal('100%')]),
            modifier('height', [literal(200)]),
            modifier('backgroundColor', [literal('#FF0000')]),
          ],
        })
      );

      const code = backend.generate(ir);

      expect(code).toContain('style={{');
      expect(code).toContain("width: '100%'");
      expect(code).toContain("height: '200px'");
      expect(code).toContain("backgroundColor: '#FF0000'");
    });

    it('converts flex properties', () => {
      const ir = component(
        'FlexComponent',
        element('Column', {
          modifiers: [
            modifier('justifyContent', [literal(2)]),
            modifier('alignItems', [literal(2)]),
          ],
        })
      );

      const code = backend.generate(ir);

      expect(code).toContain("justifyContent: 'center'");
      expect(code).toContain("alignItems: 'center'");
    });
  });

  describe('ForEach', () => {
    it('generates .map() for ForEach', () => {
      const ir = component(
        'ListComponent',
        element('Column', {
          children: [
            {
              kind: 'for-each',
              list: thisMember('items'),
              itemName: 'item',
              body: element('Text', {
                args: [{ kind: 'arg', value: member(identifier('item'), 'name') }],
              }),
            },
          ],
        }),
        { locals: [local('items', { defaultValue: arrayExpr([]) })] }
      );

      const code = backend.generate(ir);

      expect(code).toContain('.map((item, index) =>');
      expect(code).toContain('item.name');
    });
  });

  describe('if/else', () => {
    it('generates ternary for if/else', () => {
      const ir = component(
        'ConditionalComponent',
        element('Column', {
          children: [
            {
              kind: 'if',
              branches: [
                {
                  condition: thisMember('showA'),
                  body: element('Text', { args: [{ kind: 'arg', value: literal('A') }] }),
                },
              ],
              elseBranch: element('Text', { args: [{ kind: 'arg', value: literal('B') }] }),
            },
          ],
        }),
        { locals: [local('showA', { defaultValue: literal(true) })] }
      );

      const code = backend.generate(ir);

      expect(code).toContain('? (');
      expect(code).toContain(': (');
    });
  });
});

describe('VueBackend', () => {
  const backend = new VueBackend();

  describe('basic Vue generation', () => {
    it('generates Vue SFC with template and script', () => {
      const ir = component(
        'SimpleComponent',
        element('Column', {
          children: [
            element('Text', {
              args: [{ kind: 'arg', value: literal('Hello') }],
            }),
          ],
        })
      );

      const code = backend.generate(ir);

      expect(code).toContain('<template>');
      expect(code).toContain('</template>');
      expect(code).toContain('<script setup lang="ts">');
      expect(code).toContain('</script>');
    });

    it('generates correct tag mappings', () => {
      const ir = component(
        'TagTest',
        element('Column', {
          children: [
            element('Text', { args: [{ kind: 'arg', value: literal('Text') }] }),
            element('Button', { args: [{ kind: 'arg', value: literal('Button') }] }),
          ],
        })
      );

      const code = backend.generate(ir);

      expect(code).toContain('<span');
      expect(code).toContain('<button');
    });
  });

  describe('style modifiers', () => {
    it('generates inline styles from modifiers', () => {
      const ir = component(
        'StyledComponent',
        element('Column', {
          modifiers: [
            modifier('width', [literal('100%')]),
            modifier('height', [literal(200)]),
            modifier('backgroundColor', [literal('#FF0000')]),
          ],
        })
      );

      const code = backend.generate(ir);

      expect(code).toContain('style="');
      expect(code).toContain('width: 100%');
      expect(code).toContain('height: 200px');
      expect(code).toContain('background-color: #FF0000');
    });
  });

  describe('ForEach', () => {
    it('generates v-for directive for ForEach', () => {
      const ir = component(
        'ListComponent',
        element('Column', {
          children: [
            {
              kind: 'for-each',
              list: thisMember('items'),
              itemName: 'item',
              body: element('Text', {
                args: [{ kind: 'arg', value: member(identifier('item'), 'name') }],
              }),
            },
          ],
        }),
        { locals: [local('items', { defaultValue: arrayExpr([]) })] }
      );

      const code = backend.generate(ir);

      expect(code).toContain('v-for="(item, index) in');
      expect(code).toContain(':key="index"');
    });
  });

  describe('if/else', () => {
    it('generates v-if/v-else directives', () => {
      const ir = component(
        'ConditionalComponent',
        element('Column', {
          children: [
            {
              kind: 'if',
              branches: [
                {
                  condition: thisMember('showA'),
                  body: element('Text', { args: [{ kind: 'arg', value: literal('A') }] }),
                },
                {
                  condition: thisMember('showB'),
                  body: element('Text', { args: [{ kind: 'arg', value: literal('B') }] }),
                },
              ],
              elseBranch: element('Text', { args: [{ kind: 'arg', value: literal('C') }] }),
            },
          ],
        }),
        { locals: [local('showA', { defaultValue: literal(true) }), local('showB', { defaultValue: literal(false) })] }
      );

      const code = backend.generate(ir);

      expect(code).toContain('v-if="');
      expect(code).toContain('v-else-if="');
      expect(code).toContain('<template v-else>');
    });
  });

  describe('script setup', () => {
    it('generates ref for locals', () => {
      const ir = component(
        'RefComponent',
        element('Column'),
        { locals: [local('count', { defaultValue: literal(0) })] }
      );

      const code = backend.generate(ir);

      expect(code).toContain("import { ref } from 'vue'");
      expect(code).toContain('const count = ref(0)');
    });
  });
});
