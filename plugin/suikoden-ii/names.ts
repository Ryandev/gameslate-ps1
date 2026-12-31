/*! Derived from retro-save-docs (CC0-1.0) */
import type { Suikoden2Gift } from './ways.js';

/*
 * What the disc calls each thing that can be carried. They are in seven tables, one for each kind, and in letters of
 * the game's own. The names are read from the player's disc as the maps are built.
 */
export const SUIKODEN2_THINGS = [
    { file: 'DOGU', bytes: 64 }, { file: 'BOGU', bytes: 76 }, { file: 'EMBL', bytes: 62 }, { file: 'FOOD', bytes: 56 },
    { file: 'TRADE', bytes: 56 }, { file: 'EX_ITEM', bytes: 56 }, { file: 'DISH', bytes: 64 },
] as const;
export const suikoden2ThingsPath = (file: string): string => `CDROM/280_GAME/${file}.BIN`;

const LETTERS: ReadonlyMap<number, string> = new Map([
    ...[...' abcdefghijklmnopqrstuvwxyz'].map((letter, i): [number, string] => [0x10 + i, letter]),
    ...[...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map((letter, i): [number, string] => [0x3b + i, letter]),
    ...[...'0123456789'].map((letter, i): [number, string] => [0x98 + i, letter]),
    [0x64, '&'], [0x65, ','], [0x66, '.'], [0x67, '!'], [0x68, '?'], [0x6c, '-'], [0x95, '#'], [0xa6, '’'],
]);
/** Little pictures before a name: they say its kind again. */
const PICTURES: ReadonlySet<number> = new Set([0xa7, 0xa8]);

/** A name in the game's letters; null for a row that has none, or another alphabet's. */
export function suikoden2Text(bytes: Uint8Array): string | null {
    const end = bytes.indexOf(0);
    const letters = [...(end < 0 ? bytes : bytes.subarray(0, end))].filter(byte => !PICTURES.has(byte)).map(byte => LETTERS.get(byte));
    const text = letters.join('').trim();
    return letters.includes(undefined) || text === '' ? null : text;
}

const [NAME_BYTES, HIGHEST] = [24, 256];
/** The names of one kind of thing, by their number; nought is nothing. */
export const suikoden2Names = (table: Uint8Array, bytes: number): (string | null)[] =>
    Array.from({ length: Math.min(HIGHEST, Math.floor(table.length / bytes)) }, (_, i) => suikoden2Text(table.subarray(i * bytes, i * bytes + Math.min(bytes, NAME_BYTES))));

export type Suikoden2ThingNames = readonly (readonly (string | null)[])[];
const nameOf = (gift: Suikoden2Gift, names: Suikoden2ThingNames): string => ('potch' in gift ? `${gift.potch} potch` : (names[gift.kind]?.[gift.item] ?? 'something'));
export const suikoden2Contents = (gifts: readonly Suikoden2Gift[], names: Suikoden2ThingNames): string => gifts.map(gift => nameOf(gift, names)).join(' and ');
