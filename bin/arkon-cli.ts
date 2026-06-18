#!/usr/bin/env node

import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, statSync } from 'fs';
import { resolve, dirname, extname } from 'path';
import { compile, compileToReact, compileToVue, compileBundle } from '../src/index.js';

function printHelp() {
  console.log(`
Arkon — ArkUI-inspired cross-UI compiler

Usage:
  arkon <entry.ats> [options]

Options:
  -o, --out <path>       Output file path (default: stdout)
  -t, --target <target>  Output target: html | react | vue (default: html)
  -c, --component <name> Component name to compile (default: first found)
  -b, --bundle <paths>   Comma-separated source files for multi-component compilation
  -d, --dir <path>       Directory to scan for .ats/.ets files (bundle mode)
  --legacy-parser        Use regex-based parser instead of AST parser
  -h, --help             Show this help
  -v, --version          Show version

Examples:
  arkon src/Button.ats
  arkon src/App.ats -t react -o dist/App.tsx
  arkon src/Page.ats -t vue -o dist/Page.vue
  arkon src/App.ats -c MyComponent -t html
  arkon -b src/Title.ats,src/App.ats -c App -t html -o dist/App.html
  arkon -d src/ -c App -t html -o dist/App.html
`);
}

function parseArgs(rawArgs) {
  const args = rawArgs.slice(2);
  const options = { entry: '', target: 'html', out: '', component: '', bundle: '', dir: '', legacyParser: false };

  for (let i = 0; i < args.length; i++) {
    switch (args[i]) {
      case '-o':
      case '--out':
        options.out = args[++i] || '';
        break;
      case '-t':
      case '--target':
        options.target = args[++i] || 'html';
        break;
      case '-c':
      case '--component':
        options.component = args[++i] || '';
        break;
      case '-b':
      case '--bundle':
        options.bundle = args[++i] || '';
        break;
      case '-d':
      case '--dir':
        options.dir = args[++i] || '';
        break;
      case '--legacy-parser':
        options.legacyParser = true;
        break;
      case '-h':
      case '--help':
        printHelp();
        process.exit(0);
      case '-v':
      case '--version':
        console.log('arkon v0.1.0');
        process.exit(0);
      default:
        if (!args[i].startsWith('-') && !options.entry) {
          options.entry = args[i];
        }
    }
  }

  return options;
}

function collectSourcesFromDir(dirPath: string): { source: string; path: string }[] {
  const sources: { source: string; path: string }[] = [];
  const entries = readdirSync(dirPath);

  for (const entry of entries) {
    const fullPath = resolve(dirPath, entry);
    const stat = statSync(fullPath);

    if (stat.isDirectory()) {
      sources.push(...collectSourcesFromDir(fullPath));
    } else if (extname(entry) === '.ats' || extname(entry) === '.ets') {
      sources.push({ source: readFileSync(fullPath, 'utf-8'), path: fullPath });
    }
  }

  return sources;
}

function main() {
  const options = parseArgs(process.argv);

  const isBundleMode = options.bundle || options.dir;

  if (!options.entry && !isBundleMode) {
    console.error('Error: No entry file specified.');
    printHelp();
    process.exit(1);
  }

  if (isBundleMode) {
    let sources: { source: string; path: string }[] = [];

    if (options.bundle) {
      const filePaths = options.bundle.split(',').map((p: string) => resolve(p.trim()));
      for (const p of filePaths) {
        if (!existsSync(p)) {
          console.error(`Error: File not found: ${p}`);
          process.exit(1);
        }
        sources.push({ source: readFileSync(p, 'utf-8'), path: p });
      }
    }

    if (options.dir) {
      const dirPath = resolve(options.dir);
      if (!existsSync(dirPath)) {
        console.error(`Error: Directory not found: ${dirPath}`);
        process.exit(1);
      }
      sources.push(...collectSourcesFromDir(dirPath));
    }

    const bundleOptions = {
      entry: 'bundle',
      component: options.component || undefined,
      target: options.target as 'html' | 'react' | 'vue',
      legacyParser: options.legacyParser,
    };

    let result;
    try {
      result = compileBundle(sources, bundleOptions);
    } catch (err: any) {
      console.error(`Compile error: ${err.message}`);
      process.exit(1);
    }

    if (result.errors.length > 0) {
      for (const e of result.errors) {
        console.error(`Error: ${e.message}`);
      }
      process.exit(1);
    }

    if (options.out) {
      const outDir = dirname(resolve(options.out));
      if (!existsSync(outDir)) {
        mkdirSync(outDir, { recursive: true });
      }
      writeFileSync(resolve(options.out), result.html, 'utf-8');
      console.log(`OK  ${options.out} (${result.components.length} components)`);
    } else {
      process.stdout.write(result.html);
    }
    return;
  }

  const absPath = resolve(options.entry);
  if (!existsSync(absPath)) {
    console.error(`Error: File not found: ${absPath}`);
    process.exit(1);
  }

  let source;
  try {
    source = readFileSync(absPath, 'utf-8');
  } catch (err) {
    console.error(`Error: Cannot read file: ${absPath}`);
    process.exit(1);
  }

  const compileOptions = { entry: absPath, component: options.component || undefined, legacyParser: options.legacyParser };

  let result;
  try {
    switch (options.target) {
      case 'react':
        result = compileToReact(source, compileOptions);
        break;
      case 'vue':
        result = compileToVue(source, compileOptions);
        break;
      case 'html':
      default:
        result = compile(source, compileOptions);
        break;
    }
  } catch (err: any) {
    console.error(`Compile error: ${err.message}`);
    process.exit(1);
  }

  if (result.errors.length > 0) {
    for (const e of result.errors) {
      console.error(`Error: ${e.message}`);
    }
    process.exit(1);
  }

  if (options.out) {
    const outDir = dirname(resolve(options.out));
    if (!existsSync(outDir)) {
      mkdirSync(outDir, { recursive: true });
    }
    writeFileSync(resolve(options.out), result.html, 'utf-8');
    console.log(`OK  ${options.out}`);
  } else {
    process.stdout.write(result.html);
  }
}

main();