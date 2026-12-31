import { ActorNotesFileSchema, evaluate, guardNotNull, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { buildBof4Part } from './assets.js';
import { BOF4_BOSS_TIPS } from './boss-tips.js';
import { openRom, ROM, wholeGame } from './disc.fixtures.js';
import { Bof4Disc } from './disc.js';
import { BOF4_ALL_GROUPS } from './evidence.js';
import { BOF4_BOSSES, BOF4_BOSSES_LEFT_OUT, BOF4_FOES_ASSET, BOF4_TOLD_AS } from './foe-notes.js';
import { bof4Harms, BOF4_FIGHTS } from './foes.js';
import { BOF4_NO_PLACE, BOF4_PLACES } from './places.js';
import { savesIn, SAVES } from './saves.fixtures.js';
import { bof4State } from './source.js';
import { BOF4_STEPS } from './story.js';
import { bof4TurnOf } from './turns.js';

const NO_NAME = /^\?+$/;
const kindsIn = (bytes: readonly number[]): number[] => bytes.flatMap((byte, i) => Array.from({ length: 8 }, (_, bit) => i * 8 + bit).filter(kind => (byte >> (kind & 7)) & 1));

/* read once, by the first test that asks: the lines of a suite are run even where it is skipped */
let read: ReturnType<typeof readAll> | undefined;
const all = (): ReturnType<typeof readAll> => (read ??= readAll());
function readAll() {
    const disc = new Bof4Disc(openRom());
    const fights = [...new Set(BOF4_PLACES.flatMap(p => p.files.flatMap(file => disc.map(file).fights)))];
    const met = new Map(Array.from({ length: BOF4_FIGHTS }, (_, n) => [n, disc.foes('chance', n)]));
    const [built] = buildBof4Part(BOF4_FOES_ASSET, disc);
    const { actors } = ActorNotesFileSchema.parse(JSON.parse(built?.kind === 'notes' ? built.json : ''));
    return { disc, fights, met, actors };
}

describe.runIf(ROM)('BOF4-24: the enemies, on the disc', () => {
    it('are read whole: every fight a map names has somebody, with a name, some health and numbers of harm that are the game’s', () => {
        const { disc, fights, met } = all();
        expect(fights.length).toBeGreaterThan(100);
        const everybody = [...met.values()].flat();
        expect([...met].filter(([, foes]) => foes.length === 0)).toEqual([]);
        expect(everybody.filter(f => !/^[ -~]+$/.test(f.name) || f.hp === 0 || f.takes.some(t => t > 7)).map(f => f.name)).toEqual([]);
        /* what is left is a thing with a name in the lists of what is held */
        const names = disc.names;
        expect(everybody.flatMap(f => f.drops.filter(d => (names.find(d.list, d.item) ?? '') === '').map(d => `${f.name}: ${d.list} ${d.item}`))).toEqual([]);
    }, wholeGame);

    it('have a number each: two of one number are one kind, and none has another’s', () => {
        const { met } = all();
        const names = new Map<number, Set<string>>();
        for (const { kind, name } of [...met.values()].flat()) names.set(kind, (names.get(kind) ?? new Set()).add(name));
        expect([...names].filter(([, called]) => called.size > 1).map(([kind, called]) => `${kind}: ${[...called].join()}`)).toEqual([]);
    }, wholeGame);

    /*
     * A script's order for a fight of the story: the number of the order and the fight's file, then at most a few orders about what is
     * heard and seen, and the wait for its end (one script ends there instead). The first two bytes alone are in 18 maps for file 2.
     */
    const BEGINS = 0x7f;
    const [THEN, MOST_BETWEEN] = [[[0x80, 0], [0xc4, 0], [0x18, 0x4b]], 6];
    const begins = (disc: Bof4Disc, map: string, fight: number): boolean => {
        const { program } = disc.map(map);
        const waitsAt = (at: number): boolean => program.has(at + 1) && THEN.some(([order, what]) => program.u8(at) === order && program.u8(at + 1) === what);
        for (let at = program.base; program.has(at + 1); at++) {
            if (program.u8(at) === BEGINS && program.u8(at + 1) === fight && Array.from({ length: MOST_BETWEEN + 1 }, (_, n) => at + 2 + n).some(waitsAt)) return true;
        }
        return false;
    };
    it('are in the list, each boss in the place of the map whose own script begins the fight', () => {
        const { disc, actors } = all();
        expect(Object.keys(actors).length).toBeGreaterThan(130);
        const begunOn = new Map(BOF4_BOSSES.map(({ file }) => [file, new Set<string>()]));
        /* those that are no place of the Map too: a dream has its fight all the same */
        const maps = [...BOF4_PLACES.flatMap(p => p.files), ...BOF4_NO_PLACE];
        for (const map of maps) for (const [file, on] of begunOn) if (begins(disc, map, file)) on.add(map);
        /* the guards of the night walk on two maps */
        expect(Object.fromEntries(begunOn)).toEqual(Object.fromEntries(BOF4_BOSSES.map(({ file, map }) => [file, new Set(file === 9 ? [map, 'D142'] : [map])])));
        for (const { file, map } of BOF4_BOSSES) {
            const place = BOF4_PLACES.find(p => p.files.includes(BOF4_TOLD_AS[map] ?? map))?.name;
            const told = disc.foes('story', file).map(f => Object.values(actors).find(a => (a.name ?? '').startsWith(f.name) && a.hp === f.hp && a.filters?.kind));
            expect(told.filter(a => a !== undefined).map(a => a.where), `fight ${file}`).toContainEqual([place]);
        }
    }, wholeGame);

    it('BOF4-33: say how each of the story’s own is beaten, by what the disc says harms it', () => {
        const { disc } = all();
        expect(Object.keys(BOF4_BOSS_TIPS).map(Number).sort((a, b) => a - b)).toEqual(BOF4_BOSSES.map(b => b.file).sort((a, b) => a - b));
        for (const { file } of BOF4_BOSSES) {
            const tip = BOF4_BOSS_TIPS[file] ?? '';
            /* the part before "heals", "do little" and the like is what is told to be used */
            const use = tip.split(/[.:,]/).filter(part => !/heals|wasted|little|nothing|hardly|never|has no weak/i.test(part)).join(' ').toLowerCase();
            const harms = disc.foes('story', file).map(bof4Harms);
            const weak = new Set(harms.flatMap(h => h.weakTo).map(w => w.toLowerCase()));
            const useless = new Set(harms.flatMap(h => [...h.immuneTo, ...h.absorbs]).map(w => w.toLowerCase()));
            if (weak.size > 0) expect([...weak].some(w => use.includes(w)), `${file}: ${tip}`).toBe(true);
            else expect(tip, `${file}`).toMatch(/no weak side|Use (blows|magic)|blows do nothing/);
            /* of the four and of the pair, what is nothing to one is told for another */
            if (file !== 18 && file !== 16) expect([...useless].filter(w => use.includes(w)), `${file}: ${tip}`).toEqual([]);
        }
    }, wholeGame);

    it('are of every fight of the story there is on the disc, or left out by its number with a reason', () => {
        const files = openRom().listDir('BIN/BWORLD').flatMap(({ name }) => { const [, number] = /^BOSS(\d+)\.EMI/.exec(name) ?? []; return number === undefined ? [] : [Number(number)]; });
        expect(files.length).toBeGreaterThan(30);
        expect([...BOF4_BOSSES.map(b => b.file), ...Object.keys(BOF4_BOSSES_LEFT_OUT).map(Number)].sort((a, b) => a - b)).toEqual(files.sort((a, b) => a - b));
        const { disc } = all();
        expect(disc.foes('story', 11)).toEqual([]);
        expect(disc.foes('story', 24)).toContainEqual(disc.foes('story', 28)[0]);
        /* these three the game itself doesn't let anybody bring down */
        for (const file of [17, 32]) expect(disc.foes('story', file).every(f => f.hp >= 1_000_000), `fight ${file}`).toBe(true);
    }, wholeGame);

    /* read off the running game before and after two fights of one party, the purse and three people's experience: nothing of it is from the list */
    it('pay what two fights were seen to pay', () => {
        const foes = [...all().met.values()].flat();
        const pay = (names: readonly string[]) => names.map(name => foes.find(f => f.name === name)).reduce((sum, f) => ({ zenny: sum.zenny + (f?.zenny ?? NaN), experience: sum.experience + (f?.experience ?? NaN) }), { zenny: 0, experience: 0 });
        const [mixed, twoAlike] = [pay(['Fragrans', 'Rafresia']), pay(['Rafresia', 'Rafresia'])];
        expect([mixed.zenny, twoAlike.zenny]).toEqual([820, 240]);
        /* what each gets is a share that differs from one to the next, so the two fights are held to one another */
        for (const [first, second] of [[356, 474], [339, 452], [254, 339]] as const) expect(Math.abs(first * twoAlike.experience / mixed.experience - second)).toBeLessThan(1);
    }, wholeGame);

    /* the World Map can show a place long before its maps open, so this asks who was beaten, not what is shown */
    it.runIf(SAVES)('BOF4-24: name no place that a save which has beaten them has not reached', () => {
        const turns = new Map(BOF4_PLACES.map(p => [p.name, p.files.reduce((least, file) => Math.min(least, bof4TurnOf(file) ?? Infinity), Infinity)]));
        const later = new Set<string>();
        let held = 0;
        for (const { name, raw } of savesIn(SAVES)) {
            const state = bof4State(raw, 1, BOF4_ALL_GROUPS);
            guardNotNull(state, `no state: ${name}`);
            const isOver = ({ mark: [part, bit] }: (typeof BOF4_STEPS)[number]): boolean => (((raw.marks[part * 4 + (bit >> 3)] ?? 0) >> (bit & 7)) & 1) === 1;
            const reached = BOF4_STEPS.reduce((turn, step, i) => (isOver(step) ? i + 1 : turn), 0);
            for (const { name: called, seenWhen, where } of Object.values(all().actors)) {
                if (!seenWhen || evaluate(seenWhen, state) !== 'met') continue;
                const turn = turns.get((where?.[0] ?? '').replace(/, and elsewhere$/, ''));
                if (turn === undefined || turn === Infinity) continue;
                held++;
                if (turn > reached) later.add(`${called} at ${where?.[0]}`);
            }
        }
        expect([...later]).toEqual([]);
        expect(held).toBeGreaterThan(500);
    }, wholeGame);

    it.runIf(SAVES)('BOF4-21: are named by the saves of others only when those beat them, and all that they beat', () => {
        const { met, actors } = all();
        const saves = savesIn(SAVES);
        const known = new Map([...met.values()].flat().map(f => [f.kind, f.name]));
        for (const { name, raw } of saves) {
            const state: GameState | null = bof4State(raw, 1, BOF4_ALL_GROUPS);
            guardNotNull(state, `no state: ${name}`);
            const named = Object.values(actors).filter(a => a.seenWhen && evaluate(a.seenWhen, state) === 'met' && !a.filters?.kind);
            const beaten = kindsIn(raw.kinds);
            expect(beaten.length, name).toBe(raw.deeds.feats.kinds);
            /* every mark is a kind of enemy that is on the disc, and each has its card */
            expect(beaten.filter(kind => !known.has(kind)), name).toEqual([]);
            expect(named.map(a => a.name?.replace(/, \d+ HP$/, '')).filter(called => !beaten.some(kind => known.get(kind) === called)), name).toEqual([]);
            expect(beaten.map(kind => known.get(kind) ?? '').filter(called => !NO_NAME.test(called) && !named.some(a => a.name?.startsWith(called))), name).toEqual([]);
        }
    }, wholeGame);
});
