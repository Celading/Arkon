import { htmlToAts } from '../index.js';

describe('HTML to ATS conversion', () => {
  it('converts basic HTML to .ats', () => {
    const html = `<!doctype html>
<html>
<body>
  <main class="preview-shell">
    <div class="ark-node ark-column" style="display:flex;flex-direction:column;gap:12px">
      <span class="ark-node ark-text">Hello World</span>
    </div>
  </main>
</body>
</html>`;
    
    const result = htmlToAts(html, 'HelloWorld');
    
    expect(result.errors).toHaveLength(0);
    expect(result.ats).toContain('@ComponentV2');
    expect(result.ats).toContain('struct HelloWorld');
    expect(result.ats).toContain('Column');
    expect(result.ats).toContain('Text');
  });

  it('converts HTML with state to .ats', () => {
    const html = `<!doctype html>
<html>
<body>
  <main class="preview-shell">
    <div class="ark-node ark-column">
      <span class="ark-node ark-text" data-state-binding="\`Count: \${this.count}\`">Count: 0</span>
      <button class="ark-node ark-button" onclick="__updateState__('count', 1)">Increment</button>
    </div>
  </main>
  <script>
    const __state__ = {"count":0};
  </script>
</body>
</html>`;
    
    const result = htmlToAts(html, 'Counter');
    
    expect(result.errors).toHaveLength(0);
    expect(result.ats).toContain('@Local count: number = 0');
    expect(result.ats).toContain('Text');
    expect(result.ats).toContain('Button');
    expect(result.ats).toContain('.onClick');
  });

  it('converts HTML with modifiers to .ats', () => {
    const html = `<!doctype html>
<html>
<body>
  <main class="preview-shell">
    <div class="ark-node ark-column" style="padding:20px">
      <span class="ark-node ark-text" style="font-size:24px;color:#ffffff">Styled Text</span>
    </div>
  </main>
</body>
</html>`;
    
    const result = htmlToAts(html, 'StyledComponent');
    
    expect(result.errors).toHaveLength(0);
    expect(result.ats).toContain('.padding');
    expect(result.ats).toContain('.fontSize');
    expect(result.ats).toContain('.fontColor');
  });
});
