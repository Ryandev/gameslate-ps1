import { checkCatalogue, evaluate, spoilerProblems, themeProblems, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { SUIKODEN2_JOINED, SUIKODEN2_MODE } from './addresses.js';
import { FOUGHT_WITH, seedSuikoden2Console } from './console.fixtures.js';
import { SUIKODEN2_ALL_GROUPS } from './evidence.js';
import { withoutSuikoden2Asked } from './pack.fixtures.js';
import { suikoden2Pack } from './pack.js';
import { SUIKODEN2_PEOPLE } from './people.js';
import { SUIKODEN2_JOINED_SET, SUIKODEN2_PLACES } from './places.js';
import { readSuikoden2Raw } from './raw.js';
import { suikoden2State } from './source.js';
import { SUIKODEN2_NAMED_ANYWAY, SUIKODEN2_STARS_SET } from './stars.js';

function stateOf(mode: number = SUIKODEN2_MODE.field): GameState {
    const raw = readSuikoden2Raw(seedSuikoden2Console(mode).memory);
    const state = raw && suikoden2State(raw, 1, SUIKODEN2_ALL_GROUPS);
    if (!state) throw new Error('the made-up console gives no state');
    return state;
}

describe('Suikoden II’s pages', () => {
    it('fit together, with a word for every number the decoder gives', () => {
        expect(checkCatalogue(suikoden2Pack.catalogue)).toEqual([]);
        expect(themeProblems(suikoden2Pack.theme ?? {})).toEqual([]);
        const words = new Set(suikoden2Pack.catalogue.counters?.map(c => c.id));
        const given = Object.keys(stateOf().counters ?? {});
        expect(given).toHaveLength(14);
        expect(given.filter(id => !words.has(id))).toEqual([]);
        expect(Object.keys(stateOf().flagSets ?? {}).sort()).toEqual([...(suikoden2Pack.catalogue.flagSets ?? [])].sort());
    });

    it('says where, who leads, their health and the potch, and nothing on the title', () => {
        expect(suikoden2Pack.ui?.statusStrip?.(stateOf())).toMatchObject({ label: 'Forest Village', detail: 'Hero 301/401 HP · 123456 potch', detailShort: '301/401 HP', tone: 'normal' });
        expect(suikoden2Pack.ui?.statusStrip?.({ ...stateOf(), counters: { ...stateOf().counters, member1_hp: 100 } })?.tone).toBe('warning');
        expect(suikoden2Pack.describeState?.(stateOf(SUIKODEN2_MODE.fight))).toEqual(['at Forest Village', 'in battle', `led by Hero, ${FOUGHT_WITH.hero}/401 HP`, '2 of the 108 Stars have joined', '123456 potch']);
        expect(suikoden2Pack.ui?.statusStrip?.(stateOf(SUIKODEN2_MODE.title))).toBeNull();
        expect(suikoden2Pack.describeState?.(stateOf(SUIKODEN2_MODE.title))).toEqual([]);
    });
});

describe('SUIKO2-10: the 108 Stars', () => {
    const entries = SUIKODEN2_STARS_SET.entries ?? [];
    const listed = (...here: number[]): string[] => {
        const state = stateOf();
        const joined = SUIKODEN2_PEOPLE.map((_, who) => (here.includes(who) ? SUIKODEN2_JOINED.here : 0));
        const at: GameState = { ...state, flagSets: { ...state.flagSets, [SUIKODEN2_JOINED_SET]: joined } };
        return entries.filter(e => !e.when || evaluate(e.when, at) === 'met').map(e => e.name);
    };

    it('are 108 rows whoever takes a place that two can take', () => {
        const [valeria, kasumi, ridley, boris, abizboah, feather, sigfried] = [12, 73, 117, 122, 49, 50, 72];
        for (const here of [[], [valeria], [kasumi], [ridley], [boris], [kasumi, boris], [abizboah], [feather], [sigfried], [abizboah, feather], [abizboah, sigfried], [feather, sigfried]]) {
            const names = listed(...here);
            expect(names, here.join()).toHaveLength(108);
            expect(new Set(names).size).toBe(108);
            for (const who of here) expect(names).toContain(SUIKODEN2_PEOPLE[who]);
        }
    });

    it('are named only once they have been with the player, or have said their name where they can be asked', () => {
        const shown = entries.filter(e => e.revealWhen && evaluate(e.revealWhen, stateOf()) === 'met').map(e => e.name);
        expect(shown).toEqual(['Hero', 'Viki', 'Tuta', 'Kinnison', 'Huan']);
        expect(entries.filter(e => !e.revealWhen)).toEqual([]);
        expect(entries.filter(e => e.collectedBy && evaluate(e.collectedBy, stateOf()) === 'met').map(e => e.name)).toEqual(['Hero', 'Tuta']);
        expect(spoilerProblems(withoutSuikoden2Asked(suikoden2Pack.catalogue), { allowedNames: SUIKODEN2_NAMED_ANYWAY })).toEqual([]);
    });

    it('name nobody in the name of a place, nor in where somebody joins', () => {
        const texts = [...SUIKODEN2_PLACES.flatMap(p => [p.name, ...Object.values(p.rooms)]), ...entries.flatMap(e => e.where ?? [])];
        expect(texts.length).toBeGreaterThan(200);
        const people = SUIKODEN2_PEOPLE.slice(2).filter(name => name !== '');
        expect(people.length).toBeGreaterThan(100);
        expect(texts.filter(text => people.some(name => new RegExp(`\\b${name.split(' ')[0]}\\b`).test(text)))).toEqual([]);
    });
});
