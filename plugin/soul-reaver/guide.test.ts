import { createEvaluationContext, evaluate, findNextStep, guardNotNull, walkthroughNow, type Condition, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { withNamedConditions } from '../named-conditions.js';
import { asRead } from '../packs-as-read.fixtures.js';
import { caveatAbout, caveatsIn, readReadme } from '../readme-sections.js';
import { SR_FRONTS, SR_GATES, SR_GLYPHS, SR_POWERS, srBeenFlags, srGateBytes, type SrPower } from './marks.js';
import { SR_STORY } from './notes/story.js';
import { srPack } from './pack.js';
import { SR_PLACES, srLevelNumber } from './places.js';
import { srState } from './source.js';
import { SR_TITLE } from './raw.js';
import { SR_UPGRADES } from './upgrades.js';

const { catalogue } = asRead(withNamedConditions(srPack));
const chapters = catalogue.walkthrough?.chapters ?? [];
const steps = chapters.flatMap(c => c.steps);

interface Made { powers?: readonly SrPower[]; marked?: readonly string[]; lit?: readonly string[]; here?: string }
/** A game with just these powers, with something kept for these levels. */
function gameWith({ powers = [], marked = [], lit = [], here = 'under1' }: Made): GameState {
    const bits = SR_POWERS.filter(({ id }) => powers.includes(id)).reduce((so, { bit }) => so | (1 << bit), 1 << 24);
    return {
        phase: 'in_stage', provenance: { source: 'ram', asOf: 0 }, locationId: 'underworld', position: null, objectives: {},
        flags: { spectral: true, ...srBeenFlags(marked.map(srLevelNumber), srLevelNumber(here)) },
        flagSets: { abilities: [0, 8, 16, 24].map(shift => (bits >>> shift) & 0xff), gates: srGateBytes(lit.map(srLevelNumber)), found: Array.from({ length: 832 }, () => 0) },
        counters: {},
    };
}
const nextIn = (state: GameState): string | undefined => findNextStep({ chapters }, state, createEvaluationContext(catalogue, state))?.step.id;
const isTold = (state: GameState, revealWhen: Condition | undefined): boolean => revealWhen === undefined || evaluate(revealWhen, state) === 'met';
const ORDER: readonly SrPower[] = ['phase', 'reaver', 'climb', 'force', 'swim', 'constrict'];

describe('Soul Reaver’s guide', () => {
    it('SR-17: the story goes from power to power, and each one ends every step up to it', () => {
        expect(SR_STORY.flatMap(({ gives }) => gives ?? [])).toEqual(ORDER);
        for (const [i, power] of ORDER.entries()) {
            /* only the last of them: what came before is known by it */
            const state = gameWith({ powers: [power] });
            expect([power, nextIn(state)]).toEqual([power, chapters[i + 1]?.steps[0]?.id]);
            const over = chapters.map(c => c.steps.filter(s => s.done && evaluate(s.done, state) === 'met').length);
            expect(over).toEqual(chapters.map((c, at) => (at <= i ? c.steps.length : 0)));
        }
    });

    it('SR-17: within a chapter Next goes from step to step, and never back', () => {
        const order = steps.map(s => s.id);
        const seen: string[] = [];
        const been: Made = { powers: [], marked: [], lit: [] };
        const now = { powers: [...(been.powers ?? [])], marked: [...(been.marked ?? [])], lit: [...(been.lit ?? [])] };
        const look = (): void => { const next = nextIn(gameWith(now)); if (next !== undefined && next !== seen.at(-1)) seen.push(next); };
        look();
        const way = ['train1', 'cliff1', 'huba1', 'out2', 'skinnr1', 'skinnr9', '+phase', 'pillars6', '+reaver', 'cathy5', '*cathy62', '+climb', 'tomb1', '+force', 'aluka43', 'aluka6', '+swim', 'hubb1', 'nighta1', 'nightb3', '+constrict', 'oracle1', 'chrono1'];
        for (const thing of way) {
            const power = ORDER.find(p => `+${p}` === thing);
            if (power) now.powers.push(power);
            else if (thing.startsWith('*')) now.lit.push(thing.slice(1));
            else now.marked.push(thing);
            look();
        }
        expect(seen).toEqual(order);
    });

    it('SR-17: a place he goes back to doesn’t undo a step, and a place alone ends no other chapter', () => {
        /* the game kept nothing for the lake, but it did for the halls after it */
        expect(nextIn(gameWith({ marked: ['huba1'] }))).toBe('through_stronghold');
        expect(nextIn(gameWith({ marked: ['cathy5'] }))).toBe('leave_underworld');
    });

    it('SR-23: a step at a door stays while he is before it, and goes once he is behind it', () => {
        /* the yard of the great door is on the way to the lake, long before he can pass its bars */
        for (const [powers, front, behind, step, after] of [
            [['phase'], SR_FRONTS.sanctuary, 'pillars6', 'enter_sanctuary', 'face_kain'],
            [['phase', 'reaver'], SR_FRONTS.cathedral, 'cathy5', 'reach_cathedral', 'open_pipes'],
        ] as const) {
            expect(nextIn(gameWith({ powers, marked: front }))).toBe(step);
            for (const here of front) expect([here, nextIn(gameWith({ powers, here }))]).toEqual([here, step]);
            expect(nextIn(gameWith({ powers, marked: [...front, behind] }))).toBe(after);
            expect(nextIn(gameWith({ powers, here: behind }))).toBe(after);
        }
    });

    it('SR-23: a step asks for souls only where there are some', () => {
        expect(steps.filter(s => /souls/.test(s.text)).map(s => s.locationId)).not.toContain('underworld');
        expect(steps.find(s => /souls/.test(s.text))?.id).toBe('reach_lake');
    });

    it("HONEST-01: the README's Caveats mark what no run has shown untested", () => {
        const readme = readReadme(new URL('./README.md', import.meta.url));
        const unseen = ['An upgrade picked up', 'A power or glyph learnt', 'A fight won', 'A step ticked'];
        for (const topic of unseen) expect(caveatAbout(readme, topic), topic).toContain('(untested)');
        expect(caveatsIn(readme)).toHaveLength(unseen.length);
    });

    it('SR-17: every step says first where it is, by the name on the Map', () => {
        for (const { id, text, locationId } of steps) {
            const name = SR_PLACES.find(p => p.id === locationId)?.name ?? '?';
            expect([id, text.startsWith(name)]).toEqual([id, true]);
        }
        const places = catalogue.collectibles.flatMap(({ entries = [] }) => entries).map(e => e.locationId);
        expect(places.filter(id => !SR_PLACES.some(p => p.id === id))).toEqual([]);
        expect(steps.filter(s => !s.done).map(s => s.id)).toEqual(['face_kain_again']);
    });

    it('SR-18: every upgrade, glyph, power and gate is in a list, ticked by its own mark alone', () => {
        expect(catalogue.collectibles.map(({ id, entries = [] }) => [id, entries.length])).toEqual([['powers', 7], ['health_upgrades', 15], ['glyphs', 6], ['glyph_upgrades', 5], ['gates', 14]]);
        const all = catalogue.collectibles.flatMap(({ entries = [] }) => entries);
        const none = gameWith({});
        expect(all.filter(e => !e.collectedBy || evaluate(e.collectedBy, none) !== 'unmet').map(e => e.id)).toEqual([]);
        const ticked = (state: GameState): string[] => all.filter(e => e.collectedBy && evaluate(e.collectedBy, state) === 'met').map(e => e.id);
        for (const { id } of SR_POWERS) expect(ticked(gameWith({ powers: [id] }))).toEqual([id]);
        for (const { level } of SR_GATES) expect(ticked(gameWith({ lit: [level] }))).toEqual([`gate_${level}`]);
        for (const { kind, number } of SR_UPGRADES) {
            const found = Array.from({ length: 832 }, (_, i) => (i === number >> 3 ? 1 << (number & 7) : 0));
            expect(ticked({ ...none, flagSets: { ...none.flagSets, found } })).toEqual([`${kind}_${number}`]);
        }
        for (const { id, bit } of SR_GLYPHS) expect(ticked({ ...none, flagSets: { ...none.flagSets, abilities: [0, 0, (1 << bit) >>> 16, 0] } })).toEqual([id]);
    });

    it('SR-19: names nobody the game brings on later, and shows no title of a chapter still to come', () => {
        expect(JSON.stringify(catalogue)).not.toMatch(/Melchiah|Zephon|Rahab|Dumah|Turel|Morlock|Ariel|Nupraptor|Moebius|Oracle|Serafan|Sarafan|[Bb]rother/);
        const start = gameWith({});
        expect(chapters.filter(c => isTold(start, c.revealWhen)).map(c => c.id)).toEqual(['first_steps']);
        expect(chapters.filter(c => isTold(gameWith({ powers: ['climb'] }), c.revealWhen)).map(c => c.id)).toEqual(['first_steps', 'sanctuary', 'cathedral', 'tomb']);
        /* before a game is played nothing is known, and the app would list every title: there are no chapters then */
        const title = srState(SR_TITLE, 0);
        guardNotNull(title, 'a title state');
        expect(walkthroughNow({ chapters }, title, createEvaluationContext(catalogue, title)).chapters).toEqual([]);
        expect(nextIn(title)).toBeUndefined();
        expect(walkthroughNow({ chapters }, start, createEvaluationContext(catalogue, start)).chapters.length).toBeGreaterThan(0);
        /* what a list's row says is told once it is had: at the strictest level only an upgrade, which is no secret, has a name */
        expect(catalogue.collectibles.filter(s => s.namesSafe).map(s => s.id)).toEqual(['health_upgrades', 'glyph_upgrades']);
    });
});

describe('Soul Reaver: the chat’s questions', () => {
    const asked = (state: GameState): string[] => catalogue.chips.filter(({ when }) => when === undefined || evaluate(when, state) === 'met').map(({ id }) => id);
    const sent = (state: GameState): string => srPack.describeState?.(state).join('\n') ?? '';
    const ALWAYS = ['stuck_here', 'whats_left'];
    /** Before each fight: the powers he has, what he has come to, and the fight's own place. */
    const FIGHTS: readonly (Made & { at: string; how: string })[] = [
        { powers: [], marked: ['skinnr9'], at: 'lair', how: 'lure it into the cage' },
        { powers: ['phase'], marked: ['pillars6'], at: 'sanctuary', how: 'He is open only while he gathers power' },
        { powers: ['phase', 'reaver'], lit: ['cathy62'], at: 'cathedral', how: 'Strike a leg when it sticks' },
        { powers: ['phase', 'reaver', 'climb'], marked: ['tomb1'], at: 'tomb', how: 'throw it into the water' },
        { powers: ['phase', 'reaver', 'climb', 'force'], marked: ['aluka6'], at: 'abbey', how: 'Shoot out its stained windows' },
        { powers: ['phase', 'reaver', 'climb', 'force', 'swim'], marked: ['nightb3'], at: 'ruins', how: 'Pull out the three spears' },
        { powers: ORDER, marked: ['chrono1'], at: 'far-halls', how: 'Three times, each higher up' },
    ];

    it('SR-24: has one for each fight, once he is before it and until it is won, with how it is won', () => {
        for (const [i, { at, how, ...made }] of FIGHTS.entries()) {
            const inPlace = (change: Made): GameState => ({ ...gameWith({ ...made, ...change }), locationId: at });
            const state = inPlace({});
            expect([at, asked(state)]).toEqual([at, [...ALWAYS, 'win_fight']]);
            expect(sent(state)).toContain('how the fight here is won: ');
            expect(sent(state)).toContain(how);
            const next = ORDER[i];
            const others = [inPlace({ marked: [], lit: [] }), ...(next ? [inPlace({ powers: [next] })] : [])];
            for (const other of others) {
                expect([at, asked(other)]).toEqual([at, ALWAYS]);
                expect(sent(other)).not.toContain('fight here');
            }
        }
        expect(asked({ ...gameWith({}), locationId: 'elsewhere' })).toEqual([]);
        expect(catalogue.chips.filter(({ prompt }) => prompt.includes('{location}'))).toEqual([]);
    });

    it('SR-24: tells where the upgrades of a place are that he can reach, and only counts the rest', () => {
        const at = (powers: readonly SrPower[], found: readonly number[] = [], locationId = 'necropolis'): GameState => {
            const state = gameWith({ powers });
            const marks = Array.from({ length: 832 }, (_, i) => found.filter(n => n >> 3 === i).reduce((so, n) => so | (1 << (n & 7)), 0));
            return { ...state, locationId, flagSets: { ...state.flagSets, found: marks } };
        };
        const upgrades = (state: GameState): string[] => srPack.describeState?.(state).filter(line => line.includes('upgrade')) ?? [];
        expect(upgrades(at([]))).toEqual(['upgrades here that wait for a power he hasn’t yet: 2']);
        expect(upgrades(at(['phase']))).toEqual([expect.stringContaining('a health upgrade he can reach here: At the bottom of the lake by the lair'), 'upgrades here that wait for a power he hasn’t yet: 1']);
        expect(upgrades(at(['phase', 'climb'], [859, 994]))).toEqual([]);
        /* one of the two powers it takes isn't enough */
        expect(upgrades(at(['climb'], [], 'ruined-city'))).toEqual(['upgrades here that wait for a power he hasn’t yet: 1']);
        expect(upgrades(at(['climb', 'force'], [], 'ruined-city'))).toEqual([expect.stringContaining('On top of the cliff')]);
    });
});
