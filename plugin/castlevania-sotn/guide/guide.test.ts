import {
    createEvaluationContext,
    evaluate,
    getActiveChips,
    type Condition,
    type GameState,
} from '@gameslate/sdk';
import { describe, expect, it } from 'vitest';
import { SOTN_CASTLE_FLAG } from '../addresses.js';
import { inSecondCastle, SOTN_KEY_GEAR, SOTN_MILESTONES, SOTN_RELICS } from '../items.js';
import { sotnPack } from '../pack.js';
import { SOTN_ZONES, sotnLocationName } from '../places.js';
import { roomsToTenthsOfPercent, SECOND_CASTLE_OPEN } from '../story.js';
import { chapterDone, chapterChips } from './chips.js';
import { MARIA_FOLLOWS_ROOMS, mariaFollowsFigure } from './reference.js';
import { walkthrough } from './walkthrough.js';

const { catalogue } = sotnPack;
const steps = walkthrough.chapters.flatMap(c => c.steps);
const obtainable = SOTN_RELICS.filter(r => r.group !== 'extra');

/* every flag and item a condition may name: what the decoder writes (source.ts) */
const KNOWN_FLAGS = new Set<string>([
    ...Object.keys(SOTN_CASTLE_FLAG),
    ...SOTN_MILESTONES.map(ms => ms.flagId),
    'isRichter',
    'invertedCastleUnlocked',
]);
const KNOWN_ITEMS = new Set(catalogue.items.map(i => i.id));

function namesIn(c: Condition | undefined): { flags: string[]; items: string[] } {
    const flags: string[] = [];
    const items: string[] = [];
    const walk = (x: unknown): void => {
        if (Array.isArray(x)) x.forEach(walk);
        else if (x !== null && typeof x === 'object')
            for (const [k, v] of Object.entries(x)) {
                if (k === 'flag' && typeof v === 'string') flags.push(v);
                else if (k === 'has' && typeof v === 'string') items.push(v);
                else walk(v);
            }
    };
    walk(c);
    return { flags, items };
}

