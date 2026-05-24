#!/usr/bin/env node

const fs = require('fs');
const path = require('path');

const nativeComponents = new Set([
  'Button',
  'Column',
  'Divider',
  'Flex',
  'Grid',
  'GridItem',
  'Image',
  'RelativeContainer',
  'Row',
  'Scroll',
  'Slider',
  'Stack',
  'SymbolGlyph',
  'TabContent',
  'Tabs',
  'Text'
]);

const colorTable = {
  transparent: 'transparent',
  '#0C0C0C': '#0c0c0c',
  '#FAFAFA': '#fafafa',
  '#181818': '#181818',
  '#EFEFEF': '#efefef',
  '#1F1F1F': '#1f1f1f',
  '#1A1A1A': '#1a1a1a'
};

const globals = {
  Color: {
    Transparent: 'transparent',
    White: '#ffffff',
    Black: '#000000'
  },
  Curve: new Proxy({}, { get: (_, prop) => String(prop) }),
  FlexAlign: {
    Start: 'flex-start',
    Center: 'center',
    End: 'flex-end',
    SpaceBetween: 'space-between',
    SpaceAround: 'space-around',
    SpaceEvenly: 'space-evenly'
  },
  Alignment: new Proxy({}, { get: (_, prop) => String(prop) }),
  TextAlign: {
    Start: 'left',
    Center: 'center',
    End: 'right'
  },
  TransitionEffect: new Proxy({}, { get: () => () => globals.TransitionEffect }),
  SafeAreaType: new Proxy({}, { get: (_, prop) => String(prop) }),
  SafeAreaEdge: new Proxy({}, { get: (_, prop) => String(prop) }),
  TouchType: new Proxy({}, { get: (_, prop) => String(prop) }),
  PanGesture: () => ({
    onActionStart() { return this; },
    onActionUpdate() { return this; },
    onActionEnd() { return this; },
    onActionCancel() { return this; }
  }),
  curves: {
    springMotion: () => 'spring'
  },
  Date2: {
    formatTime(seconds) {
      const safe = Math.max(0, Math.floor(Number(seconds) || 0));
      const mins = Math.floor(safe / 60);
      const secs = safe % 60;
      return `${mins}:${String(secs).padStart(2, '0')}`;
    }
  },
  Icons: new Proxy({}, { get: (_, prop) => String(prop) }),
  Resource: undefined,
  Style: {
    ColorsText: '#0c0c0c',
    ColorsText2: '#111111',
    ColorsText3: '#1f1f1f',
    ColorsText4: '#333333',
    ColorsBg: '#f8f8f8',
    ColorsBg2: '#f2f2f2',
    ColorsBg3: '#c8c8c8',
    ColorsBg5: '#8e8e8e',
    setPd(top, bottom, left, right) {
      return { top, bottom, left, right };
    },
    setLinearBg(start, end, deg = 180) {
      return `linear-gradient(${Number(deg) || 180}deg, ${cssColor(start)}, ${cssColor(end)})`;
    }
  }
};

globals.PlayerStyle = {
  ColorBg: '#0c0c0c',
  ColorBgFA: '#fafafa',
  ColorBg1: '#181818',
  ColorBgEF: '#efefef',
  ColorBg1F: '#1f1f1f',
  ColorBg1A: '#1a1a1a'
};

globals.ThemeSelectorStyle = {
  isDarkMode: true,
  ColorText() { return globals.PlayerStyle.ColorBg; },
  ColorText2() { return globals.PlayerStyle.ColorBg; },
  LinearDeviceCard() {
    return globals.Style.setLinearBg(globals.PlayerStyle.ColorBg, globals.PlayerStyle.ColorBg1F, 45);
  },
  LinearDeviceCard2() {
    return globals.Style.setLinearBg(globals.PlayerStyle.ColorBg1A, globals.PlayerStyle.ColorBg1, 45);
  },
  LinearDeviceCardOn() {
    return globals.Style.setLinearBg(globals.PlayerStyle.ColorBgFA, globals.PlayerStyle.ColorBgEF, 45);
  }
};

function main() {
  const args = parseArgs(process.argv.slice(2));
  const cwd = process.cwd();
  const entry = path.resolve(cwd, args.entry || 'PlayerController/index.ets');
  const componentName = args.component || path.basename(entry, path.extname(entry));
  const outFile = path.resolve(cwd, args.out || 'output/player-controller-html/index.html');
  const roots = unique([
    path.dirname(entry),
    path.resolve(cwd, 'components')
  ]).filter((dir) => fs.existsSync(dir));

  const files = unique(roots.flatMap((dir) => walk(dir).filter((file) => file.endsWith('.ets'))));
  if (!files.includes(entry)) {
    files.unshift(entry);
  }

  const registry = new ComponentRegistry();
  for (const file of files) {
    registry.addFile(file);
  }

  if (!registry.components.has(componentName)) {
    throw new Error(`Component "${componentName}" was not found in ${roots.join(', ')}`);
  }

  const renderer = new ArkTsHtmlRenderer(registry);
  const body = renderer.renderComponent(componentName, {});
  const html = pageShell(componentName, body, entry, files);

  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, html);
  console.log(`Generated ${path.relative(cwd, outFile)} from ${path.relative(cwd, entry)}`);
}

