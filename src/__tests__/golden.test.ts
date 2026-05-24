import { collectFixtures, runGoldenTest, updateGolden, ensureDir } from './golden.js';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const goldenDir = resolve(__dirname, '../../fixtures/golden');

const UPDATE = process.env.UPDATE_GOLDEN === 'true';

describe('Golden Tests', () => {
  const fixtures = collectFixtures();
  
  if (UPDATE) {
    beforeAll(() => {
      ensureDir(goldenDir);
    });
    
    fixtures.forEach((fixture) => {
      const name = fixture.split('/').pop();
      it(`updates golden for ${name}`, () => {
        updateGolden(fixture);
      });
    });
  } else {
    fixtures.forEach((fixture) => {
      const name = fixture.split('/').pop();
      const category = fixture.split('/').slice(-2, -1)[0];
      
      it(`compiles ${category}/${name} to match golden`, () => {
        runGoldenTest(fixture);
      });
    });
  }
});
