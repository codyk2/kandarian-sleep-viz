// Standalone verifier for processSleepData.js.
// Reads the CSV from disk (the module uses fetch('/cmu-sleep.csv') which assumes
// a browser/dev-server context), then replicates the transformation by calling
// the module's loadAndProcessData via a fetch polyfill backed by fs.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const csvPath = resolve(__dirname, '..', 'public', 'cmu-sleep.csv');
const csvText = readFileSync(csvPath, 'utf8');

// Polyfill global fetch to return the CSV text for the '/cmu-sleep.csv' URL.
globalThis.fetch = async (url) => {
  if (typeof url === 'string' && url.endsWith('/cmu-sleep.csv')) {
    return {
      ok: true,
      status: 200,
      text: async () => csvText,
    };
  }
  throw new Error(`Unexpected fetch URL: ${url}`);
};

const { loadAndProcessData } = await import('../src/data/processSleepData.js');
const { students, stats } = await loadAndProcessData();

console.log('stats:', JSON.stringify(stats, null, 2));
console.log('students.length:', students.length);
console.log('first 2 students:', JSON.stringify(students.slice(0, 2), null, 2));

if (!(students.length > 600)) {
  console.error('FAIL: expected students.length > 600, got', students.length);
  process.exit(1);
}
console.log('PASS');