function parseArgs(argv) {
  const result = {};
  for (let i = 0; i < argv.length; i++) {
    const item = argv[i];
    if (item === '--entry') result.entry = argv[++i];
    else if (item === '--component') result.component = argv[++i];
    else if (item === '--out') result.out = argv[++i];
    else if (item === '--help' || item === '-h') {
      console.log('Usage: node tools/arkts-html/build.js --entry PlayerController/index.ets --component PlayerController --out output/player-controller-html/index.html');
      process.exit(0);
    }
  }
  return result;
}

class ComponentRegistry {
  constructor() {
    this.components = new Map();
  }

  addFile(file) {
    const source = stripComments(fs.readFileSync(file, 'utf8'));
    for (const component of extractComponents(source, file)) {
      this.components.set(component.name, component);
    }
  }
}

class ArkTsHtmlRenderer {
  constructor(registry) {
    this.registry = registry;
    this.parser = new ArkBlockParser(this);
  }

  renderComponent(name, props = {}, outerContext = {}) {
    if (name === 'Slider2') {
      return this.renderSlider2(props);
    }

    const component = this.registry.components.get(name);
    if (!component) {
      return this.renderFallbackComponent(name, props);
    }

    const context = makeContext({
      ...component.defaults,
      ...outerContext,
      ...props
    });

    const nodes = this.parser.parseBlock(component.buildBody, context, component);
    return `<div class="ark-component ark-component-${kebab(name)}" data-component="${escapeAttr(name)}">${nodes.map((node) => this.renderNode(node)).join('')}</div>`;
  }

  renderBuilder(component, name, argsText, parentContext) {
    const method = component.builders.get(name);
    if (!method) {
      return [];
    }
    const values = splitTopLevel(argsText).map((arg) => evalExpr(arg, parentContext));
    const defaults = {};
    for (let i = 0; i < method.params.length; i++) {
      const param = method.params[i];
      defaults[param.name] = i < values.length
        ? values[i]
        : evalExpr(param.defaultValue, parentContext);
    }
    const context = makeContext({
      ...parentContext.__raw,
      ...defaults
    });
    return this.parser.parseBlock(method.body, context, component);
  }

  renderNode(node) {
    if (node.kind === 'fragment') {
      return node.children.map((child) => this.renderNode(child)).join('');
    }
    if (node.kind === 'custom') {
      const inner = this.renderComponent(node.name, node.props, node.context.__raw);
      const attr = attrsForNode(node, node.name, node.context);
      return `<div${attr}>${inner}</div>`;
    }

    const tag = tagFor(node.name);
    const text = textForNode(node);
    const children = node.children.map((child) => this.renderNode(child)).join('');
    const attrs = attrsForNode(node, node.name, node.context);
    if (node.name === 'Image') {
      const label = imageLabel(evalExpr(node.argsText, node.context));
      return `<div${attrs}><span>${escapeHtml(label)}</span></div>`;
    }
    if (node.name === 'SymbolGlyph') {
      const label = iconLabel(evalExpr(node.argsText, node.context));
      return `<span${attrs}>${escapeHtml(label)}</span>`;
    }
    if (node.name === 'Slider') {
      return `<input${attrs} type="range" min="0" max="100" value="45" />`;
    }
    if (node.name === 'Divider') {
      return `<hr${attrs} />`;
    }
    if (node.name === 'Text') {
      return `<${tag}${attrs}>${escapeHtml(text)}</${tag}>`;
    }
    return `<${tag}${attrs}>${text ? escapeHtml(text) : ''}${children}</${tag}>`;
  }

  renderFallbackComponent(name, props) {
    if (name === 'Slider2') {
      return this.renderSlider2(props);
    }
    return `<div class="ark-component ark-component-missing" data-component="${escapeAttr(name)}">${escapeHtml(name)}</div>`;
  }

  renderSlider2(props) {
    const value = Number(props.value ?? 45);
    return [
      '<div class="ark-component ark-component-slider2" data-component="Slider2">',
      `<input class="ark-slider2-input" type="range" min="${escapeAttr(props.min ?? 0)}" max="${escapeAttr(props.max ?? 100)}" value="${escapeAttr(value)}" />`,
      '</div>'
    ].join('');
  }
}

