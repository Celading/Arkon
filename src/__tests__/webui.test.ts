import { describe, it, expect } from '@jest/globals';
import {
  component,
  element,
  fragment,
  webuiMetadata,
  componentIdentity,
  nodeIdentity,
  actionDescriptor,
  islandDescriptor,
  webuiProjection,
  projectionPayload,
} from '../ir/factory.js';
import { HtmlBackend } from '../backend/html.js';
import { ReactBackend } from '../backend/react.js';
import { VueBackend } from '../backend/vue.js';

describe('WebUI IR types and factories', () => {
  it('creates componentIdentity with all fields', () => {
    const id = componentIdentity({
      componentId: 'cmp-001',
      stableName: 'MyComponent',
      sourceKey: 'src/MyComponent.ats',
    });
    expect(id.componentId).toBe('cmp-001');
    expect(id.stableName).toBe('MyComponent');
    expect(id.sourceKey).toBe('src/MyComponent.ats');
  });

  it('creates nodeIdentity', () => {
    const id = nodeIdentity({ nodeId: 'node-1', key: 'item-0', sourceKey: 'line:42' });
    expect(id.nodeId).toBe('node-1');
    expect(id.key).toBe('item-0');
  });

  it('creates actionDescriptor', () => {
    const action = actionDescriptor('submit', {
      event: 'onClick',
      payloadHint: 'FormData',
      sessionPolicy: 'required',
      idempotency: 'optional',
    });
    expect(action.name).toBe('submit');
    expect(action.event).toBe('onClick');
    expect(action.payloadHint).toBe('FormData');
    expect(action.sessionPolicy).toBe('required');
    expect(action.idempotency).toBe('optional');
  });

  it('creates islandDescriptor', () => {
    const island = islandDescriptor({
      islandId: 'island-1',
      resumeKey: 'resume-abc',
      activation: 'visible',
    });
    expect(island.islandId).toBe('island-1');
    expect(island.resumeKey).toBe('resume-abc');
    expect(island.activation).toBe('visible');
  });

  it('creates webuiMetadata', () => {
    const meta = webuiMetadata({
      identity: componentIdentity({ stableName: 'Test' }),
      renderMode: 'serverDriven',
      actions: [actionDescriptor('save')],
      island: islandDescriptor({ islandId: 'i1' }),
    });
    expect(meta.identity && 'stableName' in meta.identity ? meta.identity.stableName : undefined).toBe('Test');
    expect(meta.renderMode).toBe('serverDriven');
    expect(meta.actions).toHaveLength(1);
    expect(meta.island?.islandId).toBe('i1');
  });
});

describe('WebUI metadata on ComponentIR', () => {
  it('attaches webui metadata to component', () => {
    const comp = component('TestComp', fragment([]), {
      webui: webuiMetadata({
        identity: componentIdentity({ componentId: 'test-1' }),
        renderMode: 'island',
      }),
    });
    expect(comp.webui?.identity && 'componentId' in comp.webui.identity ? comp.webui.identity.componentId : undefined).toBe('test-1');
    expect(comp.webui?.renderMode).toBe('island');
  });

  it('attaches webui metadata to element', () => {
    const el = element('Column', {
      webui: webuiMetadata({
        identity: nodeIdentity({ nodeId: 'col-1' }),
        actions: [actionDescriptor('toggle', { event: 'onClick' })],
      }),
    });
    expect(el.webui?.identity && 'nodeId' in el.webui.identity ? el.webui.identity.nodeId : undefined).toBe('col-1');
    expect(el.webui?.actions).toHaveLength(1);
  });
});

