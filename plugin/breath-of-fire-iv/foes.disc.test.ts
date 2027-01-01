import { readFileSync } from 'node:fs';
import { ActorNotesFileSchema, evaluate, guardNotNull, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { buildBof4Part } from './assets.js';
import { BOF4_BOSS_TIPS } from './boss-tips.js';
import { openRom, ROM, wholeGame } from './disc.fixtures.js';
import { Bof4Disc } from './disc.js';
import { BOF4_ALL_GROUPS } from './evidence.js';
import { BOF4_BOSSES, BOF4_BOSSES_LEFT_OUT, BOF4_FOES_ASSET, BOF4_TOLD_AS } from './foe-notes.js';
import { bof4Harms, BOF4_FIGHTS, BOF4_HARMS } from './foes.js';
import { BOF4_HINT_WORDS } from './hint-words.js';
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

    it('BOF4-35: each have a drawing of their own size on their card, but for those the README names', () => {
        const { disc, actors } = all();
        const drawn = new Map(buildBof4Part('enemy-pictures', disc).map(out => [out.id, out]));
        const cards = Object.entries(actors);
        /* the card, its picture and an enemy on the Map have one name */
        expect(cards.filter(([key, { picture }]) => picture !== undefined && picture !== key).map(([key]) => key)).toEqual([]);
        expect(cards.flatMap(([, { picture }]) => picture ?? []).sort()).toEqual([...drawn.keys()].sort());
        const without = [...new Set(cards.filter(([, { picture }]) => picture === undefined).map(([, { name }]) => name))].sort();
        const written = (file: string): string => readFileSync(new URL(file, import.meta.url), 'utf8');
        expect(written('support.json').split(`"${drawn.size} of ${cards.length}. The others are models`)).toHaveLength(3);
        expect(written('README.md')).toContain(`the enemies the disc has only as models: ${without.join(', ')}.`);
        const [LEAST, MOST] = [8, 256];
        expect([...drawn.values()].filter(out => out.kind !== 'image' || out.width < LEAST || out.height < LEAST || out.width > MOST || out.height > MOST).map(({ id }) => id)).toEqual([]);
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

    /*
     * What the hints and the steps say of a fight, each claim by hand: in the step, the words, whose fight, what is done to them, and what the
     * disc has to say of it. A line of such a step that speaks of a harm and is in no claim fails too.
     */
    const CLAIMS: readonly (readonly [step: string, words: string, files: readonly number[], harm: readonly string[], is: keyof ReturnType<typeof bof4Harms>])[] = [
        ['burning', 'It likes fire', [3], ['Fire'], 'absorbs'], ['burning', 'takes in fire and is weak to water', [3], ['Water'], 'weakTo'],
        ['back_to_tavern', 'fire and wind work best', [4], ['Fire', 'Wind'], 'weakTo'],
        ['mist', 'what cold and wet things hate', [2], ['Fire'], 'weakTo'], ['mist', 'weak to fire and to holy magic', [2], ['Fire', 'Holy'], 'weakTo'], ['mist', 'earth hardly hurts it', [2], ['Earth'], 'resists'],
        ['mayor', 'weak to fire', [1], ['Fire'], 'weakTo'],
        ['ambush', 'it likes fire', [14], ['Fire'], 'absorbs'], ['ambush', 'takes in fire and is weak to water', [14], ['Water'], 'weakTo'],
        ['ymechaf', 'Steel does little here', [6], ['Blades', 'Shots'], 'resists'], ['ymechaf', 'Swords, arrows and earth do little', [6], ['Blades', 'Shots', 'Earth'], 'resists'],
        ['faeries_again', 'wind works', [8], ['Wind'], 'weakTo'], ['faeries_again', 'blades and earth hardly do', [8], ['Blades', 'Earth'], 'resists'],
        ['dream', 'very weak to holy magic', [5], ['Holy'], 'weakTo'],
        ['mt_yogy', 'Earth hurts what lives at the top', [15], ['Earth'], 'weakTo'], ['mt_yogy', 'wind hardly does', [15], ['Wind'], 'resists'],
        ['cove', 'neither likes fire', [23], ['Fire'], 'weakTo'], ['cove', 'Fire and earth hurt the two', [23], ['Fire', 'Earth'], 'weakTo'],
        ['throne', 'One likes fire, and so does the next', [21, 22], ['Fire'], 'absorbs'], ['throne', 'shrug off most magic', [24], ['Fire', 'Wind', 'Water', 'Earth'], 'immuneTo'],
        ['throne', 'water hurts both', [21, 22], ['Water'], 'weakTo'], ['throne', 'fire heals them', [21, 22], ['Fire'], 'absorbs'], ['throne', 'shrug off fire, water, wind and earth', [24], ['Fire', 'Wind', 'Water', 'Earth'], 'immuneTo'],
        ['emperors_tomb', 'weak to fire', [19], ['Fire'], 'weakTo'], ['emperors_tomb', 'hardly feels blades', [19], ['Blades'], 'resists'],
        ['chedo', 'Don’t waste your blades', [20], ['Blades'], 'resists'], ['chedo', 'takes little from blows', [20], ['Blades', 'Shots'], 'resists'], ['chedo', 'weak to magic', [20], ['Magic'], 'weakTo'],
        ['seals', 'fire and wind hurt it', [30], ['Fire', 'Wind'], 'weakTo'], ['seals', 'blades and earth hardly do', [30], ['Blades', 'Earth'], 'resists'],
    ];
    /** Told of the whole fight and not of each in it: the four and their opposites, and the pair of whom each is hurt by the other's harm. */
    const OF_ALL: Readonly<Record<string, readonly string[]>> = {
        four_pillars: ['Each has an element, and each element has an opposite', 'takes in one element and is very weak to its opposite', 'Water beats fire, and fire water', 'Earth beats wind, and wind earth'],
        emperors_tomb: ['What a blade can’t hurt, something else can', 'one is hurt by blows only, the other by magic only'],
        ymechaf: ['use magic of any other kind'], throne: ['use blows'],
        no_wind: ['The wind is gone'],
    };
    const HARM = /\b(steel|swords?|arrows?|blows?|blades?|fire|wind|water|earth|holy|magic|elements?)\b/i;
    it('BOF4-32: are told of in the hints and the steps as the disc has them', () => {
        const { disc } = all();
        const linesOf = (step: string): string => [...(BOF4_HINT_WORDS[step] ?? []), BOF4_STEPS.find(({ id }) => id === `step_${step}`)?.text ?? ''].join(' ');
        for (const [step, words, files, harm, is] of CLAIMS) {
            expect(linesOf(step), step).toContain(words);
            for (const file of files) for (const foe of disc.foes('story', file)) expect(bof4Harms(foe)[is], `${step}: ${words}, ${foe.name}`).toEqual(expect.arrayContaining([...harm]));
        }
        const fought = [...new Set(BOF4_BOSSES.flatMap(({ over }) => (over !== null && 'step' in over ? [over.step] : [])))];
        const unheld = fought.flatMap(step => {
            const said = [...CLAIMS.filter(([at]) => at === step).map(([, words]) => words), ...(OF_ALL[step] ?? [])];
            const left = said.reduce((text, words) => text.replace(words, ''), linesOf(step));
            return HARM.test(left) ? [`${step}: ${left}`] : [];
        });
        expect(unheld).toEqual([]);
        const takes = (file: number, harm: (typeof BOF4_HARMS)[number]) => disc.foes('story', file).map(foe => foe.takes[BOF4_HARMS.indexOf(harm)] ?? NaN);
        expect(takes(6, 'Magic').every((level, i) => level < (takes(6, 'Blades')[i] ?? 0) && level < (takes(6, 'Shots')[i] ?? 0))).toBe(true);
        expect([...takes(24, 'Blades'), ...takes(24, 'Shots')].every(level => level <= 2)).toBe(true);
        const [two, four] = [disc.foes('story', 16).map(bof4Harms), disc.foes('story', 18).map(bof4Harms)];
        expect(two.map(({ immuneTo }) => ['Blades', 'Magic'].filter(harm => immuneTo.includes(harm))).sort()).toEqual([['Blades'], ['Magic']]);
        expect(Object.fromEntries(four.map(({ absorbs, weakTo }) => [absorbs.join(), weakTo.join()]))).toEqual({ Fire: 'Water', Water: 'Fire', Wind: 'Earth', Earth: 'Wind' });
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
