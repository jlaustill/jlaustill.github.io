import type { ILookup, ISignal, TStandard, TStates } from './types';

export type TRawStatus = 'valid' | 'indicator' | 'error' | 'notAvailable' | 'missing';

export interface IDecoded {
  raw: number | null;
  status: TRawStatus;
  value: number | null;
  text: string;
}

const STATUS_TEXT: Record<Exclude<TRawStatus, 'valid'>, string> = {
  indicator: 'Parameter-specific indicator',
  error: 'Error',
  notAvailable: 'Not available',
  missing: 'Not in the data',
};

// "F0 7D 7D", "f07d7d" or "0xF0, 0x7D" -> [0xf0, 0x7d, 0x7d]; null when it is not whole hex bytes.
export function parseHexBytes(input: string): number[] | null {
  const cleaned = input.replace(/0x/gi, '').replace(/[\s,;:-]+/g, ' ').trim();
  if (cleaned === '') return [];
  const groups = cleaned.split(' ');
  const pairs = groups.length === 1 ? groups[0].match(/.{1,2}/g) ?? [] : groups;
  if (pairs.some((pair) => !/^[0-9a-f]{2}$/i.test(pair))) return null;
  return pairs.map((pair) => parseInt(pair, 16));
}

// Little-endian bit field: startBit 0 is the lowest bit of the first byte. Null when the bytes run out.
export function extractBits(bytes: number[], startBit: number, bitLength: number): number | null {
  if (startBit + bitLength > bytes.length * 8) return null;
  let value = 0n;
  for (let bit = 0; bit < bitLength; bit++) {
    const position = startBit + bit;
    if ((bytes[position >> 3] >> (position & 7)) & 1) value |= 1n << BigInt(bit);
  }
  return Number(value);
}

// J1939 reserves the top of a whole-byte field: in its most significant byte 0xFB-0xFD are
// parameter-specific indicators, 0xFE is an error and 0xFF is "not available". NMEA 2000 uses
// the largest value for "no data" and the one below it for "out of range".
export function rawStatus(raw: number, bitLength: number, standard: TStandard, signed = false): TRawStatus {
  if (standard === 'NMEA 2000') {
    if (bitLength < 8) return 'valid';
    const largest = signed ? 2 ** (bitLength - 1) - 1 : 2 ** bitLength - 1;
    if (raw === largest) return 'notAvailable';
    if (raw === largest - 1) return 'error';
    return 'valid';
  }
  if (bitLength % 8 !== 0 || bitLength > 32) return 'valid';
  const topByte = Math.floor(raw / 2 ** (bitLength - 8));
  if (topByte === 0xff) return 'notAvailable';
  if (topByte === 0xfe) return 'error';
  if (topByte >= 0xfb) return 'indicator';
  return 'valid';
}

// The meaning of a raw value in a states table whose keys are codes ("14") or ranges ("1-13").
export function stateFor(states: TStates, raw: number): string | undefined {
  for (const [key, label] of Object.entries(states)) {
    const [from, to = from] = key.split('-').map(Number);
    if (raw >= from && raw <= to) return label;
  }
  return undefined;
}

function toSigned(raw: number, bitLength: number): number {
  return raw >= 2 ** (bitLength - 1) ? raw - 2 ** bitLength : raw;
}

function formatNumber(value: number): string {
  return String(Number(value.toPrecision(12)));
}

function flagsText(flags: TStates, raw: number): string {
  const set = Object.entries(flags)
    .filter(([bit]) => (raw / 2 ** Number(bit)) % 2 >= 1)
    .map(([, name]) => name);
  return set.length > 0 ? set.join(', ') : 'None';
}

export function decodeSignal(signal: ISignal, bytes: number[], standard: TStandard, lookup?: ILookup): IDecoded {
  const { startBit, bitLength } = signal;
  const raw = startBit === undefined || bitLength === undefined ? null : extractBits(bytes, startBit, bitLength);
  if (raw === null || bitLength === undefined) return { raw: null, status: 'missing', value: null, text: STATUS_TEXT.missing };

  const states = signal.states ?? (lookup?.kind === 'states' ? (lookup.values as TStates) : undefined);
  if (lookup?.kind === 'flags') return { raw, status: 'valid', value: raw, text: flagsText(lookup.values as TStates, raw) };
  if (states) {
    const label = stateFor(states, raw);
    return { raw, status: 'valid', value: raw, text: label ?? `Undefined code ${raw}` };
  }

  const status = rawStatus(raw, bitLength, standard, signal.signed);
  if (status !== 'valid') return { raw, status, value: null, text: STATUS_TEXT[status] };
  const number = signal.signed ? toSigned(raw, bitLength) : raw;
  const value = number * (signal.scale ?? 1) + (signal.offset ?? 0);
  const text = signal.unit ? `${formatNumber(value)} ${signal.unit}` : formatNumber(value);
  return { raw, status, value: Number(value.toPrecision(12)), text };
}
