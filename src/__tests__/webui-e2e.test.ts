import { describe, it, expect } from '@jest/globals';
import { compile, compileToReact, compileToVue } from '../index.js';

describe('WebUI e2e: @WebUI decorator → compile() → HTML data-arkon-*', () => {
  it('emits data-arkon-render-mode from @WebUI decorator', () => {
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
    const result = compile(source, { entry: 'Dashboard.ats' });
    expect(result.errors).toHaveLength(0);
    expect(result.html).toContain('data-arkon-render-mode="serverDriven"');
  });

  it('emits data-arkon-component-id from @WebUI identity', () => {
    const source = `
@ComponentV2
@WebUI({ renderMode: 'island', identity: { componentId: 'dash-1', stableName: 'Dashboard' } })
export struct Dashboard {
  build() {
    Column() { Text('Hi') }
  }
}
`;
    const result = compile(source, { entry: 'Dashboard.ats' });
    expect(result.errors).toHaveLength(0);
    expect(result.html).toContain('data-arkon-component-id="dash-1"');
    expect(result.html).toContain('data-arkon-stable-name="Dashboard"');
    expect(result.html).toContain('data-arkon-render-mode="island"');
  });

  it('emits data-arkon-actions from @Action decorator', () => {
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
    const result = compile(source, { entry: 'FormComp.ats' });
    expect(result.errors).toHaveLength(0);
    expect(result.html).toContain('data-arkon-actions="submit,cancel"');
    expect(result.html).toContain('data-arkon-action-submit-event="onClick"');
    expect(result.html).toContain('data-arkon-action-cancel-event="onClick"');
  });

  it('emits data-arkon-island-id from @Island decorator', () => {
    const source = `
@ComponentV2
@Island({ islandId: 'main-island', activation: 'visible' })
export struct IslandComp {
  build() {
    Column() { Text('Island') }
  }
}
`;
    const result = compile(source, { entry: 'IslandComp.ats' });
    expect(result.errors).toHaveLength(0);
    expect(result.html).toContain('data-arkon-island-id="main-island"');
    expect(result.html).toContain('data-arkon-activation="visible"');
  });
});

describe('WebUI e2e: .webui()/.action()/.island() modifiers → compile() → HTML data-arkon-*', () => {
  it('emits data-arkon-node-id from .webui() modifier', () => {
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
    const result = compile(source, { entry: 'NodeWebui.ats' });
    expect(result.errors).toHaveLength(0);
    expect(result.html).toContain('data-arkon-node-id="col-1"');
    expect(result.html).toContain('data-arkon-key="main"');
    expect(result.html).toContain('data-arkon-source-key="line:10"');
  });

  it('emits data-arkon-actions from .action() modifier', () => {
    const source = `
@ComponentV2
export struct ActionMod {
  build() {
    Button('Click')
      .action('submit', { event: 'onClick', sessionPolicy: 'required' })
  }
}
`;
    const result = compile(source, { entry: 'ActionMod.ats' });
    expect(result.errors).toHaveLength(0);
    expect(result.html).toContain('data-arkon-actions="submit"');
    expect(result.html).toContain('data-arkon-action-submit-event="onClick"');
  });

  it('emits data-arkon-island-id from .island() modifier', () => {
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
    const result = compile(source, { entry: 'IslandMod.ats' });
    expect(result.errors).toHaveLength(0);
    expect(result.html).toContain('data-arkon-island-id="row-island"');
    expect(result.html).toContain('data-arkon-activation="interaction"');
  });
});

describe('WebUI e2e: combined decorator + modifier → compileToReact()/compileToVue()', () => {
  const combinedSource = `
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

  it('React: emits data-arkon-* for both component-level and node-level WebUI', () => {
    const result = compileToReact(combinedSource, { entry: 'CombinedComp.ats' });
    expect(result.errors).toHaveLength(0);
    // Component-level
    expect(result.html).toContain('data-arkon-render-mode="serverDriven"');
    expect(result.html).toContain('data-arkon-component-id="form-1"');
    expect(result.html).toContain('data-arkon-actions="save"');
    // Node-level
    expect(result.html).toContain('data-arkon-actions="submit"');
    expect(result.html).toContain('data-arkon-action-submit-event="onClick"');
  });

  it('Vue: emits data-arkon-* for both component-level and node-level WebUI', () => {
    const result = compileToVue(combinedSource, { entry: 'CombinedComp.ats' });
    expect(result.errors).toHaveLength(0);
    // Component-level
    expect(result.html).toContain('data-arkon-render-mode="serverDriven"');
    expect(result.html).toContain('data-arkon-component-id="form-1"');
    expect(result.html).toContain('data-arkon-actions="save"');
    // Node-level
    expect(result.html).toContain('data-arkon-actions="submit"');
    expect(result.html).toContain('data-arkon-action-submit-event="onClick"');
  });
});

describe('WebUI e2e: projection in compile() result', () => {
  it('includes WebUI projection when component has @WebUI', () => {
    const source = `
@ComponentV2
@WebUI({ renderMode: 'serverDriven', identity: { componentId: 'proj-1', stableName: 'ProjComp' } })
@Action('save', { event: 'onClick' })
export struct ProjComp {
  build() {
    Column() {
      Button('Save')
        .action('submit', { event: 'onClick' })
    }.webui({ nodeId: 'col-1' })
  }
}
`;
    const result = compile(source, { entry: 'ProjComp.ats' });
    expect(result.errors).toHaveLength(0);
    expect(result.projection).toBeDefined();
    expect(result.projection?.webui).toBeDefined();
    expect(result.projection?.webui?.componentIdentity.componentId).toBe('proj-1');
    expect(result.projection?.webui?.renderMode).toBe('serverDriven');
    expect(result.projection?.webui?.actionDescriptors).toHaveLength(2);
    expect(result.projection?.webui?.nodeIdentities).toHaveLength(1);
    expect(result.projection?.webui?.nodeIdentities[0]?.nodeId).toBe('col-1');
  });

  it('omits WebUI projection when component has no @WebUI and no modifiers', () => {
    const source = `
@ComponentV2
export struct PlainComp {
  build() {
    Column() {
      Text('Hello')
    }
  }
}
`;
    const result = compile(source, { entry: 'PlainComp.ats' });
    expect(result.errors).toHaveLength(0);
    // Plain component has no webui, so projection.webui should be undefined
    expect(result.projection?.webui).toBeUndefined();
  });
});
