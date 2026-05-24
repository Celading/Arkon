import { readFileSync, readdirSync, existsSync, mkdirSync, writeFileSync } from 'fs';
import { resolve, dirname, basename } from 'path';
import { fileURLToPath } from 'url';
import { compile } from '../index.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const fixturesDir = resolve(__dirname, '../../fixtures/ark-like');
const goldenDir = resolve(__dirname, '../../fixtures/golden');

function ensureDir(dir: string): void {
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
  }
}

function collectFixtures(): string[] {
  const fixtures: string[] = [];
  
  const basicDir = resolve(fixturesDir, 'basic');
  if (existsSync(basicDir)) {
    readdirSync(basicDir)
      .filter((f) => f.endsWith('.ats'))
      .forEach((f) => fixtures.push(resolve(basicDir, f)));
  }
  
  const componentsDir = resolve(fixturesDir, 'components');
  if (existsSync(componentsDir)) {
    readdirSync(componentsDir)
      .filter((f) => f.endsWith('.ats'))
      .forEach((f) => fixtures.push(resolve(componentsDir, f)));
  }
  
  return fixtures;
}

function updateGolden(fixturePath: string): void {
  const name = basename(fixturePath, '.ats');
  const category = basename(dirname(fixturePath));
  const goldenCategoryDir = resolve(goldenDir, category);
  ensureDir(goldenCategoryDir);
  
  const source = readFileSync(fixturePath, 'utf-8');
  const result = compile(source, { entry: `${name}.ats` });
  
  const irPath = resolve(goldenCategoryDir, `${name}.ir.json`);
  const htmlPath = resolve(goldenCategoryDir, `${name}.html`);
  
  writeFileSync(irPath, JSON.stringify(result.component, null, 2));
  writeFileSync(htmlPath, result.html);
  
  console.log(`Updated golden for ${category}/${name}`);
}

function runGoldenTest(fixturePath: string): void {
  const name = basename(fixturePath, '.ats');
  const category = basename(dirname(fixturePath));
  const goldenCategoryDir = resolve(goldenDir, category);
  
  const irPath = resolve(goldenCategoryDir, `${name}.ir.json`);
  const htmlPath = resolve(goldenCategoryDir, `${name}.html`);
  
  const source = readFileSync(fixturePath, 'utf-8');
  const result = compile(source, { entry: `${name}.ats` });
  
  if (existsSync(irPath)) {
    const expectedIR = JSON.parse(readFileSync(irPath, 'utf-8'));
    expect(result.component).toEqual(expectedIR);
  }
  
  if (existsSync(htmlPath)) {
    const expectedHTML = readFileSync(htmlPath, 'utf-8');
    expect(result.html).toBe(expectedHTML);
  }
}

export { collectFixtures, updateGolden, runGoldenTest, ensureDir };
