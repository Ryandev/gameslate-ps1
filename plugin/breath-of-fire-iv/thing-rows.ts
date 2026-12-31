import { guard, guardNotNull } from '@mabelguide/sdk';
import { BOF4_HELD_LISTS, BOF4_NAMES, BOF4_PEOPLE, type Bof4HeldList } from './names.js';
import type { Bof4Program } from './program.js';
import type { Bof4Names } from './treasure.js';

/*
 * What the game has written down of each thing: its sign, its price, who can wear it, and its own words for what it does.
 * The tables and what their numbers do were read off the program; who can wear a thing is documented by bof4-recomp. All
 * of it is read on the player's PC, never committed.
 */
interface Table {
    readonly at: number;
    readonly bytes: number;
    readonly words: number;
    readonly price: number;
    readonly power?: number;
    readonly weight?: number;
}
/** In the order of the lists of what is held. What the story gives has no table. */
const TABLES: readonly Table[] = [
    { at: 0x80199d9c, bytes: 8, words: 4, price: 6 },
    { at: 0x8019a154, bytes: 14, words: 10, price: 12, power: 8, weight: 6 },
    { at: 0x8019a624, bytes: 12, words: 8, price: 10, power: 6, weight: 5 },
    { at: 0x8019a96c, bytes: 12, words: 8, price: 10, power: 6, weight: 5 },
];
const [ITEMS, WEAPONS, ARMOR, OTHER] = [0, 1, 2, 3];
const [KIND, WEARERS] = [2, 4];
/** Which sign each kind of weapon has, and which line names each element. */
const [WEAPON_SIGNS, ELEMENT_LINES] = [0x8019bba8, 0x8019bb80];
const [FIRST_ARMOR_SIGN, FIRST_OTHER_SIGN, ELEMENTS] = [6, 9, 0x11];

const LISTS = BOF4_HELD_LISTS.slice(0, TABLES.length);
export interface Bof4ThingId {
    readonly list: number;
    readonly item: number;
    /** As the catalogue calls it. */
    readonly id: string;
    readonly name: string;
    readonly kind: Bof4HeldList;
}
/** All that has a name, a sign and words of its own. */
export const BOF4_THINGS: readonly Bof4ThingId[] = LISTS.flatMap((kind, list) => BOF4_NAMES[kind].flatMap((name, item) => (item === 0 || name === '' ? [] : [{ list, item, id: `${kind}_${item}`, name, kind }])));

type Which = Pick<Bof4ThingId, 'list' | 'item'>;
function rowOf({ list, item }: Which): { table: Table; at: number } {
    const table = TABLES[list];
    guardNotNull(table, () => `list ${list} has no table`);
    return { table, at: table.at + item * table.bytes };
}
export const bof4PriceOf = (game: Bof4Program, thing: Which): number => {
    const { table, at } = rowOf(thing);
    return game.u16(at + table.price);
};
/** Everyone who can wear it; for a thing that isn't worn, nobody. */
export function bof4WearersOf(game: Bof4Program, thing: Which): string[] {
    if (thing.list === ITEMS) return [];
    const bits = game.u8(rowOf(thing).at + WEARERS);
    return BOF4_PEOPLE.filter((_, who) => ((bits >> who) & 1) !== 0);
}
/** The number of its sign on the sheet, and whether it is drawn in the colours of what is worn. */
export function bof4SignOf(game: Bof4Program, thing: Which): { readonly sign: number; readonly isWorn: boolean } {
    const kind = game.u8(rowOf(thing).at + KIND) >> 4;
    const sign = { [ITEMS]: kind, [WEAPONS]: game.u8(WEAPON_SIGNS + kind), [ARMOR]: FIRST_ARMOR_SIGN + kind, [OTHER]: FIRST_OTHER_SIGN + kind }[thing.list];
    guardNotNull(sign, () => `list ${thing.list} has no signs`);
    return { sign, isWorn: thing.list !== ITEMS };
}

/** The menu's lines: the part of its file they are in, and where a thing's own number says which one is meant. */
export const BOF4_LINES = { path: 'BIN/SYSTEM/CAMP.EMI', to: 0x80017000 } as const;
const LINE = 0x3fff;
/** What stands in a line for something else, each followed by what. */
const CODE = { end: 0, newLine: 1, person: 4, colour: 5, plain: 6, value: 7, named: 9, line: 0x19 } as const;
const [FIRST_LETTER, DEPTH] = [0x20, 3];
/** The lines "one" and "all". */
const [ONE, ALL] = [1, 2];
const [HP_EACH, AP_EACH] = [10, 5];