describe('SOTN-30: the walkthrough covers both castles, each step crossed off by the game’s own record', () => {
    it('has written text for every chapter and step', () => {
        for (const c of walkthrough.chapters) {
            expect(c.title, c.id).not.toMatch(/TODO/);
            for (const s of c.steps) expect(`${s.title} ${s.text}`, s.id).not.toMatch(/TODO/);
        }
    });

    it('crosses each step off by a flag or item the decoder writes', () => {
        expect(steps.length).toBeGreaterThan(50);
        for (const s of steps) {
            expect(s.done, s.id).toBeDefined();
            const { flags, items } = namesIn(s.done);
            for (const f of flags) expect(KNOWN_FLAGS.has(f), `${s.id}: ${f}`).toBe(true);
            for (const i of [...items, ...(s.needs ?? [])]) expect(KNOWN_ITEMS.has(i), `${s.id}: ${i}`).toBe(true);
        }
    });

    it('has a step for every relic a castle holds, the Jewel of Open included', () => {
        const stepped = new Set(steps.flatMap(s => namesIn(s.done).items));
        for (const r of obtainable) expect(stepped.has(r.id), r.id).toBe(true);
    });

    it('keeps the second castle’s chapters back until it opens, and only those', () => {
        for (const c of walkthrough.chapters) {
            const second = c.steps.some(s => s.locationId && inSecondCastle(s.locationId));
            expect(c.revealWhen, c.id).toEqual(second ? SECOND_CASTLE_OPEN : undefined);
        }
        /* a second-castle step outside those chapters would be named before it opens */
        for (const c of walkthrough.chapters.filter(ch => !ch.revealWhen))
            for (const s of c.steps) expect(inSecondCastle(s.locationId ?? ''), s.id).toBe(false);
    });

    it('titles a first-castle chapter by places, never by a boss', () => {
        const bosses = SOTN_MILESTONES.map(ms => ms.title.replace(/^Defeat /, ''));
        /* a zone named for its lord (Olrox’s Quarters) is a place */
        const places = SOTN_ZONES.map(z => z.name.replace(/'/g, '’'));
        for (const c of walkthrough.chapters.filter(ch => !ch.revealWhen)) {
            const title = places.reduce((t, p) => t.replace(p, ''), c.title);
            for (const b of bosses) expect(title, `${c.id} names ${b}`).not.toContain(b);
        }
    });
});

describe('SOTN-31: every relic and key gear’s Where line starts at its zone, one place', () => {
    it.each([...obtainable, ...SOTN_KEY_GEAR].map(r => [r.id, r] as const))('%s', (_, r) => {
        expect(r.where.startsWith(sotnLocationName(r.locationId)), r.where).toBe(true);
        expect(r.where).not.toMatch(/\bor\b|\/|\?|TODO/);
    });
});

describe('SOTN-32: Ref has what opens what, the second castle, the endings and the Librarian', () => {
    const section = (id: string) => catalogue.reference?.find(r => r.id === id);

    it('has each section, written', () => {
        for (const id of ['movement_gates', 'second_castle', 'endings', 'librarian']) {
            const s = section(id);
            expect(s, id).toBeDefined();
            expect(JSON.stringify(s), id).not.toMatch(/TODO/);
        }
    });

    it('keeps everything past the throne room back until the second castle opens', () => {
        for (const e of [...(section('second_castle')?.entries ?? []), ...(section('endings')?.entries ?? [])])
            expect(e.revealWhen, e.id).toBeDefined();
    });

    it('gives the map figure for Maria’s ending from the game’s own room count', () => {
        /* sotn-decomp `boss/rbo6/e_conclude_fight.c`: `g_RoomCount > 1846` picks the ending */
        expect(MARIA_FOLLOWS_ROOMS).toBe(1847);
        expect(roomsToTenthsOfPercent(MARIA_FOLLOWS_ROOMS)).toBe(1960);
        expect(roomsToTenthsOfPercent(MARIA_FOLLOWS_ROOMS - 1)).toBe(1959);
        expect(mariaFollowsFigure).toBe('196.0%');
        const entry = section('endings')?.entries.find(e => e.id === 'ending_maria_follows');
        expect(JSON.stringify(entry)).toContain(mariaFollowsFigure);
    });
});

const UNSET: Record<string, boolean> = {
    isRichter: false,
    invertedCastleUnlocked: false,
    ...Object.fromEntries(Object.keys(SOTN_CASTLE_FLAG).map(f => [f, false])),
    ...Object.fromEntries(SOTN_MILESTONES.map(ms => [ms.flagId, false])),
};
const state = (locationId: string, flags: Record<string, boolean> = {}, inventory: string[] = []): GameState => ({
    phase: 'in_stage',
    provenance: { source: 'ram', asOf: 0 },
    locationId,
    position: null,
    inventory,
    counters: {},
    objectives: {},
    flags: { ...UNSET, ...flags },
});
const offered = (s: GameState) =>
    getActiveChips(catalogue, s, { location: sotnLocationName(s.locationId ?? '') }, createEvaluationContext(catalogue, s)).map(c => c.id);

describe('SOTN-33: a chip per chapter, in its zones while the chapter is open', () => {
    it('every chip is written and in the catalogue', () => {
        for (const c of chapterChips) {
            expect(`${c.label} ${c.prompt}`, c.id).not.toMatch(/TODO/);
            expect(catalogue.chips?.some(x => x.id === c.id), c.id).toBe(true);
        }
    });

    it.each<[string, GameState, boolean]>([
        ['Olrox’s Quarters, Olrox ahead', state('olroxs-quarters'), true],
        ['Olrox’s Quarters, Echo of Bat held', state('olroxs-quarters', { ta_1: true }, ['relic_echo_of_bat']), false],
        ['elsewhere', state('clock-tower'), false],
        ['Richter’s game', state('olroxs-quarters', { isRichter: true }), false],
    ])('%s', (_, s, shown) => expect(offered(s).includes('sotn_chapter_olroxs_quarters')).toBe(shown));

    it('a chapter’s chip goes once its last tracked step is done', () => {
        const done = chapterDone('olroxs_quarters');
        expect(evaluate(done, state('olroxs-quarters', {}, ['relic_echo_of_bat']), createEvaluationContext(catalogue, state('x')))).toBe('met');
    });

    it('a second-castle chapter’s chip waits for the second castle', () => {
        for (const c of chapterChips) {
            const chapter = walkthrough.chapters.find(ch => `sotn_chapter_${ch.id}` === c.id);
            expect(c.revealWhen, c.id).toEqual(chapter?.revealWhen);
        }
        expect(chapterChips.filter(c => c.revealWhen).length).toBeGreaterThan(0);
    });
});
