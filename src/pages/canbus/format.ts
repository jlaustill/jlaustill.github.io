import type { IMessage, ISignal } from './types';

export const REPOSITORY_URL = 'https://github.com/jlaustill/jlaustill.github.io';

export function editUrl(message: IMessage): string {
  return `${REPOSITORY_URL}/edit/master/data/canbus/${message.file}`;
}

export function hex(value: number, digits = 4): string {
  return `0x${value.toString(16).toUpperCase().padStart(digits, '0')}`;
}

// startBit 0 -> "1.1": J1939 documents count bytes and bits from 1.
export function bytePosition(startBit: number): string {
  return `${Math.floor(startBit / 8) + 1}.${(startBit % 8) + 1}`;
}

export function lengthText(bitLength: number): string {
  if (bitLength % 8 === 0) return bitLength === 8 ? '1 byte' : `${bitLength / 8} bytes`;
  return bitLength === 1 ? '1 bit' : `${bitLength} bits`;
}

function trim(value: number): string {
  return String(Number(value.toPrecision(12)));
}

export function scalingText(signal: ISignal): string {
  if (signal.states || signal.lookup) return 'Value table';
  if (signal.scale === undefined) return '';
  const unit = signal.unit ? ` ${signal.unit}` : '';
  const offset = signal.offset ? `, offset ${trim(signal.offset)}` : '';
  return `${trim(signal.scale)}${unit}/bit${offset}`;
}

export function rangeText(signal: ISignal): string {
  if (signal.min === undefined || signal.max === undefined) return '';
  return `${trim(signal.min)} to ${trim(signal.max)}${signal.unit ? ` ${signal.unit}` : ''}`;
}

// Stable key for a message in the URL: PGN, plus canboat's id when NMEA variants share a PGN.
export function messageKey(message: IMessage): string {
  return message.id ? `${message.pgn}:${message.id}` : String(message.pgn);
}