describe('WebUI projection', () => {
  it('collects component and node webui metadata into projection', () => {
    const comp = component('Dashboard', fragment([
      element('Column', {
        webui: webuiMetadata({
          identity: nodeIdentity({ nodeId: 'sidebar' }),
          actions: [actionDescriptor('navigate', { event: 'onClick' })],
        }),
      }),
      element('Row', {
        webui: webuiMetadata({
          island: islandDescriptor({ islandId: 'main-content', activation: 'visible' }),
        }),
      }),
    ]), {
      webui: webuiMetadata({
        identity: componentIdentity({ componentId: 'dash-1', stableName: 'Dashboard' }),
        renderMode: 'serverDriven',
      }),
    });

    const proj = webuiProjection(comp);
    expect(proj.componentIdentity.componentId).toBe('dash-1');
    expect(proj.renderMode).toBe('serverDriven');
    expect(proj.nodeIdentities).toHaveLength(1);
    expect(proj.nodeIdentities[0]!.nodeId).toBe('sidebar');
    expect(proj.actionDescriptors).toHaveLength(1);
    expect(proj.actionDescriptors[0]!.name).toBe('navigate');
    expect(proj.islandDescriptors).toHaveLength(1);
    expect(proj.islandDescriptors[0]!.islandId).toBe('main-content');
  });

  it('produces default identity from component name when no webui', () => {
    const comp = component('Simple', fragment([]), { sourcePath: 'simple.ats' });
    const proj = webuiProjection(comp);
    expect(proj.componentIdentity.stableName).toBe('Simple');
    expect(proj.componentIdentity.sourceKey).toBe('simple.ats');
    expect(proj.nodeIdentities).toHaveLength(0);
    expect(proj.actionDescriptors).toHaveLength(0);
  });

  it('includes webui in ProjectionPayload when component has webui', () => {
    const comp = component('Test', fragment([]), {
      webui: webuiMetadata({
        identity: componentIdentity({ componentId: 'p-1' }),
        renderMode: 'static',
      }),
    });
    const payload = projectionPayload(comp, {
      parserName: 'ArkTsAstParser',
      preprocessed: false,
    });
    expect(payload.webui).toBeDefined();
    expect(payload.webui && 'componentId' in payload.webui.componentIdentity ? payload.webui.componentIdentity.componentId : undefined).toBe('p-1');
    expect(payload.webui?.renderMode).toBe('static');
  });

  it('omits webui from ProjectionPayload when component has no webui', () => {
    const comp = component('Plain', fragment([]));
    const payload = projectionPayload(comp, {
      parserName: 'ArkTsAstParser',
      preprocessed: false,
    });
    expect(payload.webui).toBeUndefined();
  });
});

describe('HTML backend data-arkon-* attributes', () => {
  it('emits data-arkon-component-id and data-arkon-render-mode', () => {
    const comp = component('Test', element('Column', {
      webui: webuiMetadata({
        identity: componentIdentity({ componentId: 'col-1', stableName: 'MainColumn' }),
        renderMode: 'serverDriven',
      }),
    }));
    const html = new HtmlBackend().generate(comp);
    expect(html).toContain('data-arkon-component-id="col-1"');
    expect(html).toContain('data-arkon-stable-name="MainColumn"');
    expect(html).toContain('data-arkon-render-mode="serverDriven"');
  });

  it('emits data-arkon-actions with action names', () => {
    const comp = component('Test', element('Button', {
      webui: webuiMetadata({
        actions: [
          actionDescriptor('submit', { event: 'onClick' }),
          actionDescriptor('cancel', { event: 'onClick' }),
        ],
      }),
    }));
    const html = new HtmlBackend().generate(comp);
    expect(html).toContain('data-arkon-actions="submit,cancel"');
    expect(html).toContain('data-arkon-action-submit-event="onClick"');
    expect(html).toContain('data-arkon-action-cancel-event="onClick"');
  });

  it('emits data-arkon-island-id and activation', () => {
    const comp = component('Test', element('Row', {
      webui: webuiMetadata({
        island: islandDescriptor({ islandId: 'island-main', activation: 'interaction' }),
      }),
    }));
    const html = new HtmlBackend().generate(comp);
    expect(html).toContain('data-arkon-island-id="island-main"');
    expect(html).toContain('data-arkon-activation="interaction"');
  });

  it('does not emit data-arkon-* when no webui metadata', () => {
    const comp = component('Test', element('Column'));
    const html = new HtmlBackend().generate(comp);
    expect(html).not.toContain('data-arkon-');
  });
});

describe('React backend data-arkon-* props', () => {
  it('emits data-arkon-component-id in React output', () => {
    const comp = component('Test', element('Column', {
      webui: webuiMetadata({
        identity: componentIdentity({ componentId: 'r-1' }),
        renderMode: 'island',
      }),
    }));
    const code = new ReactBackend().generate(comp);
    expect(code).toContain('data-arkon-component-id="r-1"');
    expect(code).toContain('data-arkon-render-mode="island"');
  });
});

describe('Vue backend data-arkon-* attributes', () => {
  it('emits data-arkon-component-id in Vue output', () => {
    const comp = component('Test', element('Column', {
      webui: webuiMetadata({
        identity: componentIdentity({ componentId: 'v-1' }),
        renderMode: 'clientRuntime',
      }),
    }));
    const code = new VueBackend().generate(comp);
    expect(code).toContain('data-arkon-component-id="v-1"');
    expect(code).toContain('data-arkon-render-mode="clientRuntime"');
  });
});
