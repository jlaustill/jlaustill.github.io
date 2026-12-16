import type { IMessage, ISignal } from './types';

export type TQuery =
  | { kind: 'all' }
  | { kind: 'number'; numbers: number[]; words?: string[] } // words: hex that may also be a name, like EEC1
  | { kind: 'text'; words: string[] };

export interface ISearchResult {
  message: IMessage;
  signal?: ISignal; // the signal that matched, for SPN and signal-name matches
}

// 29-bit CAN ID -> PGN: drop the 3 priority bits and the source address. PDU1 PGNs
// (PDU format below 240) carry a destination address in the low byte, which is not part of the PGN.
export function pgnFromCanId(canId: number): number {
  const pgn = (canId >>> 8) & 0x3ffff;
  const pduFormat = (pgn >> 8) & 0xff;
  return pduFormat < 240 ? pgn & 0x3ff00 : pgn;
}

export function parseQuery(input: string): TQuery {
  const text = input.trim();
  if (text === '') return { kind: 'all' };
  if (/^\d+$/.test(text)) return { kind: 'number', numbers: [Number(text)] };
  const hex = /^(?:0x)?([0-9a-f]+)$/i.exec(text);
  if (hex && (text.toLowerCase().startsWith('0x') || /[a-f]/i.test(hex[1]))) {
    const value = parseInt(hex[1], 16);
    const numbers = [hex[1].length === 8 ? pgnFromCanId(value) : value];
    return text.toLowerCase().startsWith('0x') ? { kind: 'number', numbers } : { kind: 'number', numbers, words: [text.toLowerCase()] };
  }
  return { kind: 'text', words: text.toLowerCase().split(/\s+/) };
}

function matchNumber(message: IMessage, numbers: number[]): { rank: number; signal?: ISignal } | null {
  if (numbers.includes(message.pgn)) return { rank: 0 };
  const signal = message.signals?.find((s) => s.spn !== undefined && numbers.includes(s.spn));
  return signal ? { rank: 1, signal } : null;
}

// Ranks: 0 acronym is the query, 1 a signal is named exactly the query, 2 the title has every
// word, 3 a signal (with the title) has every word.
function matchText(message: IMessage, words: string[]): { rank: number; signal?: ISignal } | null {
  const title = `${message.acronym ?? ''} ${message.name}`.toLowerCase();
  if (message.acronym && words.length === 1 && message.acronym.toLowerCase() === words[0]) return { rank: 0 };
  const phrase = words.join(' ');
  const exact = message.signals?.find((s) => s.name.toLowerCase() === phrase);
  if (exact) return { rank: 1, signal: exact };
  if (words.every((word) => title.includes(word))) return { rank: 2 };
  const signal = message.signals?.find((s) => {
    const haystack = `${title} ${s.name}`.toLowerCase();
    return words.every((word) => haystack.includes(word));
  });
  return signal ? { rank: 3, signal } : null;
}

export function searchMessages(messages: IMessage[], input: string, standards?: string[]): ISearchResult[] {
  const query = parseQuery(input);
  const allowed = standards && standards.length > 0 ? messages.filter((m) => m.standards.some((s) => standards.includes(s))) : messages;
  if (query.kind === 'all') return allowed.map((message) => ({ message }));

  const ranked: { rank: number; result: ISearchResult }[] = [];
  for (const message of allowed) {
    let match: { rank: number; signal?: ISignal } | null;
    if (query.kind === 'text') {
      match = matchText(message, query.words);
    } else {
      match = matchNumber(message, query.numbers);
      const byText = !match && query.words ? matchText(message, query.words) : null;
      if (byText) match = { ...byText, rank: byText.rank + 2 }; // after PGN (0) and SPN (1) matches
    }
    if (match) ranked.push({ rank: match.rank, result: { message, signal: match.signal } });
  }
  // Array.prototype.sort is stable, so equal ranks keep the data's PGN order.
  return ranked.sort((a, b) => a.rank - b.rank).map((entry) => entry.result);
}