class ArkBlockParser {
  constructor(renderer) {
    this.renderer = renderer;
  }

  parseBlock(source, context, component) {
    const nodes = [];
    let i = 0;
    while (i < source.length) {
      i = skipTrivia(source, i);
      if (i >= source.length) break;

      if (startsKeyword(source, i, 'if')) {
        const parsed = this.parseIf(source, i, context, component);
        nodes.push(...parsed.nodes);
        i = parsed.next;
        continue;
      }

      if (startsWithIdent(source, i, 'ForEach')) {
        const parsed = this.parseForEach(source, i, context, component);
        nodes.push(...parsed.nodes);
        i = parsed.next;
        continue;
      }

      const parsed = this.parseStatement(source, i, context, component);
      if (parsed) {
        nodes.push(...parsed.nodes);
        i = parsed.next;
        continue;
      }

      i = skipUnknownStatement(source, i);
    }
    return nodes;
  }

  parseIf(source, start, context, component) {
    let i = start + 2;
    i = skipTrivia(source, i);
    if (source[i] !== '(') return { nodes: [], next: skipUnknownStatement(source, start) };
    const closeCond = findMatching(source, i, '(', ')');
    const condition = source.slice(i + 1, closeCond);
    i = skipTrivia(source, closeCond + 1);
    if (source[i] !== '{') return { nodes: [], next: skipUnknownStatement(source, start) };
    const closeBlock = findMatching(source, i, '{', '}');
    const truthy = Boolean(evalExpr(condition, context));
    if (truthy) {
      return {
        nodes: this.parseBlock(source.slice(i + 1, closeBlock), context, component),
        next: skipElseChain(source, closeBlock + 1)
      };
    }

    let next = skipTrivia(source, closeBlock + 1);
    while (startsKeyword(source, next, 'else')) {
      next = skipTrivia(source, next + 4);
      if (startsKeyword(source, next, 'if')) {
        const parsed = this.parseIf(source, next, context, component);
        if (parsed.nodes.length > 0) return parsed;
        next = parsed.next;
        continue;
      }
      if (source[next] === '{') {
        const closeElse = findMatching(source, next, '{', '}');
        return {
          nodes: this.parseBlock(source.slice(next + 1, closeElse), context, component),
          next: closeElse + 1
        };
      }
      break;
    }
    return { nodes: [], next };
  }

  parseForEach(source, start, context, component) {
    let i = start + 'ForEach'.length;
    i = skipTrivia(source, i);
    if (source[i] !== '(') return { nodes: [], next: skipUnknownStatement(source, start) };
    const close = findMatching(source, i, '(', ')');
    const args = source.slice(i + 1, close);
    const parts = splitTopLevel(args);
    const list = toArray(evalExpr(parts[0], context));
    const callback = parts.slice(1).join(',');
    const paramsMatch = callback.match(/\(?\s*([A-Za-z_]\w*)(?:\s*:\s*[^,\)=]+)?(?:\s*,\s*([A-Za-z_]\w*)(?:\s*:\s*[^,\)=]+)?)?/);
    const itemName = paramsMatch ? paramsMatch[1] : 'Item';
    const indexName = paramsMatch && paramsMatch[2] ? paramsMatch[2] : 'Index';
    const bodyOpen = callback.indexOf('{');
    if (bodyOpen < 0) return { nodes: [], next: close + 1 };
    const bodyClose = findMatching(callback, bodyOpen, '{', '}');
    const body = callback.slice(bodyOpen + 1, bodyClose);
    const nodes = [];
    list.forEach((item, index) => {
      const childContext = makeContext({
        ...context.__raw,
        [itemName]: item,
        [indexName]: index
      });
      nodes.push(...this.parseBlock(body, childContext, component));
    });
    return { nodes, next: close + 1 };
  }

  parseStatement(source, start, context, component) {
    let i = start;
    let isThisCall = false;
    if (source.startsWith('this.', i)) {
      isThisCall = true;
      i += 5;
    }

    const ident = readIdentifier(source, i);
    if (!ident) return undefined;
    const name = ident.name;
    i = ident.next;
    i = skipTrivia(source, i);
    if (source[i] !== '(') return undefined;
    const closeArgs = findMatching(source, i, '(', ')');
    const argsText = source.slice(i + 1, closeArgs);
    i = skipTrivia(source, closeArgs + 1);

    let childBody = '';
    if (source[i] === '{') {
      const closeBody = findMatching(source, i, '{', '}');
      childBody = source.slice(i + 1, closeBody);
      i = skipTrivia(source, closeBody + 1);
    }

    const modifiers = [];
    while (source[i] === '.') {
      const parsed = parseModifier(source, i);
      if (!parsed) break;
      modifiers.push(parsed.modifier);
      i = skipTrivia(source, parsed.next);
    }

    if (isThisCall) {
      const children = this.renderer.renderBuilder(component, name, argsText, context);
      return { nodes: [wrapFragment(children, modifiers, context, name)], next: i };
    }

    if (!nativeComponents.has(name) && this.renderer.registry.components.has(name)) {
      const props = parsePropsObject(argsText, context);
      return {
        nodes: [{
          kind: 'custom',
          name,
          props,
          argsText,
          modifiers,
          children: [],
          context
        }],
        next: i
      };
    }

    const children = childBody
      ? this.parseBlock(childBody, context, component)
      : [];

    return {
      nodes: [{
        kind: 'native',
        name,
        argsText,
        modifiers,
        children,
        context
      }],
      next: i
    };
  }
}

