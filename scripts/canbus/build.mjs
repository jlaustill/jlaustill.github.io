// Validate data/canbus and write the bundle the CAN reference page loads.
// Usage: node scripts/canbus/build.mjs [--check]   (--check validates without writing)
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bundle, checkAll, makeSchemaCheck } from './checks.mjs';

const rootDir = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const dataDir = join(rootDir, 'data', 'canbus');
const outFile = join(rootDir, 'public', 'data', 'canbus.json');

function readJson(path) {
  try {
    return JSON.parse(readFileSync(path, 'utf-8'));
  } catch (error) {
    throw new Error(`${relative(rootDir, path)}: not valid JSON (${error.message})`);
  }
}

function dataFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === 'schema' ? [] : dataFiles(path);
    return entry.name.endsWith('.json') ? [path] : [];
  });
}

const files = dataFiles(dataDir).map((path) => ({
  path: relative(dataDir, path).split(sep).join('/'),
  data: readJson(path),
}));
const checkSchema = makeSchemaCheck(
  readJson(join(dataDir, 'schema', 'message.schema.json')),
  readJson(join(dataDir, 'schema', 'lookup.schema.json')),
);
const problems = checkAll(files, checkSchema);
if (problems.length > 0) {
  console.error(problems.join('\n'));
  console.error(`\n${problems.length} problem(s) in data/canbus`);
  process.exit(1);
}

if (process.argv.includes('--check')) {
  console.log(`data/canbus: ${files.length} files pass`);
} else {
  mkdirSync(dirname(outFile), { recursive: true });
  writeFileSync(outFile, JSON.stringify(bundle(files)));
  console.log(`data/canbus: ${files.length} files pass; wrote ${relative(rootDir, outFile)}`);
}
