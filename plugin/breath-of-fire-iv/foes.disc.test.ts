import { ActorNotesFileSchema, evaluate, guardNotNull, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { buildBof4Part } from './assets.js';
import { openRom, ROM, wholeGame } from './disc.fixtures.js';
import { Bof4Disc } from './disc.js';
import { BOF4_ALL_GROUPS } from './evidence.js';
import { BOF4_BOSSES, BOF4_FOES_ASSET } from './foe-notes.js';
import { BOF4_FIGHTS } from './foes.js';
import { BOF4_PLACES } from './places.js';
import { savesIn, SAVES } from './saves.fixtures.js';
import { bof4State } from './source.js';
import { BOF4_STEPS } from './story.js';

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

    it('are in the list, each boss in the place its step sends the player', () => {
        const { disc, actors } = all();
        expect(Object.keys(actors).length).toBeGreaterThan(130);
        for (const { file, step } of BOF4_BOSSES) {
            const place = BOF4_PLACES.find(p => p.id === BOF4_STEPS.find(s => s.id === `step_${step}`)?.at)?.name;
            const told = disc.foes('story', file).map(f => Object.values(actors).find(a => (a.name ?? '').startsWith(f.name) && a.hp === f.hp && a.filters?.kind));
            expect(told.filter(a => a !== undefined).map(a => a.where), `fight ${file}`).toContainEqual([place]);
        }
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