/** Read off what lies there: a spell or a skill. Its name is in a list of its own. */
const SKILLS = { names: 4, at: 0x8019add0, bytes: 12, cost: 4, element: 6, words: 10 } as const;
export interface Bof4SkillFacts {
    readonly name: string;
    readonly cost: number;
    readonly words: string;
}
/** The game's font has "number" as a sign of its own, where a letter is in ours. */
const smooth = (said: string): string => said.replaceAll('one target(s)', 'one target').replaceAll('target(s)', 'targets').replaceAll('one targets', 'one target').replaceAll(']', 'number').replace(/\s+/g, ' ').trim();

export class Bof4Words {
    constructor(private readonly lines: Bof4Program, private readonly game: Bof4Program, private readonly names: Bof4Names) {}

    /** What a thing does, in the game's own words, with its own numbers in them. */
    of(thing: Which): string {
        const { table, at } = rowOf(thing);
        const said = this.line(this.game.u16(at + table.words) & LINE, this.valuesOf(thing), DEPTH);
        return smooth(said);
    }

    /** The same of a spell or a skill. */
    ofSkill(n: number): Bof4SkillFacts {
        const name = this.names.find(SKILLS.names, n);
        guardNotNull(name, () => `skill ${n} has no name`);
        const at = SKILLS.at + n * SKILLS.bytes;
        const values = new Map([[0, this.reach(at)], [6, this.element(this.game.u8(at + SKILLS.element))]]);
        return { name, cost: this.game.u8(at + SKILLS.cost), words: smooth(this.line(this.game.u16(at + SKILLS.words) & LINE, values, DEPTH)) };
    }
    private reach(at: number): string {
        return this.line((this.game.u16(at) & 1) === 0 ? ONE : ALL, new Map(), 0);
    }
    private element(element: number): string {
        const line = element < ELEMENTS ? this.game.u8(ELEMENT_LINES + element) : 0;
        return line === 0 ? '' : this.line(line, new Map(), 0);
    }

    /** By the number that stands for each in a line. */
    private valuesOf(thing: Which): ReadonlyMap<number, string> {
        const { table: { power, weight }, at } = rowOf(thing);
        const reach = this.reach(at);
        if (thing.list === ITEMS) {
            const much = this.game.u8(at + 3);
            return new Map([[0, reach], [3, String(much * HP_EACH)], [7, String(much * AP_EACH)]]);
        }
        const worn: [number, string][] = [[1, power === undefined ? '' : ` ${this.game.u16(at + power)},`], [2, weight === undefined ? '' : ` ${this.game.u8(at + weight)}.`]];
        if (thing.list !== WEAPONS) return new Map(worn);
        return new Map([...worn, [4, reach], [5, String(this.game.u8(at + 7) >> 4)], [6, this.element(this.game.u8(at + 5) & 0x1f)]]);
    }

    private line(number: number, values: ReadonlyMap<number, string>, depth: number): string {
        const { lines } = this;
        const said: string[] = [];
        let at = lines.base + lines.u16(lines.base + number * 2);
        for (;;) {
            const code = lines.u8(at);
            const next = (): number => lines.u8(at + 1);
            if (code === CODE.end) return said.join('');
            if (code === CODE.line) {
                guard(depth > 0, () => `line ${number} goes on in another without end`);
                return [...said, this.line(lines.u16(at + 1) & LINE, values, depth - 1)].join('');
            }
            if (code >= FIRST_LETTER) said.push(String.fromCharCode(code));
            else if (code === CODE.newLine) said.push(' ');
            else if (code === CODE.value) said.push(values.get(next()) ?? '');
            else if (code === CODE.person) said.push(BOF4_PEOPLE[next()] ?? '');
            else if (code === CODE.named) said.push(this.names.find(lines.u8(at + 2), next())?.trim() ?? '');
            /* a colour, and signs that are no letter: a thing's page has neither */
            at += { [CODE.value]: 2, [CODE.person]: 2, [CODE.colour]: 2, [CODE.named]: 3 }[code] ?? 1;
        }
    }
}
