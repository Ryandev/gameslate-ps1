import { createEvaluationContext, evaluate, findNextStep, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { BOF4_CAMPS } from './addresses.js';
import { openRom, ROM, wholeGame } from './disc.fixtures.js';
import { Bof4Disc } from './disc.js';
import { BOF4_ALL_GROUPS } from './evidence.js';
import { bof4Gave } from './feats.js';
import { BOF4_MASTERS } from './masters.js';
import { bof4Pack } from './pack.js';
import { BOF4_PLACES } from './places.js';
import { savesIn, SAVES, type Bof4SharedSave } from './saves.fixtures.js';
import { bof4State } from './source.js';
import { BOF4_WALKTHROUGH } from './story.js';
import { BOF4_CHESTS_SET, BOF4_FINDS_SET } from './treasure.js';

const STEPS = BOF4_WALKTHROUGH.chapters.flatMap(c => c.steps);
/** Set in every save from the middle on, and the number of no chest on the disc. */
const NO_CHEST = 87;

function stateOf({ raw, name }: Bof4SharedSave): GameState {
    const state = bof4State(raw, 1, BOF4_ALL_GROUPS);
    if (!state) throw new Error(`no state: ${name}`);
    return state;
}
const nextIn = (state: GameState): number => {
    const next = findNextStep(BOF4_WALKTHROUGH, state, createEvaluationContext(bof4Pack.catalogue, state))?.step.id;
    return next === undefined ? STEPS.length : STEPS.findIndex(s => s.id === next);
};
const taken = (bytes: readonly number[]): number[] => bytes.flatMap((byte, i) => Array.from({ length: 8 }, (_, bit) => bit).filter(bit => (byte >> bit) & 1).map(bit => i * 8 + bit));

describe.runIf(SAVES !== undefined)('Breath of Fire IV: saves of other players', () => {
    const saves = savesIn(SAVES).map(save => ({ ...save, state: stateOf(save) }));

    it('BOF4-21: have the hours and the level the game wrote beside them, from the start to the end', () => {
        expect(saves.map(s => `${s.name}: ${s.raw.minutes}`)).toEqual(saves.map(s => `${s.name}: ${s.says.minutes}`));
        /* the level there is the hero's, who isn't in the party at all of these times */
        const withHero = saves.flatMap(({ name, says, raw }) => raw.party.filter(p => p.who === 0).map(p => ({ name, says: says.level, level: p.level })));
        expect(withHero.map(s => `${s.name}: ${s.level}`)).toEqual(withHero.map(s => `${s.name}: ${s.says}`));
        expect(withHero.length).toBeGreaterThan(saves.length / 2);
        const steps = saves.map(s => nextIn(s.state));
        expect(Math.min(...steps)).toBeLessThan(5);
        expect(Math.max(...steps)).toBeGreaterThan(STEPS.length - 5);
        expect(new Set(steps).size).toBeGreaterThan(5);
    });

    it('BOF4-21: leave no step open before the one Next gives', () => {
        const open = saves.flatMap(({ name, state }) => STEPS.slice(0, nextIn(state)).filter(s => !s.done || evaluate(s.done, state) !== 'met').map(s => `${name}: ${s.id}`));
        expect(open).toEqual([]);
    });

    it('BOF4-21: hold Next at no step that the player went past', () => {
        const past = saves.flatMap(({ name, state }) => STEPS.slice(nextIn(state) + 1).filter(s => s.done && evaluate(s.done, state) === 'met').map(s => `${name}: ${s.id}`));
        expect(past).toEqual([]);
    });

    it('BOF4-21: have all of the party in a tent, where the leader is alone on the map', () => {
        const camping = saves.filter(s => BOF4_CAMPS.has(s.raw.map));
        expect(camping.length).toBeGreaterThan(0);
        expect(camping.map(s => s.raw.party.length)).toEqual(camping.map(() => 6));
    });

    it('BOF4-21: have a name for each thing that is held', () => {
        const known = new Set((bof4Pack.catalogue.counters ?? []).map(c => c.id));
        expect(saves.flatMap(s => Object.keys(s.state.counters ?? {}).filter(id => !known.has(id)))).toEqual([]);
        expect(saves.every(s => s.raw.held.length > 0)).toBe(true);
    });

    it.runIf(ROM)('BOF4-21: took only what has a pin', () => {
        const disc = new Bof4Disc(openRom());
        const pinned = { [BOF4_CHESTS_SET]: new Set<number>([NO_CHEST]), [BOF4_FINDS_SET]: new Set<number>() };
        for (const file of BOF4_PLACES.flatMap(p => p.files)) {
            const map = disc.map(file);
            for (const floors of map.block.sections()) if (floors[0]) for (const t of map.treasures(floors[0].number, floors.length)) pinned[t.set].add(t.mark);
        }
        const strays = saves.flatMap(({ name, raw }) => ([BOF4_CHESTS_SET, BOF4_FINDS_SET] as const).flatMap(set => taken(raw[set]).filter(mark => !pinned[set].has(mark)).map(mark => `${name}: ${set} ${mark}`)));
        expect(strays).toEqual([]);
        expect(new Set(saves.flatMap(s => taken(s.raw.chests))).size).toBeGreaterThan(100);
    }, wholeGame);

    it('BOF4-16: each master has given no more than what the game counted allows', () => {
        /* what is in the bag comes and goes */
        const masters = BOF4_MASTERS.map((m, i) => ({ ...m, i })).filter(m => m.wants !== 'bag');
        const wrong = saves.flatMap(({ name, raw }) => masters.flatMap(({ name: who, wants, marks, i }) => (bof4Gave(raw.deeds.gave[i] ?? 0, marks.length) <= marks.filter(m => raw.deeds.feats[wants] >= m).length ? [] : [`${name} ${who}`])));
        /* one save has two that can't be: nobody knows how it was played */
        expect(wrong).toEqual(['27892-0-us.dat Kryrik', '27892-0-us.dat Bunyan']);
        const given = saves.map(({ raw }) => masters.filter(({ i }) => (raw.deeds.gave[i] ?? 0) > 0).length);
        expect([Math.min(...given), Math.max(...given)]).toEqual([0, masters.length]);
    });
});
