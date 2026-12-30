import { checkCatalogue, createEvaluationContext, evaluate, getReferenceEntryStatus, namesMatcher, referenceNow, type GameState, type ReferenceEntry } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { CLAIRES_DISC, LEONS_DISC, seedRe2Console } from './console.fixtures.js';
import { RE2_SAVE, RE2_STATUS } from './addresses.js';
import { RE2_ALL_GROUPS } from './evidence.js';
import { RE2_ITEMS } from './items.js';
import { RE2_CREATURES, RE2_FIGHTS, RE2_PUZZLES } from './notes/manual-creatures.js';
import { RE2_HOW_TO } from './notes/manual-how-to.js';
import { RE2_PAPER_NOTES } from './notes/manual-papers.js';
import { RE2_CUSTOM_NOTES, RE2_KEY_NOTES, RE2_SUPPLY_NOTES, RE2_WEAPON_NOTES } from './notes/manual-things.js';
import { been, type Re2Sign, type Re2StoryId } from './notes/shape.js';
import { RE2_CHAPTERS } from './notes/walkthrough.js';
import { re2Pack } from './pack.js';
import { readRe2Raw } from './raw.js';
import { readRe2Floors } from './sheets.js';
import { re2State } from './source.js';
import { re2MarkOf } from './steps.js';

/* The Manual as the app draws it, over the made-up console. */

const { catalogue } = re2Pack;
const STORIES: readonly Re2StoryId[] = ['leon-a', 'claire-a', 'leon-b', 'claire-b'];
const NOTES = [...RE2_WEAPON_NOTES, ...RE2_SUPPLY_NOTES, ...RE2_KEY_NOTES];
const BANKS = { pickups: RE2_SAVE.pickups, latePickups: RE2_SAVE.latePickups, story: RE2_SAVE.story, scenes: RE2_SAVE.scenes, been: RE2_SAVE.roomsSeen } as const;

interface Moment {
    readonly story?: Re2StoryId;
    readonly signs?: readonly Re2Sign[];
    readonly item?: number;
    readonly boxed?: number;
    readonly isTitle?: boolean;
}
function stateAt({ story = 'leon-a', signs = [], item = 0, boxed = 0, isTitle = false }: Moment): GameState {
    const isClaire = story.startsWith('claire');
    const psx = seedRe2Console(isClaire ? CLAIRES_DISC : LEONS_DISC);
    psx.setStatus((isClaire ? RE2_STATUS.claire : 0) | (story.endsWith('b') ? RE2_STATUS.scenarioB : 0));
    psx.setSlots(RE2_SAVE.bag.at, [[2, 15], [item, item === 0 ? 0 : 1], [0, 0], [0, 0], [0, 0], [0, 0]]);
    /* the made-up box has shotgun shells in it, which name the weapon */
    psx.setSlots(RE2_SAVE.box.at, [[30, 3], [boxed, boxed === 0 ? 0 : 1]]);
    for (const sign of signs) psx.setMark(BANKS[sign.kind].at, re2MarkOf(sign));
    if (isTitle) psx.setSystem(0);
    const raw = readRe2Raw(psx.memory);
    const state = raw && re2State(raw, 1, () => readRe2Floors(psx.memory), RE2_ALL_GROUPS);
    if (!state) throw new Error('the made-up console gives no state');
    return state;
}
const drawnAt = (state: GameState): ReferenceEntry[] => referenceNow(catalogue.reference ?? [], state, createEvaluationContext(catalogue, state)).flatMap(s => s.entries);
const isTold = (entry: ReferenceEntry, state: GameState): boolean => entry.revealWhen === undefined || evaluate(entry.revealWhen, state, createEvaluationContext(catalogue, state)) === 'met';
/** What a player can open. */
const toldAt = (moment: Moment): string[] => {
    const state = stateAt(moment);
    return drawnAt(state).filter(e => isTold(e, state)).map(e => e.id);
};
const drawnIds = (story: Re2StoryId): string[] => drawnAt(stateAt({ story })).map(e => e.id);
const wordsOf = ({ title, summary, notes, rows }: ReferenceEntry): string => [title, summary, ...(notes ?? []), ...(rows ?? []).flatMap(r => [r.label, r.detail])].join(' ');

/* who is met and what becomes of them: nowhere, not even in an entry that waits */
const NOBODY = /\b(Ada|Sherry|Annette|Birkin|William|Irons|Marvin|Ben|Kendo|Tyrant|T-103|Mr\. ?X|betray\w*|self-destruct)\b/i;
/** Whose name the player reads before they have met anything. */
const TWISTS = /\b(train|laborator\w+|sewer|factory|virus|vaccine|claw|four arms|pipe|dies|explo\w+)\b/i;

