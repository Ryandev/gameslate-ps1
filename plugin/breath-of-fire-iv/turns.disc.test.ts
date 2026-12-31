import { guardNotNull } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { openRom, ROM, wholeGame } from './disc.fixtures.js';
import { Bof4Disc } from './disc.js';
import { readEmi } from './emi.js';
import type { Bof4Mark } from './marks.js';
import { bof4IdOf, BOF4_PLACES, BOF4_WORLD } from './places.js';
import { savesIn, SAVES } from './saves.fixtures.js';
import { BOF4_STEPS } from './story.js';
import { BOF4_ON_THE_WAY, BOF4_ROAD, bof4TurnOf } from './turns.js';

/* The World Map's own table: a row for each spot on it, with the mark of the story that shows it. */
const TABLE = { part: 0x800f8800, at: 0x800fae9c, bytes: 20, x: 0, y: 1, mark: 2, end: 0xff } as const;
interface Spot { readonly x: number; readonly y: number; readonly mark: Bof4Mark }
function spotsOf(disc: ReturnType<typeof openRom>): Spot[] {
    const path = `BIN/WORLD/AREA${BOF4_WORLD.file}.EMI`;
    const file = disc.findFile(path);
    guardNotNull(file, 'no World Map');
    const part = readEmi(path, disc.readRange(file.lba, file.size)).find(p => p.to === TABLE.part);
    guardNotNull(part, 'no table');
    const spots: Spot[] = [];
    for (let at = TABLE.at - TABLE.part; part.bytes[at] !== TABLE.end; at += TABLE.bytes) {
        const byte = (offset: number): number => part.bytes[at + offset] ?? 0;
        spots.push({ x: byte(TABLE.x), y: byte(TABLE.y), mark: [byte(TABLE.mark), byte(TABLE.mark + 1)] });
    }
    return spots;
}
/** The marks that show a place on the World Map, by the maps its ways in lead to. */
function marksOf(rom: ReturnType<typeof openRom>): Map<string, Bof4Mark[]> {
    const world = new Bof4Disc(rom).map(BOF4_WORLD.file);
    const spots = spotsOf(rom);
    const marks = new Map<string, Bof4Mark[]>();
    for (const section of world.block.sections().keys()) for (const { leads, cells } of world.exits(section)) {
        const spot = spots.find(s => cells.some(c => c.x === s.x && c.z === s.y));
        for (const { map } of spot ? leads : []) {
            const id = BOF4_PLACES.find(p => p.files.some(file => bof4IdOf(file) === map))?.id;
            if (id !== undefined && spot) marks.set(id, [...(marks.get(id) ?? []), spot.mark]);
        }
    }
    return marks;
}

/** The marks of what the player has walked into, in the game's own list of them: a clearing can be passed by, so a save without its mark says nothing. */
const WALKED_INTO = 42;
/** The World Map can't tell of these. The fort's first and last days have no spot on it: they are its own scripts' doing. The one near the Tomb
 * shows from the opening on, which has maps of its own there: the test below holds it by who was beaten. */
const NOT_TOLD = ['astana-first', 'astana-later', 'near-tomb'];

describe.runIf(ROM && SAVES)('BOF4-24: the turn of a place that no step sends the player to', () => {
    it('is held by the World Map’s own marks in the saves of others: never shown before its turn, and shown by the end of its step', () => {
        const marks = marksOf(openRom());
        const saves = savesIn(SAVES);
        const isSet = (raw: (typeof saves)[number]['raw'], [part, bit]: Bof4Mark): boolean => (((raw.marks[part * 4 + (bit >> 3)] ?? 0) >> (bit & 7)) & 1) === 1;
        const wrong: string[] = [];
        let [shown, hidden] = [0, 0];
        for (const [step, places] of Object.entries(BOF4_ON_THE_WAY)) for (const place of places.filter(p => !NOT_TOLD.includes(p))) {
            const own = BOF4_STEPS.findIndex(s => s.id === `step_${step}`);
            const showing = marks.get(place);
            guardNotNull(showing, () => `${place} is nowhere on the World Map`);
            for (const { name, raw } of saves) {
                const isShown = showing.some(mark => isSet(raw, mark));
                const over = (at: number): boolean => { const one = BOF4_STEPS[at]; return one !== undefined && isSet(raw, one.mark); };
                if (isShown) shown++;
                else hidden++;
                if (isShown && !over(own - 1)) wrong.push(`${place} is shown before ${step}: ${name}`);
                if (!isShown && over(own) && showing.some(([part]) => part !== WALKED_INTO)) wrong.push(`${place} isn't shown after ${step}: ${name}`);
            }
        }
        expect(wrong).toEqual([]);
        expect(shown).toBeGreaterThan(50);
        expect(hidden).toBeGreaterThan(20);
    }, wholeGame);

    it('is, near the Tomb, when those who are only there and in the Tomb begin to be beaten', () => {
        const disc = new Bof4Disc(openRom());
        const kindsOn = (ids: (id: string) => boolean): Set<number> =>
            new Set(BOF4_PLACES.filter(p => ids(p.id)).flatMap(p => p.files.flatMap(file => disc.map(file).fights)).flatMap(fight => disc.foes('chance', fight).map(f => f.kind)));
        const elsewhere = kindsOn(id => !['near-tomb', 'tomb', BOF4_ROAD].includes(id));
        const only = [...kindsOn(id => id === 'near-tomb')].filter(kind => !elsewhere.has(kind));
        expect(only.length).toBeGreaterThan(1);
        const turn = bof4TurnOf('D030');
        guardNotNull(turn, 'no turn for the maps near the Tomb');
        const met = savesIn(SAVES).map(({ name, raw }) => {
            const reached = BOF4_STEPS.reduce((last, { mark: [part, bit] }, i) => ((((raw.marks[part * 4 + (bit >> 3)] ?? 0) >> (bit & 7)) & 1) === 1 ? i + 1 : last), 0);
            return { name, isThere: reached > turn, hasBeaten: only.some(kind => (((raw.kinds[kind >> 3] ?? 0) >> (kind & 7)) & 1) === 1) };
        });
        expect(met.filter(s => s.isThere !== s.hasBeaten)).toEqual([]);
        expect(new Set(met.map(s => s.isThere)).size).toBe(2);
    }, wholeGame);
});
