import { describe, expect, it } from 'vitest';
import { parseQuery, pgnFromCanId, searchMessages } from './search';
import type { IMessage } from './types';

const message = (pgn: number, name: string, extra: Partial<IMessage> = {}): IMessage => ({
  file: `j1939/${pgn}.json`,
  pgn,
  name,
  standards: ['J1939'],
  layout: 'known',
  signals: [],
  ...extra,
});

const messages: IMessage[] = [
  message(61444, 'Electronic Engine Controller 1', {
    acronym: 'EEC1',
    signals: [{ spn: 190, name: 'Engine Speed' }, { spn: 513, name: 'Actual Engine - Percent Torque' }],
  }),
  message(65262, 'Engine Temperature 1', { acronym: 'ET1', signals: [{ spn: 110, name: 'Engine Coolant Temperature' }] }),
  message(65263, 'Engine Fluid Level/Pressure 1', { acronym: 'EFL/P1', signals: [{ spn: 100, name: 'Engine Oil Pressure' }] }),
  message(127488, 'Engine Parameters, Rapid Update', {
    file: 'nmea2000/127488-engine-parameters-rapid-update.json',
    standards: ['NMEA 2000'],
    signals: [{ name: 'Speed' }],
  }),
  message(190, 'Example Low PGN'),
];

const pgns = (query: string, standards?: string[]) => searchMessages(messages, query, standards).map((r) => r.message.pgn);

describe('pgnFromCanId', () => {
  it('drops the priority and source address', () => {
    expect(pgnFromCanId(0x18feee00)).toBe(65262);
    expect(pgnFromCanId(0x0cf00400)).toBe(61444);
  });

  it('drops the destination address of a PDU1 (peer-to-peer) PGN', () => {
    expect(pgnFromCanId(0x18ea0021)).toBe(0xea00);
  });
});

describe('parseQuery', () => {
  it('reads decimal numbers, hex numbers and 29-bit CAN IDs', () => {
    expect(parseQuery('65262')).toEqual({ kind: 'number', numbers: [65262] });
    expect(parseQuery('0xFEEE')).toEqual({ kind: 'number', numbers: [65262] });
    expect(parseQuery('feee')).toEqual({ kind: 'number', numbers: [65262], words: ['feee'] });
    expect(parseQuery('18FEEE00')).toEqual({ kind: 'number', numbers: [65262], words: ['18feee00'] });
  });

  it('also searches unprefixed hex as a word, since acronyms like EEC1 are valid hex', () => {
    expect(parseQuery('EEC1')).toEqual({ kind: 'number', numbers: [0xeec1], words: ['eec1'] });
  });

  it('treats everything else as words', () => {
    expect(parseQuery('  Engine   speed ')).toEqual({ kind: 'text', words: ['engine', 'speed'] });
    expect(parseQuery('')).toEqual({ kind: 'all' });
  });
});

describe('searchMessages', () => {
  it('finds a PGN by decimal, hex or CAN ID', () => {
    expect(pgns('65262')).toEqual([65262]);
    expect(pgns('FEEE')).toEqual([65262]);
    expect(pgns('18FEEE00')).toEqual([65262]);
  });

  it('lists a PGN match before messages carrying that SPN', () => {
    expect(pgns('190')).toEqual([190, 61444]);
  });

  it('returns the matching signal for an SPN search', () => {
    const [result] = searchMessages(messages, '110');
    expect(result.message.pgn).toBe(65262);
    expect(result.signal?.name).toBe('Engine Coolant Temperature');
  });

  it('matches every word against names, acronyms and signal names', () => {
    expect(pgns('coolant')).toEqual([65262]);
    expect(pgns('engine oil')).toEqual([65263]);
    expect(pgns('engine nothing')).toEqual([]);
  });

  it('ranks acronym and message-name matches above signal-name matches', () => {
    expect(pgns('eec1')).toEqual([61444]);
    expect(pgns('speed')).toEqual([127488, 61444]); // 127488 has a signal named exactly "Speed"
    expect(pgns('engine')).toEqual([61444, 65262, 65263, 127488]);
  });

  it('ranks a signal named exactly like the query above partial title matches', () => {
    const withTitleMatch = [...messages, message(65207, 'Engine Speed/Load Factor Information', { acronym: 'LF' })];
    expect(searchMessages(withTitleMatch, 'engine speed').map((r) => r.message.pgn)).toEqual([61444, 65207, 127488]);
  });

  it('filters by standard', () => {
    expect(pgns('engine', ['NMEA 2000'])).toEqual([127488]);
  });
});
