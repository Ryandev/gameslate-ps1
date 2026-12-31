import { guardNotNull } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { Ff8Archive } from './archive.js';
import { DISCS, openDisc } from './disc.fixtures.js';
import { readFf8Field } from './field-file.js';
import { ff8Finds } from './finds.js';
import { FF8_GUARDIAN_WORDS } from './item-guide.js';
import { FF8_ITEM_WORDS } from './item-words.js';
import { FF8_DUEL } from './manual-text.js';
import { FF8_GUARDIANS, FF8_ITEMS } from './names.js';
import { readFf8Script } from './script.js';
import { ff8ShopPinId, FF8_SHOP_PINS } from './shops.js';

/* What the item pages say, against a player's own disc. */
const SWEEP_MS = 900_000;
const SECTOR = 2048;
/** In the disc's big file: what the menu does with each thing, four bytes each, and what the program knows of the Guardian Forces. */
const LISTED = { menuItems: 0x48, kernel: 0x400 } as const;
const ITEMS_AT = 0x4f0c;
const KIND = { heals: 0, teaches: 17, quistis: 19, liked: 16 } as const;
const GUARDIANS = { at: 0xf78, bytes: 132, learns: 0x1e, abilities: 21 } as const;
const DUEL = { at: 0x48b8, bytes: 32, buttons: 0x10, presses: 5, none: 0xffff } as const;
/** The two bits between are the press itself, not a button. */
const PRESSED = 0xf0ff;
const BUTTONS: Readonly<Record<number, string>> = { 4: 'L1', 8: 'R1', 0x10: 'Triangle', 0x20: 'Circle', 0x40: 'Cross', 0x80: 'Square', 0x1000: 'Up', 0x2000: 'Right', 0x4000: 'Down', 0x8000: 'Left' };
const WEAPONS = { at: 0x35b8, bytes: 12, blows: 2 } as const;
/** The disc's numbers for the abilities the pages name; a lesson's own are beside its words. */
const ABILITIES: Readonly<Record<string, number>> = {
    ...Object.fromEntries(FF8_ITEM_WORDS.flatMap(w => { const name = /Force (?:the )?(.*?)(?: command)?:/.exec(w.does)?.[1]; return w.teaches === undefined || name === undefined ? [] : [[name, w.teaches]]; })),
    'Hit-J': 8, 'Abilityx3': 0x12, 'Doom': 0x1a, 'Mad Rush': 0x1b, 'Defend': 0x1d, 'Darkside': 0x1e, 'Absorb': 0x20, 'LV Down': 0x22, 'LV Up': 0x23, 'Mug': 0x3a, 'Initiative': 0x3f, 'HP Bonus': 0x41, 'Str Bonus': 0x42,
    'Auto Potion': 0x4a, 'Expendx2-1': 0x4b, 'Move-Find': 0x4f, 'Enc-None': 0x51, 'Rare Item': 0x52, 'Haggle': 0x5c, 'Familiar': 0x5e, 'Call Shop': 0x5f, 'Junk Shop': 0x60, 'T Mag-RF': 0x61, 'I Mag-RF': 0x62, 'F Mag-RF': 0x63,
    'L Mag-RF': 0x64, 'Time Mag-RF': 0x65, 'Supt Mag-RF': 0x67, 'Forbid Mag-RF': 0x68, 'Recov Med-RF': 0x69, 'Ammo-RF': 0x6b, 'Tool-RF': 0x6c, 'Forbid Med-RF': 0x6d, 'GFRecov Med-RF': 0x6e, 'GFAbl Med-RF': 0x6f, 'Mid Mag-RF': 0x70, 'High Mag-RF': 0x71, 'Card Mod': 0x73,
};