function wrapFragment(children, modifiers, context, name) {
  if (!modifiers.length) {
    return { kind: 'fragment', children };
  }
  return {
    kind: 'native',
    name: 'Column',
    argsText: '',
    modifiers,
    children,
    context,
    label: name
  };
}

function extractComponents(source, file) {
  const components = [];
  const regex = /@ComponentV2\s*(?:export\s+)?struct\s+([A-Za-z_]\w*)\s*\{/g;
  let match;
  while ((match = regex.exec(source))) {
    const name = match[1];
    const open = source.indexOf('{', match.index);
    const close = findMatching(source, open, '{', '}');
    const body = source.slice(open + 1, close);
    const methods = extractMethods(body);
    const build = methods.get('build');
    if (!build) continue;
    components.push({
      name,
      file,
      defaults: extractDefaults(body),
      builders: new Map([...methods.entries()].filter(([methodName]) => methodName !== 'build')),
      buildBody: build.body
    });
    regex.lastIndex = close + 1;
  }
  return components;
}

function extractMethods(body) {
  const methods = new Map();
  const regex = /(@Builder\s*)?(?:private\s+)?(?:async\s+)?([A-Za-z_]\w*)\s*\(([^)]*)\)\s*(?::\s*[^{]+)?\{/g;
  const depths = braceDepths(body);
  let match;
  while ((match = regex.exec(body))) {
    if (depths[match.index] !== 0) continue;
    const name = match[2];
    const open = body.indexOf('{', regex.lastIndex - 1);
    const close = findMatching(body, open, '{', '}');
    methods.set(name, {
      name,
      params: parseParams(match[3]),
      body: body.slice(open + 1, close)
    });
    regex.lastIndex = close + 1;
  }
  return methods;
}

function extractDefaults(body) {
  const defaults = {};
  const propertyRegex = /@(Local|Param)(?:\s+@Require)?\s+(?:private\s+)?([A-Za-z_]\w*)\??\s*:[^=\n]+(?:=\s*([^\n]+))?/g;
  let match;
  while ((match = propertyRegex.exec(body))) {
    const value = match[3] ? match[3].trim() : undefined;
    defaults[match[2]] = value === undefined ? undefined : evalExpr(value, makeContext(defaults));
  }

  const assignmentRegex = /(?:private\s+)?(?:readonly\s+)?([A-Za-z_]\w*)\s*:[^=\n]+=\s*\[/g;
  while ((match = assignmentRegex.exec(body))) {
    const open = match.index + match[0].length - 1;
    const close = findMatching(body, open, '[', ']');
    const raw = body.slice(open, close + 1);
    defaults[match[1]] = evalExpr(raw, makeContext(defaults));
    assignmentRegex.lastIndex = close + 1;
  }
  return defaults;
}

function parseParams(signature) {
  return splitTopLevel(signature).filter(Boolean).map((part) => {
    const eq = topLevelIndex(part, '=');
    const left = eq >= 0 ? part.slice(0, eq) : part;
    const defaultValue = eq >= 0 ? part.slice(eq + 1).trim() : undefined;
    const nameMatch = left.trim().match(/^([A-Za-z_]\w*)\??/);
    return {
      name: nameMatch ? nameMatch[1] : left.trim(),
      defaultValue
    };
  });
}

function parsePropsObject(argsText, context) {
  const trimmed = argsText.trim();
  if (!trimmed.startsWith('{')) return {};
  const close = findMatching(trimmed, 0, '{', '}');
  const inner = trimmed.slice(1, close);
  const result = {};
  for (const part of splitTopLevel(inner)) {
    const colon = topLevelIndex(part, ':');
    if (colon < 0) continue;
    const key = part.slice(0, colon).trim().replace(/^['"]|['"]$/g, '');
    const valueExpr = part.slice(colon + 1).trim();
    if (!key || valueExpr.includes('=>')) continue;
    result[key] = evalExpr(valueExpr, context);
  }
  return result;
}

function evalExpr(expr, context) {
  if (expr === undefined) return undefined;
  let source = String(expr).trim();
  if (!source) return undefined;
  source = source
    .replace(/\s+as\s+[A-Za-z_][A-Za-z0-9_<>]*/g, '')
    .replace(/\bnew\s+IconStr\s*\(/g, 'iconStr(');

  const sandbox = makeEvalProxy(context);
  try {
    const fn = new Function('ctx', `with (ctx) { return (${source}); }`);
    return fn.call(sandbox, sandbox);
  } catch (_) {
    return undefined;
  }
}

function makeContext(raw) {
  const helpers = {
    ...globals,
    iconStr(icon, name, command = '') {
      return { Icon: icon, Name: name, Command: command };
    },
    $r(value) {
      return String(value);
    },
    stage(start, end) {
      const v = Number(this.isListShow ?? 0);
      if (v <= start) return 0;
      if (v >= end) return 1;
      return (v - start) / (end - start);
    },
    stageShift(start, end, distance = 14) {
      return (1 - this.stage(start, end)) * distance;
    },
    contentLeftInset() {
      return 74 - 58 * this.stage(0, 30);
    },
    contentRightInset() {
      return 16;
    },
    ratio() {
      const span = Math.max(1, Number(this.max ?? 100) - Number(this.min ?? 0));
      return Math.max(0, Math.min(1, (Number(this.value ?? 0) - Number(this.min ?? 0)) / span));
    }
  };
  const merged = { ...helpers, ...raw };
  Object.defineProperty(merged, '__raw', {
    enumerable: false,
    value: merged
  });
  return merged;
}

function makeEvalProxy(context) {
  return new Proxy(context, {
    has() {
      return true;
    },
    get(target, prop) {
      if (prop === Symbol.unscopables) return undefined;
      if (prop in target) return target[prop];
      return (...args) => {
        if (String(prop) === 'toString') return '';
        return args.length > 0 ? args[0] : 0;
      };
    }
  });
}

function attrsForNode(node, componentName, context) {
  const classes = ['ark-node', `ark-${kebab(componentName)}`];
  const styles = baseStylesForNode(node, context);
  for (const modifier of node.modifiers || []) {
    applyModifier(styles, classes, modifier, context);
  }
  const styleText = Object.entries(styles)
    .filter(([, value]) => value !== undefined && value !== null && value !== '')
    .map(([key, value]) => `${key}:${value}`)
    .join(';');
  return ` class="${escapeAttr(classes.join(' '))}"${styleText ? ` style="${escapeAttr(styleText)}"` : ''}`;
}

function baseStylesForNode(node, context) {
  const styles = {};
  const args = evalExpr(node.argsText, context);
  if (args && typeof args === 'object' && !Array.isArray(args)) {
    if (args.space !== undefined) styles.gap = cssLength(args.space);
    if (args.direction !== undefined) styles['flex-direction'] = Number(args.direction) === 1 || args.direction === 'Column' ? 'column' : 'row';
    if (args.justifyContent !== undefined) styles['justify-content'] = cssJustify(args.justifyContent);
    if (args.alignItems !== undefined) styles['align-items'] = cssAlign(args.alignItems);
  }
  if (node.name === 'Flex') {
    styles.display = 'flex';
  }
  return styles;
}

function applyModifier(styles, classes, modifier, context) {
  const value = evalExpr(modifier.argsText, context);
  switch (modifier.name) {
    case 'width':
      styles.width = cssLength(value);
      break;
    case 'height':
      styles.height = cssLength(value);
      break;
    case 'constraintSize':
      if (value && typeof value === 'object') {
        if (value.minHeight !== undefined) styles['min-height'] = cssLength(value.minHeight);
        if (value.maxHeight !== undefined) styles['max-height'] = cssLength(value.maxHeight);
        if (value.minWidth !== undefined) styles['min-width'] = cssLength(value.minWidth);
        if (value.maxWidth !== undefined) styles['max-width'] = cssLength(value.maxWidth);
      }
      break;
    case 'aspectRatio':
      styles['aspect-ratio'] = String(value);
      break;
    case 'padding':
      styles.padding = cssBox(value);
      break;
    case 'margin':
      styles.margin = cssBox(value);
      break;
    case 'backgroundColor':
      styles['background-color'] = cssColor(value);
      break;
    case 'linearGradient':
      styles.background = value;
      break;
    case 'borderRadius':
      styles['border-radius'] = cssRadius(value);
      break;
    case 'fontColor':
      styles.color = cssColor(Array.isArray(value) ? value[0] : value);
      break;
    case 'fontSize':
      styles['font-size'] = cssLength(value);
      break;
    case 'fontWeight':
      styles['font-weight'] = String(value);
      break;
    case 'letterSpacing':
      styles['letter-spacing'] = cssLength(value);
      break;
    case 'opacity':
      styles.opacity = String(value);
      break;
    case 'visibility':
      if (Number(value) === 2) styles.display = 'none';
      break;
    case 'position':
      if (value && typeof value === 'object') {
        styles.position = 'absolute';
        if (value.left !== undefined) styles.left = cssLength(value.left);
        if (value.right !== undefined) styles.right = cssLength(value.right);
        if (value.top !== undefined) styles.top = cssLength(value.top);
        if (value.bottom !== undefined) styles.bottom = cssLength(value.bottom);
        if (value.x !== undefined) styles.left = cssLength(value.x);
        if (value.y !== undefined) styles.top = cssLength(value.y);
      }
      break;
    case 'zIndex':
      styles['z-index'] = String(value);
      break;
    case 'flexGrow':
      styles['flex-grow'] = String(value);
      break;
    case 'layoutWeight':
      styles.flex = `${Number(value) || 1} 1 0`;
      break;
    case 'justifyContent':
      styles['justify-content'] = cssJustify(value);
      break;
    case 'alignItems':
      styles['align-items'] = cssAlign(value);
      break;
    case 'rowsGap':
      styles['row-gap'] = cssLength(value);
      break;
    case 'columnsTemplate':
      styles['grid-template-columns'] = cssGridTemplate(value);
      break;
    case 'translate':
      if (value && typeof value === 'object') {
        styles.transform = `translate(${cssLength(value.x || 0)}, ${cssLength(value.y || 0)})`;
      }
      break;
    case 'border':
      styles.border = '1px solid rgba(255,255,255,0.18)';
      break;
    case 'clip':
      if (value) styles.overflow = 'hidden';
      break;
    case 'textAlign':
      styles['text-align'] = value || 'left';
      break;
    case 'foregroundBlurStyle':
      styles.filter = 'blur(10px)';
      break;
    case 'expandSafeArea':
    case 'animation':
    case 'bindSheet':
    case 'gesture':
    case 'onAppear':
    case 'onClick':
    case 'onHover':
    case 'onTouch':
    case 'onAreaChange':
    case 'clickEffect':
    case 'lightUpEffect':
    case 'transition':
      classes.push(`ark-has-${kebab(modifier.name)}`);
      break;
    default:
      break;
  }
}

function tagFor(name) {
  if (name === 'Button') return 'button';
  if (name === 'Text') return 'span';
  if (name === 'Divider') return 'hr';
  return 'div';
}

function textForNode(node) {
  if (node.name !== 'Text') return '';
  const value = evalExpr(node.argsText, node.context);
  return value === undefined || value === null ? '' : String(value);
}

function cssLength(value) {
  if (value === undefined || value === null) return undefined;
  if (typeof value === 'number') return `${round(value)}px`;
  const text = String(value);
  if (/^-?\d+(\.\d+)?$/.test(text)) return `${text}px`;
  return text;
}

function cssBox(value) {
  if (value === undefined || value === null) return undefined;
  if (typeof value === 'number' || typeof value === 'string') return cssLength(value);
  if (typeof value === 'object') {
    const top = value.top ?? 0;
    const right = value.right ?? 0;
    const bottom = value.bottom ?? 0;
    const left = value.left ?? 0;
    return `${cssLength(top)} ${cssLength(right)} ${cssLength(bottom)} ${cssLength(left)}`;
  }
  return undefined;
}

function cssRadius(value) {
  if (value === undefined || value === null) return undefined;
  if (typeof value === 'object') {
    return [
      cssLength(value.topLeft ?? 0),
      cssLength(value.topRight ?? 0),
      cssLength(value.bottomRight ?? 0),
      cssLength(value.bottomLeft ?? 0)
    ].join(' ');
  }
  return cssLength(value);
}

function cssColor(value) {
  if (value === undefined || value === null) return undefined;
  const text = String(value);
  return colorTable[text] || text;
}

function cssJustify(value) {
  if (value === undefined || value === null) return undefined;
  if (typeof value === 'string') return value;
  const table = {
    0: 'flex-start',
    1: 'center',
    2: 'flex-end',
    3: 'space-between',
    4: 'space-around',
    5: 'space-evenly',
    6: 'space-between',
    7: 'space-between'
  };
  return table[Number(value)] || 'flex-start';
}

function cssAlign(value) {
  if (value === undefined || value === null) return undefined;
  if (typeof value === 'string') return value;
  const table = {
    0: 'stretch',
    1: 'center',
    2: 'flex-start',
    3: 'flex-end'
  };
  return table[Number(value)] || 'stretch';
}

function cssGridTemplate(value) {
  if (!value) return undefined;
  return String(value).replace(/repeat\(auto-fit,\s*(\d+)\)/, 'repeat(auto-fit, minmax($1px, 1fr))');
}

function iconLabel(value) {
  if (value === undefined || value === null) return 'icon';
  return String(value)
    .replace(/^Icons\./, '')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .toLowerCase();
}

function imageLabel(value) {
  if (value === undefined || value === null) return 'image';
  return String(value).replace(/^app\.media\./, '');
}

function parseModifier(source, start) {
  let i = start + 1;
  const ident = readIdentifier(source, i);
  if (!ident) return undefined;
  i = skipTrivia(source, ident.next);
  if (source[i] !== '(') return undefined;
  const close = findMatching(source, i, '(', ')');
  return {
    modifier: {
      name: ident.name,
      argsText: source.slice(i + 1, close)
    },
    next: close + 1
  };
}

function readIdentifier(source, start) {
  const match = source.slice(start).match(/^[$A-Za-z_][$A-Za-z0-9_]*/);
  if (!match) return undefined;
  return { name: match[0], next: start + match[0].length };
}

function startsWithIdent(source, index, ident) {
  return source.startsWith(ident, index) && !/[A-Za-z0-9_$]/.test(source[index + ident.length] || '');
}

function startsKeyword(source, index, keyword) {
  if (!source.startsWith(keyword, index)) return false;
  const before = source[index - 1] || '';
  const after = source[index + keyword.length] || '';
  return !/[A-Za-z0-9_$]/.test(before) && !/[A-Za-z0-9_$]/.test(after);
}

function skipTrivia(source, index) {
  let i = index;
  while (i < source.length && /[\s;]/.test(source[i])) i++;
  return i;
}

function skipUnknownStatement(source, start) {
  let i = start;
  while (i < source.length) {
    const ch = source[i];
    if (ch === '"' || ch === "'" || ch === '`') {
      i = skipString(source, i);
      continue;
    }
    if (ch === ';' || ch === '\n') return i + 1;
    if (ch === '{') return findMatching(source, i, '{', '}') + 1;
    i++;
  }
  return source.length;
}

function skipElseChain(source, start) {
  let i = skipTrivia(source, start);
  while (startsKeyword(source, i, 'else')) {
    i = skipTrivia(source, i + 4);
    if (startsKeyword(source, i, 'if')) {
      i += 2;
      i = skipTrivia(source, i);
      if (source[i] === '(') i = findMatching(source, i, '(', ')') + 1;
      i = skipTrivia(source, i);
    }
    if (source[i] === '{') {
      i = findMatching(source, i, '{', '}') + 1;
    } else {
      break;
    }
    i = skipTrivia(source, i);
  }
  return i;
}

function splitTopLevel(text, delimiter = ',') {
  const parts = [];
  let start = 0;
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"' || ch === "'" || ch === '`') {
      i = skipString(text, i) - 1;
      continue;
    }
    if ('([{'.includes(ch)) depth++;
    else if (')]}'.includes(ch)) depth--;
    else if (ch === delimiter && depth === 0) {
      parts.push(text.slice(start, i).trim());
      start = i + 1;
    }
  }
  const tail = text.slice(start).trim();
  if (tail) parts.push(tail);
  return parts;
}

function topLevelIndex(text, target) {
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"' || ch === "'" || ch === '`') {
      i = skipString(text, i) - 1;
      continue;
    }
    if ('([{'.includes(ch)) depth++;
    else if (')]}'.includes(ch)) depth--;
    else if (ch === target && depth === 0) return i;
  }
  return -1;
}

function findMatching(source, openIndex, openChar, closeChar) {
  let depth = 0;
  for (let i = openIndex; i < source.length; i++) {
    const ch = source[i];
    if (ch === '"' || ch === "'" || ch === '`') {
      i = skipString(source, i) - 1;
      continue;
    }
    if (ch === openChar) depth++;
    if (ch === closeChar) {
      depth--;
      if (depth === 0) return i;
    }
  }
  throw new Error(`No matching ${closeChar} for ${openChar} at ${openIndex}`);
}

function skipString(source, start) {
  const quote = source[start];
  let i = start + 1;
  while (i < source.length) {
    if (source[i] === '\\') {
      i += 2;
      continue;
    }
    if (source[i] === quote) return i + 1;
    i++;
  }
  return source.length;
}

function braceDepths(source) {
  const depths = new Array(source.length).fill(0);
  let depth = 0;
  for (let i = 0; i < source.length; i++) {
    depths[i] = depth;
    const ch = source[i];
    if (ch === '"' || ch === "'" || ch === '`') {
      const end = skipString(source, i);
      for (let j = i; j < end && j < source.length; j++) depths[j] = depth;
      i = end - 1;
      continue;
    }
    if (ch === '{') depth++;
    else if (ch === '}') depth--;
  }
  return depths;
}

function stripComments(source) {
  let out = '';
  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    const next = source[i + 1];
    if (ch === '"' || ch === "'" || ch === '`') {
      const end = skipString(source, i);
      out += source.slice(i, end);
      i = end - 1;
      continue;
    }
    if (ch === '/' && next === '/') {
      while (i < source.length && source[i] !== '\n') i++;
      out += '\n';
      continue;
    }
    if (ch === '/' && next === '*') {
      i += 2;
      while (i < source.length && !(source[i] === '*' && source[i + 1] === '/')) {
        out += source[i] === '\n' ? '\n' : ' ';
        i++;
      }
      i++;
      continue;
    }
    out += ch;
  }
  return out;
}

function toArray(value) {
  if (Array.isArray(value)) return value;
  if (value === undefined || value === null) return [];
  return [value];
}

function round(value) {
  return Math.round(Number(value) * 100) / 100;
}

function kebab(value) {
  return String(value)
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase();
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeAttr(value) {
  return escapeHtml(value).replace(/"/g, '&quot;');
}

function walk(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const result = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      result.push(...walk(full));
    } else {
      result.push(full);
    }
  }
  return result;
}

function unique(values) {
  return [...new Set(values)];
}

function pageShell(componentName, body, entry, files) {
  const generatedAt = new Date().toISOString();
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(componentName)} ArkTS HTML Preview</title>
  <style>
    * { box-sizing: border-box; }
    html, body {
      min-height: 100%;
      margin: 0;
      background: #16191c;
      color: #f2f2f2;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", sans-serif;
    }
    body {
      display: grid;
      place-items: center;
      padding: 28px;
    }
    .preview-shell {
      width: min(430px, 100vw - 28px);
      min-height: min(900px, calc(100vh - 56px));
      overflow: hidden;
      border: 1px solid rgba(255,255,255,0.12);
      border-radius: 28px;
      background: #101010;
      box-shadow: 0 28px 70px rgba(0,0,0,0.5);
      position: relative;
    }
    .preview-meta {
      position: fixed;
      left: 16px;
      bottom: 14px;
      max-width: calc(100vw - 32px);
      color: rgba(255,255,255,0.5);
      font-size: 11px;
      line-height: 1.5;
      pointer-events: none;
    }
    .ark-component { width: 100%; min-height: 100%; }
    .ark-node { min-width: 0; }
    .ark-column { display: flex; flex-direction: column; }
    .ark-row { display: flex; flex-direction: row; align-items: center; }
    .ark-flex { display: flex; }
    .ark-stack, .ark-relative-container { position: relative; }
    .ark-scroll { overflow: auto; }
    .ark-grid { display: grid; }
    .ark-grid-item { min-width: 0; }
    .ark-tabs, .ark-tab-content { width: 100%; }
    .ark-button {
      border: 0;
      color: inherit;
      cursor: default;
      font: inherit;
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }
    .ark-text {
      display: inline-block;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .ark-symbol-glyph {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-width: 1em;
      line-height: 1;
      text-transform: uppercase;
      font-size: 10px;
      letter-spacing: 0.02em;
      text-align: center;
    }
    .ark-image {
      display: grid;
      place-items: center;
      background:
        linear-gradient(135deg, rgba(255,255,255,0.16), rgba(255,255,255,0.04)),
        radial-gradient(circle at 30% 20%, rgba(255,255,255,0.22), transparent 34%),
        #2a2a2a;
      color: rgba(255,255,255,0.48);
      font-size: 11px;
      text-align: center;
      overflow: hidden;
    }
    .ark-divider { width: 100%; border: 0; height: 1px; background: rgba(255,255,255,0.18); }
    .ark-slider, .ark-slider2-input {
      width: 100%;
      accent-color: #d8d8d8;
    }
    .ark-component-title-bar { min-height: auto; }
    .ark-component-footer-bar { min-height: auto; }
    .ark-component-device-card { min-height: auto; }
    .ark-component-missing {
      display: grid;
      place-items: center;
      padding: 10px;
      border: 1px dashed rgba(255,255,255,0.24);
      color: rgba(255,255,255,0.55);
      font-size: 12px;
    }
  </style>
</head>
<body>
  <main class="preview-shell">${body}</main>
  <div class="preview-meta">
    ArkTS HTML preview: ${escapeHtml(path.basename(entry))}<br />
    Generated: ${escapeHtml(generatedAt)} · Files: ${files.length}
  </div>
</body>
</html>
`;
}

if (require.main === module) {
  try {
    main();
  } catch (error) {
    console.error(error && error.stack ? error.stack : error);
    process.exit(1);
  }
}