describe('Resident Evil 2: the Manual', () => {
    it('RE2-28: is one the app takes, with How to Play first, on the PlayStation’s pad', () => {
        expect(checkCatalogue(catalogue)).toEqual([]);
        expect(catalogue.reference?.map(s => s.title)).toEqual(['How to Play', 'Weapons', 'Supplies', 'Keys and other things', 'Creatures', 'Fights', 'Puzzles', 'Papers']);
        expect(catalogue.reference?.[0]?.pad).toBe('ps');
        expect(RE2_HOW_TO[0]?.rows?.every(r => (r.buttons ?? []).length > 0)).toBe(true);
    });

    it('RE2-28: has every thing there is to carry in one entry, with a picture', () => {
        const covered = NOTES.flatMap(n => [n.item, ...(n.also ?? [])]);
        expect(new Set(covered).size).toBe(covered.length);
        expect(RE2_CUSTOM_NOTES.filter(n => !covered.includes(n.item))).toEqual([]);
        /* two pictures the program has a name for: no room of either disc puts them out, and no story step gives them */
        expect([...RE2_ITEMS.values()].filter(id => !covered.includes(id)).sort()).toEqual(['photo-a', 'photo-b']);
        const things = catalogue.reference?.flatMap(s => s.entries).concat(catalogue.itemGuide ?? []).filter(e => e.id.startsWith('thing_')) ?? [];
        expect(things.length).toBe(NOTES.length + RE2_CUSTOM_NOTES.length);
        const ids = new Set(RE2_ITEMS.values());
        expect(things.filter(e => !ids.has(e.item ?? e.icon ?? '')).map(e => e.id)).toEqual([]);
        expect(catalogue.items.filter(i => i.icon !== i.id)).toEqual([]);
    });

    it('RE2-29: on the title screen tells How to Play, the first weapons, supplies and the first creature, and nobody’s name in any entry', () => {
        const title = stateAt({ isTitle: true });
        const told = drawnAt(title).filter(e => isTold(e, title));
        const waits = told.filter(e => !/^(how|thing)_/.test(e.id)).map(e => e.id);
        expect(waits).toEqual(['creature_zombies']);
        const keys = RE2_KEY_NOTES.map(n => `thing_${n.item}`);
        expect(told.filter(e => keys.includes(e.id))).toEqual([]);
        expect(told.map(wordsOf).filter(w => TWISTS.test(w))).toEqual([]);
        expect((catalogue.reference ?? []).flatMap(s => [s.title, s.intro ?? '', ...s.entries.map(wordsOf)]).filter(w => NOBODY.test(w))).toEqual([]);
    });

    it('RE2-40: tells of a weapon once the player has had it, and of the ones a character starts with from the first minute', () => {
        const weapons = (ids: readonly string[]) => ids.filter(id => RE2_WEAPON_NOTES.some(n => `thing_${n.item}` === id));
        expect(weapons(toldAt({}))).toEqual(['thing_knife', 'thing_handgun-leon']);
        expect(weapons(toldAt({ story: 'claire-a' }))).toEqual(['thing_knife', 'thing_handgun-claire']);
        expect(weapons(toldAt({ item: 21 }))).toEqual(['thing_knife', 'thing_handgun-leon', 'thing_shotgun']);
        const waiting = catalogue.reference?.find(s => s.id === 'weapons')?.entries.filter(e => e.revealWhen !== undefined) ?? [];
        expect(waiting.length).toBeGreaterThan(8);
        for (const [number, id] of RE2_ITEMS) {
            const entry = waiting.find(e => e.id === `thing_${id}`);
            if (entry) expect(STORIES.some(story => toldAt({ story, item: number }).includes(entry.id)), id).toBe(true);
        }
    });

    it('RE2-40: tells what a weapon with its parts on is like on its own square, and ticks the weapon it was made from', () => {
        expect(catalogue.itemGuide?.map(e => e.item)).toEqual(['custom-handgun', 'custom-shotgun', 'custom-magnum']);
        const state = stateAt({ item: 8 });
        const entry = drawnAt(state).find(e => e.id === 'thing_shotgun');
        expect(entry?.item).toBe('shotgun');
        expect(entry && getReferenceEntryStatus(entry, state, createEvaluationContext(catalogue, state))).toBe('done');
    });

    it('RE2-29: lists nothing that only the other character has', () => {
        const [leon, claire] = [drawnIds('leon-a'), drawnIds('claire-a')];
        expect(leon).toContain('thing_shotgun');
        expect(leon).not.toContain('thing_grenade-launcher');
        expect(claire).toContain('thing_grenade-launcher');
        expect(claire).not.toContain('thing_shotgun');
        for (const story of STORIES) {
            const own = [...NOTES.map(n => ({ id: `thing_${n.item}`, stories: n.stories })), ...RE2_CREATURES.map(c => ({ id: `creature_${c.id}`, stories: c.stories })), ...RE2_FIGHTS.map(f => ({ id: `fight_${f.id}`, stories: f.stories }))];
            expect(own.filter(n => drawnIds(story).includes(n.id) !== (n.stories?.includes(story) ?? true)).map(n => n.id), story).toEqual([]);
        }
    });

    it('RE2-29: tells a key once it is carried, and after it is used where its taking is marked', () => {
        expect(toldAt({})).not.toContain('thing_special-key');
        expect(toldAt({ item: 83 })).toContain('thing_special-key');
        expect(toldAt({ signs: [{ kind: 'pickups', mark: 156 }] })).toContain('thing_special-key');
        expect(toldAt({ signs: [been('200')] })).not.toContain('thing_heart-key');
        for (const note of RE2_KEY_NOTES) {
            const story = note.stories?.[0] ?? 'leon-a';
            const number = [...RE2_ITEMS].find(([, id]) => id === note.item)?.[0];
            expect(toldAt({ story, item: number }), note.item).toContain(`thing_${note.item}`);
        }
    });

    it('RE2-29: tells of a creature, a paper, a fight and a puzzle once their room or step is come to', () => {
        for (const { id, metIn, stories } of RE2_CREATURES.filter(c => c.metIn.length > 0)) {
            const story = stories?.[0] ?? 'leon-a';
            expect(toldAt({ story }), id).not.toContain(`creature_${id}`);
            for (const room of metIn) expect(toldAt({ story, signs: [been(room)] }), `${id} ${room}`).toContain(`creature_${id}`);
        }
        for (const { number, room, stories, taken } of RE2_PAPER_NOTES) {
            const story = stories?.[0] ?? 'leon-a';
            expect(toldAt({ story }), String(number)).not.toContain(`paper_${number}`);
            for (const signs of [[been(room)], ...taken.map(t => [t])]) expect(toldAt({ story, signs }), String(number)).toContain(`paper_${number}`);
        }
        for (const { id, stories, from } of [...RE2_FIGHTS.map(f => ({ ...f, id: `fight_${f.id}` })), ...RE2_PUZZLES.map(p => ({ ...p, id: `puzzle_${p.id}` }))]) {
            for (const story of stories ?? STORIES) expect(toldAt({ story }), id).not.toContain(id);
            const signs = from.flatMap(step => stepSigns(step));
            expect((stories ?? STORIES).some(story => toldAt({ story, signs }).includes(id)), id).toBe(true);
        }
    });

    it('RE2-29: ticks the Grenade Launcher whatever is loaded in it, and nothing that only starts in the bag or is used up', () => {
        const isTicked = (id: string, item: number): boolean => {
            const state = stateAt({ story: 'claire-a', item });
            const entry = drawnAt(state).find(e => e.id === id);
            return entry !== undefined && getReferenceEntryStatus(entry, state, createEvaluationContext(catalogue, state)) === 'done';
        };
        const numberOf = (id: string): number => [...RE2_ITEMS].find(([, x]) => x === id)?.[0] ?? NaN;
        for (const id of ['grenade-launcher', 'grenade-launcher-flame', 'grenade-launcher-acid']) expect(isTicked('thing_grenade-launcher', numberOf(id)), id).toBe(true);
        expect(isTicked('thing_grenade-launcher', numberOf('bowgun'))).toBe(false);
        expect(isTicked('thing_bowgun', numberOf('bowgun'))).toBe(true);
        expect(isTicked('thing_ink-ribbon', numberOf('ink-ribbon'))).toBe(false);
    });

    it('RE2-51: a key stays ticked once it is used up, and a thing while it is in the box', () => {
        const statusOf = (id: string, moment: Moment) => {
            const state = stateAt(moment);
            const entry = drawnAt(state).find(e => e.id === `thing_${id}`);
            return entry && getReferenceEntryStatus(entry, state, createEvaluationContext(catalogue, state));
        };
        const numberOf = (id: string): number => [...RE2_ITEMS].find(([, x]) => x === id)?.[0] ?? NaN;
        const after = (mark: number): Moment => ({ signs: [{ kind: 'pickups', mark }] });
        expect(statusOf('red-key-card', {})).toBe('not_done');
        expect(statusOf('red-key-card', after(50))).toBe('done');
        expect(statusOf('red-key-card', { boxed: numberOf('red-key-card') })).toBe('done');
        expect(statusOf('magnum', {})).toBe('not_done');
        expect(statusOf('magnum', { boxed: numberOf('magnum') })).toBe('done');
        /* one mark, two keys: the unicorn's in the first story, the diamond's in Claire's second */
        for (const [story, had, not] of [['claire-a', 'unicorn-medal', 'diamond-key'], ['claire-b', 'diamond-key', 'unicorn-medal']] as const) {
            expect([statusOf(had, { ...after(104), story }), statusOf(not, { ...after(104), story })], story).toEqual(['done', 'not_done']);
            expect(toldAt({ ...after(104), story })).not.toContain(`thing_${not}`);
        }
    });

    it('RE2-51: the Blue Card Key ticks as the officer hands it over in the first stories, and as it is picked up in the second', () => {
        const ticks = (story: Re2StoryId, mark: number) => {
            const state = stateAt({ story, signs: [{ kind: 'pickups', mark }] });
            const entry = (catalogue.reference ?? []).flatMap(s => s.entries).find(e => e.id === 'thing_blue-key-card');
            return entry && getReferenceEntryStatus(entry, state, createEvaluationContext(catalogue, state));
        };
        for (const story of ['leon-a', 'claire-a'] as const) expect(ticks(story, 5), story).toBe('done');
        for (const story of ['leon-b', 'claire-b'] as const) expect([ticks(story, 5), ticks(story, 98)], story).toEqual(['not_done', 'done']);
    });

    it('RE2-51: bullets taken in Leon’s first story name no film, though a film has their mark in the others', () => {
        const isNamed = (story: Re2StoryId) => toldAt({ story, signs: [{ kind: 'pickups', mark: 117 }] }).includes('thing_film-a');
        expect((['leon-a', 'leon-b', 'claire-a', 'claire-b'] as const).filter(isNamed)).toEqual(['leon-b', 'claire-a', 'claire-b']);
    });

    it('RE2-29: folds away what is only for whoever opens it, under a line of its own', () => {
        const folded = (catalogue.reference ?? []).filter(s => ['Creatures', 'Fights', 'Puzzles', 'Papers'].includes(s.title)).flatMap(s => s.entries);
        expect(folded.length).toBeGreaterThan(30);
        /* the app draws an entry's notes open when it has no summary */
        expect(folded.filter(e => !e.summary || !e.notes?.length).map(e => e.id)).toEqual([]);
        for (const story of STORIES) {
            const lines = drawnAt(stateAt({ story })).filter(e => /^(fight|puzzle|creature)_/.test(e.id)).map(e => e.summary);
            expect(lines.filter((l, i) => lines.indexOf(l) !== i), story).toEqual([]);
        }
    });

    it('RE2-29: a paper is ticked by its own mark and no other', () => {
        const entry = catalogue.reference?.flatMap(s => s.entries).find(e => e.id === 'paper_107');
        const doneAfter = (signs: readonly Re2Sign[]) => {
            const state = stateAt({ signs });
            return entry?.done && evaluate(entry.done, state, createEvaluationContext(catalogue, state));
        };
        expect(doneAfter([been('201')])).toBe('unmet');
        expect(doneAfter([{ kind: 'pickups', mark: 94 }])).toBe('met');
    });

    it('RE2-29: a fight’s title and line say no more than where it is', () => {
        const enemies = namesMatcher(RE2_CREATURES.map(c => c.title));
        expect(RE2_FIGHTS.filter(f => enemies(`${f.title} ${f.summary}`) || !f.title.startsWith('Fight: '))).toEqual([]);
    });
});

/** The marks that end a step, by the pack's own list. */
function stepSigns(id: string): readonly Re2Sign[] {
    const step = RE2_CHAPTERS.flatMap(c => c.steps).find(s => s.id === id);
    if (!step) throw new Error(`no step ${id}`);
    if (step.done.length > 0) return step.done;
    if (step.orDone) return step.orDone;
    const at = RE2_CHAPTERS.flatMap(c => c.steps).filter(s => s.stories.some(x => step.stories.includes(x)));
    return stepSigns(at[at.indexOf(step) - 1]?.id ?? '');
}
