// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  bundle,
  checkAcrossFiles,
  checkFileName,
  checkLayout,
  checkStates,
  makeSchemaCheck,
  slug,
  stateRanges,
} from './checks.mjs';

const schema = (name) => JSON.parse(readFileSync(new URL(`../../data/canbus/schema/${name}.schema.json`, import.meta.url)));
const checkSchema = makeSchemaCheck(schema('message'), schema('lookup'));

const message = (overrides = {}) => ({
  pgn: 61444,
  name: 'Example Engine Message',
  standards: ['J1939'],
  layout: 'known',
  lengthBytes: 8,
  signals: [
    { spn: 1, name: 'First', startBit: 0, bitLength: 8 },
    { spn: 2, name: 'Second', startBit: 8, bitLength: 16 },
  ],
  ...overrides,
});

describe('slug', () => {
  it('lowercases and joins words with single dashes', () => {
    expect(slug('AIS: Single Slot (Deprecated)')).toBe('ais-single-slot-deprecated');
  });
});

describe('checkSchema', () => {
  it('accepts a valid message', () => {
    expect(checkSchema({ path: 'j1939/61444.json', data: message() })).toEqual([]);
  });

  it('rejects unknown fields and out-of-range priorities', () => {
    const problems = checkSchema({ path: 'j1939/61444.json', data: message({ priority: 8, colour: 'red' }) });
    expect(problems.join('\n')).toMatch(/priority must be <= 7/);
    expect(problems.join('\n')).toMatch(/must NOT have additional properties/);
  });

  it('validates lookups with the lookup schema', () => {
    const lookup = { name: 'YES_NO', kind: 'states', values: { 0: 'No', 1: 'Yes' } };
    expect(checkSchema({ path: 'nmea2000/lookups/YES_NO.json', data: lookup })).toEqual([]);
    expect(checkSchema({ path: 'nmea2000/lookups/YES_NO.json', data: { ...lookup, kind: 'other' } })).not.toEqual([]);
  });
});

describe('checkFileName', () => {
  it('names J1939 files by PGN and NMEA files by PGN and name', () => {
    expect(checkFileName({ path: 'j1939/61444.json', data: message() })).toEqual([]);
    expect(checkFileName({ path: 'nmea2000/127488-engine-rapid.json', data: message({ pgn: 127488, name: 'Engine Rapid' }) })).toEqual([]);
  });

  it('reports the expected name when it differs', () => {
    expect(checkFileName({ path: 'j1939/1.json', data: message() })).toEqual(['j1939/1.json: file name must be j1939/61444.json']);
  });
});

describe('checkLayout', () => {
  it('reports a signal that runs past the end of the message', () => {
    const data = message({ signals: [{ spn: 9, name: 'Too long', startBit: 56, bitLength: 16 }] });
    expect(checkLayout({ path: 'j1939/61444.json', data })).toEqual(['j1939/61444.json: 9 ends at bit 72, past the message\'s 64 bits']);
  });

  it('reports overlapping signals', () => {
    const data = message({ signals: [{ spn: 1, name: 'A', startBit: 0, bitLength: 8 }, { spn: 2, name: 'B', startBit: 4, bitLength: 8 }] });
    expect(checkLayout({ path: 'j1939/61444.json', data })).toEqual(['j1939/61444.json: 2 shares bit 4 with 1']);
  });

  it('still checks a signal whose warning is not about its position', () => {
    const data = message({ signals: [{ spn: 1, name: 'A', startBit: 0, bitLength: 8 }, { spn: 2, name: 'B', startBit: 0, bitLength: 8, verify: 'a value table is expected but was not found' }] });
    expect(checkLayout({ path: 'j1939/61444.json', data })).toEqual(['j1939/61444.json: 2 shares bit 0 with 1']);
  });

  it('skips multiplexed messages and signals that already carry a layout warning', () => {
    const overlapping = [{ spn: 1, name: 'A', startBit: 0, bitLength: 8 }, { spn: 2, name: 'B', startBit: 0, bitLength: 8, verify: 'shares bits' }];
    expect(checkLayout({ path: 'j1939/61444.json', data: message({ signals: overlapping }) })).toEqual([]);
    expect(checkLayout({ path: 'j1939/61444.json', data: message({ layout: 'multiplexed', signals: overlapping.map(({ verify: _verify, ...s }) => s) }) })).toEqual([]);
  });
});

describe('stateRanges and checkStates', () => {
  it('orders keys by start value, whatever order JavaScript lists them in', () => {
    // JavaScript lists "14" and "15" before "4-13" no matter how the JSON file orders them.
    const states = JSON.parse('{"0": "Off", "1": "On", "4-13": "Reserved", "14": "Error", "15": "Not available"}');
    expect(Object.keys(states)).toEqual(['0', '1', '14', '15', '4-13']);
    expect(stateRanges(states).map(([key]) => key)).toEqual(['0', '1', '4-13', '14', '15']);
    const data = message({ signals: [{ spn: 3, name: 'Mode', bitLength: 4, states }] });
    expect(checkStates({ path: 'j1939/61444.json', data })).toEqual([]);
  });

  it('reports overlapping ranges and codes wider than the field', () => {
    const data = message({ signals: [{ spn: 3, name: 'Mode', bitLength: 2, states: { 0: 'Off', '0-1': 'Low', 4: 'Too big' } }] });
    const problems = checkStates({ path: 'j1939/61444.json', data });
    expect(problems).toContain('j1939/61444.json: 3 state "0-1" overlaps or is out of order');
    expect(problems).toContain('j1939/61444.json: 3 state "4" does not fit in 2 bits');
  });
});

describe('checkAcrossFiles', () => {
  it('reports a missing lookup and a PGN defined twice', () => {
    const files = [
      { path: 'j1939/61444.json', data: message() },
      { path: 'isobus/61444.json', data: message() },
      { path: 'nmea2000/127488-engine.json', data: message({ pgn: 127488, id: 'engine', signals: [{ name: 'Instance', lookup: 'ENGINE_INSTANCE' }] }) },
    ];
    expect(checkAcrossFiles(files)).toEqual([
      'isobus/61444.json: PGN 61444 is already defined in j1939/61444.json',
      'nmea2000/127488-engine.json: Instance uses lookup ENGINE_INSTANCE, which has no file in nmea2000/lookups/',
    ]);
  });

  it('allows NMEA variants that share a PGN but have different ids', () => {
    const files = ['a', 'b'].map((id) => ({ path: `nmea2000/130820-${id}.json`, data: message({ pgn: 130820, id }) }));
    expect(checkAcrossFiles(files)).toEqual([]);
  });
});

describe('bundle', () => {
  it('drops $schema, keeps the file path, sorts by PGN and keys lookups by name', () => {
    const files = [
      { path: 'nmea2000/lookups/YES_NO.json', data: { $schema: 'x', name: 'YES_NO', kind: 'states', values: { 0: 'No' } } },
      { path: 'j1939/65262.json', data: { $schema: 'x', ...message({ pgn: 65262 }) } },
      { path: 'j1939/61444.json', data: { $schema: 'x', ...message() } },
    ];
    const result = bundle(files);
    expect(result.messages.map((m) => m.file)).toEqual(['j1939/61444.json', 'j1939/65262.json']);
    expect(result.messages[0]).not.toHaveProperty('$schema');
    expect(result.lookups).toEqual({ YES_NO: { name: 'YES_NO', kind: 'states', values: { 0: 'No' } } });
  });
});
