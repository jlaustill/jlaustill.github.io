// Checks for the CAN reference data in data/canbus. Each check returns a list of
// human-readable problems; an empty list means the data passes.
import Ajv from 'ajv';

export const LOOKUP_DIR = 'nmea2000/lookups/';

export function isLookupPath(path) {
  return path.startsWith(LOOKUP_DIR);
}

export function slug(text) {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

export function makeSchemaCheck(messageSchema, lookupSchema) {
  const ajv = new Ajv({ allErrors: true, allowUnionTypes: true });
  const validateMessage = ajv.compile(messageSchema);
  const validateLookup = ajv.compile(lookupSchema);
  return function checkSchema({ path, data }) {
    const validate = isLookupPath(path) ? validateLookup : validateMessage;
    if (validate(data)) return [];
    return validate.errors.map((error) => `${path}: ${error.instancePath || '(top)'} ${error.message}`);
  };
}

export function checkFileName({ path, data }) {
  if (isLookupPath(path)) {
    return path === `${LOOKUP_DIR}${data.name}.json` ? [] : [`${path}: file name must be ${data.name}.json`];
  }
  const expected = path.startsWith('nmea2000/')
    ? `nmea2000/${data.pgn}-${slug(data.name)}.json`
    : `${path.split('/')[0]}/${data.pgn}.json`;
  return path === expected ? [] : [`${path}: file name must be ${expected}`];
}

const MAX_BITS = 1785 * 8; // largest J1939 transport-protocol message

// A `verify` warning that is about position exempts a signal from the layout check; other
// warnings (a missing value table, a suspicious maximum) do not.
const LAYOUT_WARNING = /shares bits|extends past|position or length/i;

// Signals with a position must fit in the message and must not share bits, unless
// the message is multiplexed or the signal already carries a layout warning.
export function checkLayout({ path, data }) {
  if (isLookupPath(path) || data.layout !== 'known') return [];
  const problems = [];
  const lengthBits = Number.isInteger(data.lengthBytes) ? data.lengthBytes * 8 : MAX_BITS;
  const owner = new Map();
  for (const signal of data.signals ?? []) {
    if (signal.startBit === undefined || signal.bitLength === undefined || LAYOUT_WARNING.test(signal.verify ?? '')) continue;
    const label = signal.spn ?? signal.name;
    const end = signal.startBit + signal.bitLength;
    if (end > lengthBits) problems.push(`${path}: ${label} ends at bit ${end}, past the message's ${lengthBits} bits`);
    for (let bit = signal.startBit; bit < Math.min(end, lengthBits); bit++) {
      if (owner.has(bit)) {
        problems.push(`${path}: ${label} shares bit ${bit} with ${owner.get(bit)}`);
        break;
      }
      owner.set(bit, label);
    }
  }
  return problems;
}

// [key, from, to] for each state key, in ascending order of `from`.
export function stateRanges(states) {
  return Object.keys(states)
    .map((key) => {
      const [from, to = from] = key.split('-').map(Number);
      return [key, from, to];
    })
    .sort((a, b) => a[1] - b[1]);
}

export function checkStates({ path, data }) {
  const problems = [];
  for (const signal of data.signals ?? []) {
    if (!signal.states || signal.verify) continue;
    const label = signal.spn ?? signal.name;
    const limit = signal.bitLength ? 2 ** signal.bitLength - 1 : Infinity;
    let previousEnd = -1;
    // JavaScript lists integer-like keys first, so order the keys by their start value.
    for (const [key, from, to] of stateRanges(signal.states)) {
      if (to < from) problems.push(`${path}: ${label} state "${key}" runs backwards`);
      if (to > limit) problems.push(`${path}: ${label} state "${key}" does not fit in ${signal.bitLength} bits`);
      if (from <= previousEnd) problems.push(`${path}: ${label} state "${key}" overlaps or is out of order`);
      previousEnd = to;
    }
  }
  return problems;
}

// Checks that need every file: shared lookups exist, and no PGN is defined twice.
export function checkAcrossFiles(files) {
  const problems = [];
  const lookups = new Set(files.filter((f) => isLookupPath(f.path)).map((f) => f.data.name));
  const seen = new Map();
  for (const { path, data } of files) {
    if (isLookupPath(path)) continue;
    for (const signal of data.signals ?? []) {
      if (signal.lookup && !lookups.has(signal.lookup)) {
        problems.push(`${path}: ${signal.name} uses lookup ${signal.lookup}, which has no file in ${LOOKUP_DIR}`);
      }
    }
    const key = path.startsWith('nmea2000/') ? `nmea2000:${data.pgn}:${data.id}` : `pgn:${data.pgn}`;
    if (seen.has(key)) problems.push(`${path}: PGN ${data.pgn} is already defined in ${seen.get(key)}`);
    seen.set(key, path);
  }
  return problems;
}

export function checkAll(files, checkSchema) {
  const perFile = [checkSchema, checkFileName, checkLayout, checkStates];
  return [...files.flatMap((file) => perFile.flatMap((check) => check(file))), ...checkAcrossFiles(files)];
}

// The bundle the viewer loads: every message, and the lookups by name.
export function bundle(files) {
  const strip = ({ $schema: _schema, ...rest }) => rest;
  const messages = files.filter((f) => !isLookupPath(f.path)).map((f) => ({ file: f.path, ...strip(f.data) }));
  const lookups = Object.fromEntries(
    files.filter((f) => isLookupPath(f.path)).map((f) => [f.data.name, strip(f.data)]),
  );
  messages.sort((a, b) => a.pgn - b.pgn || a.file.localeCompare(b.file));
  return { messages, lookups };
}
