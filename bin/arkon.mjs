#!/usr/bin/env node

import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import { resolve, dirname, extname } from 'path';
import { fileURLToPath } from 'url';
import { compile, compileToReact, compileToVue } from '../dist/index.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

function printHelp() {
  console.log(`
Arkon — ArkUI-inspired cross-UI compiler

Usage:
  arkon <entry.ats> [options]

Options:
  -o, --out <path>       Output file path (default: stdout)
  -t, --target <target>  Output target: html | react | vue (default: html)
  -c, --component <name> Component name to compile (default: first found)
  -h, --help             Show this help
  -v, --version          Show version

Examples:
  arkon src/Button.ats
  arkon src/App.ats -t react -o dist/App.tsx
  arkon src/Page.ats -t vue -o dist/Page.vue
  arkon src/App.ats -c MyComponent -t html
`);
}

function parseArgs(rawArgs) {
  const args = rawArgs.slice(2);
  const options = { entry: '', target: 'html', out: '', component: '' };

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

function main() {
  const options = parseArgs(process.argv);

  if (!options.entry) {
    console.error('Error: No entry file specified.');
    printHelp();
    process.exit(1);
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

  const compileOptions = { entry: absPath, component: options.component || undefined };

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
  } catch (err) {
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