describe.skipIf(DISCS.length < 4)('Final Fantasy VIII’s things, on the four discs', () => {
    /* opened by the tests, for a skipped suite's own lines still run where there are no discs */
    const discs = () => DISCS.map(({ path }) => openDisc(path));
    const firstDisc = () => {
        const [disc] = discs();
        guardNotNull(disc, 'there is a first disc');
        return disc;
    };
    const file = (at: number): Uint8Array => {
        const disc = firstDisc();
        const big = disc.listDir('').find(f => /^FF8DISC\d\.IMG$/.test(f.name));
        guardNotNull(big, 'the disc has its big file');
        const list = new DataView(disc.readRange(big.lba, SECTOR).slice().buffer);
        return disc.readRange(list.getUint32(at, true), list.getUint32(at + 4, true));
    };

    it('FF8-26: does what its line says: what it teaches, whom it gives a move, who likes it', () => {
        const table = file(LISTED.menuItems);
        const row = (item: number): number[] => [...table.subarray(ITEMS_AT + 4 * item, ITEMS_AT + 4 * item + 4)];
        const wrong = FF8_ITEM_WORDS.flatMap(({ name, does, teaches, limit }, i) => {
            const [kind, , first, second] = row(i + 1);
            if (teaches !== undefined || kind === KIND.teaches) return kind === KIND.teaches && first === teaches ? [] : [name];
            if (limit !== undefined || kind === KIND.quistis) return kind === KIND.quistis && first === limit ? [] : [name];
            const fond = /^(?:The )?(\w+) grows? fonder/.exec(does)?.[1];
            if (fond !== undefined || (kind === KIND.liked && first !== 255)) return kind === KIND.liked && FF8_GUARDIANS[first ?? -1] === fond ? [] : [name];
            const heals = /([\d,]+) HP\.$/.exec(does)?.[1];
            return kind !== KIND.heals || second !== 0 || (heals === undefined ? first === 255 : first === Number(heals.replace(',', '')) / 50) ? [] : [name];
        });
        expect(wrong).toEqual([]);
        expect(FF8_ITEM_WORDS.filter(w => w.teaches !== undefined)).toHaveLength(59);
    });
    it('FF8-26: a Guardian Force can learn what its page names', () => {
        const kernel = file(LISTED.kernel);
        const learns = (g: number): Set<number> => new Set(Array.from({ length: GUARDIANS.abilities }, (_, n) => kernel[GUARDIANS.at + GUARDIANS.bytes * g + GUARDIANS.learns + 4 * n] ?? 0));
        const wrong = FF8_GUARDIANS.flatMap((name, g) => (FF8_GUARDIAN_WORDS[name]?.[1] ?? []).filter(a => { const id = ABILITIES[a]; return id === undefined || !learns(g).has(id); }).map(a => `${name}: ${a}`));
        expect(wrong).toEqual([]);
    });
    it('FF8-26: is sold where its page says, and only with Familiar where it says so', () => {
        const sold = new Ff8Archive(firstDisc()).shops();
        const TOWNS = [1, 2, 3, 4, 5, 6];
        const has = (shop: number, item: number, isFamiliar: boolean): boolean => (sold[shop] ?? []).some(w => w.item === item && w.isFamiliar === isFamiliar);
        const wrong = FF8_ITEM_WORDS.flatMap(({ name, where = '' }, i) => {
            const item = i + 1;
            const says: [RegExp, () => boolean][] = [
                [/^The shop in any town\./, () => TOWNS.every(s => has(s, item, false))],
                [/^The shop in any town, once/, () => TOWNS.every(s => has(s, item, true))],
                [/^The pet shop in Timber\./, () => has(0, item, false)],
                [/^The pet shop in Timber, once/, () => has(0, item, true) && has(17, item, false)],
                [/A shop in a city later in the story\./, () => has(8, item, false)],
                [/A shop in a city later in the story, once/, () => [8, 17, 18].some(s => has(s, item, true))],
                [/A pet shop later/, () => has(17, item, false)],
                [/A book shop later/, () => has(18, item, false)],
            ];
            return says.filter(([says_, holds]) => says_.test(where) && !holds()).map(([says_]) => `${name}: ${says_.source}`);
        });
        expect(wrong).toEqual([]);
        expect(sold.flat().filter(w => FF8_ITEMS[w.item] === undefined)).toEqual([]);
    });
    it('FF8-29: Zell’s moves have the buttons the disc has for them', () => {
        const kernel = file(LISTED.kernel);
        const view = new DataView(kernel.buffer, kernel.byteOffset, kernel.byteLength);
        const buttonsOf = (move: number): string[] => Array.from({ length: DUEL.presses }, (_, n) => view.getUint16(DUEL.at + DUEL.bytes * move + DUEL.buttons + 2 * n, true)).filter(b => b !== DUEL.none).map(b => b & PRESSED).map(b => BUTTONS[b] ?? `${b}`);
        expect(FF8_DUEL.map((_, i) => buttonsOf(i))).toEqual(FF8_DUEL.map(m => m.buttons));
    });
    it('FF8-29: a gunblade adds the last blows its line says', () => {
        const kernel = file(LISTED.kernel);
        /* Rough Divide, Fated Circle, Blasting Zone and Lion Heart, a bit each */
        expect(Array.from({ length: 7 }, (_, blade) => kernel[WEAPONS.at + WEAPONS.bytes * blade + WEAPONS.blows])).toEqual([1, 3, 3, 7, 7, 7, 15]);
    });
    it('FF8-27: “Show on map” opens a counter that a script of that place opens', { timeout: SWEEP_MS }, () => {
        const archives = discs().map(d => new Ff8Archive(d));
        const pinsIn = (field: number): string[] => archives.flatMap(a => { const files = a.fields.get(field); if (!files) return []; const data = readFf8Field(a.unpack(files.data)); return ff8Finds(data, readFf8Script(data.script)).counters.map(c => ff8ShopPinId(field, c.key)); });
        const missing = Object.values(FF8_SHOP_PINS).flat().filter(p => !pinsIn(Number(p.locationId.replace('field-', ''))).includes(p.pinId));
        expect(missing).toEqual([]);
    });
});
