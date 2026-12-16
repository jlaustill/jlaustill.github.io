// Shapes of public/data/canbus.json, built from data/canbus by scripts/canbus/build.mjs.
// data/canbus/schema/message.schema.json is the authority for these fields.

export type TStandard = 'J1939' | 'ISOBUS' | 'NMEA 2000' | 'Other';
export type TLayout = 'known' | 'unknown' | 'multiplexed';
export type TStates = Record<string, string>;

export interface ISignal {
  spn?: number;
  name: string;
  startBit?: number;
  bitLength?: number;
  kind?: string;
  scale?: number;
  offset?: number;
  unit?: string;
  signed?: boolean;
  min?: number;
  max?: number;
  states?: TStates;
  lookup?: string;
  lookupDependsOn?: string;
  match?: number;
  matchLabel?: string | number;
  description?: string;
  note?: string;
  verify?: string;
}

export interface IRepeatingFields {
  startField: number;
  size: number;
  countField?: number;
}

export interface IMessage {
  file: string;
  pgn: number;
  id?: string;
  name: string;
  acronym?: string;
  standards: TStandard[];
  definedIn?: string;
  priority?: number;
  lengthBytes?: number | 'variable';
  rate?: string;
  rateMs?: number;
  transport?: string;
  complete?: boolean;
  missing?: string[];
  fallback?: boolean;
  layout: TLayout;
  explanation?: string;
  note?: string;
  repeatingFields?: IRepeatingFields[];
  signals?: ISignal[];
}

export interface ILookup {
  name: string;
  kind: 'states' | 'flags' | 'indirect';
  values: Record<string, string | TStates>;
}

export interface ICanbusData {
  messages: IMessage[];
  lookups: Record<string, ILookup>;
}
