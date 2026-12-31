import { createEvaluationContext, evaluate, findNextStep, getMissionStatus, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { consolePsx } from '../fake-psx.js';
import { FFIV_BUILD, FFIV_SAVE } from './addresses.js';
import { caveatAbout, caveatsIn, readReadme } from '../readme-sections.js';
import { seedFfivConsole } from './console.fixtures.js';
import { FFIV_ALL_GROUPS } from './evidence.js';
import { ffivHappened } from './marks.js';
import { FFIV_PEOPLE } from './names.js';
import { ffivPack } from './pack.js';
import { FFIV_PLACES, FFIV_WORLDS } from './places.js';
import { readFfivRaw } from './raw.js';
import { FFIV_SIDES } from './side-trips.js';
import { ffivSource, ffivState } from './source.js';
import { FFIV_STEPS, FFIV_STORY, FFIV_WALKTHROUGH, ffivReachedWhen, type FfivStep } from './story.js';

const { catalogue } = ffivPack;
const shown = FFIV_WALKTHROUGH.chapters.flatMap(chapter => chapter.steps);

/** The made-up game with these marks set, and no other. */
function marked(marks: readonly number[], psx = seedFfivConsole()): GameState {
    const bytes = Array.from({ length: FFIV_SAVE.eventBytes }, () => 0);
    for (const mark of marks) bytes[mark >> 3] = (bytes[mark >> 3] ?? 0) | (1 << (mark & 7));
    for (const [i, byte] of bytes.entries()) psx.put(FFIV_SAVE.events + i, 1, byte);
    const raw = readFfivRaw(psx.memory);
    const state = raw && ffivState(raw, 1, FFIV_ALL_GROUPS);
    if (!state) throw new Error('the made-up game gives no state');
    return state;
}
const first = ({ marks: [mark = -1] }: FfivStep): number => mark;
const after = (steps: readonly FfivStep[]): GameState => marked(steps.map(first));
const nextIn = (state: GameState): string | undefined => findNextStep(FFIV_WALKTHROUGH, state, createEvaluationContext(catalogue, state))?.step.id;
const said = ({ title, text }: FfivStep): string => `${title}. ${text}`;

describe('Final Fantasy IV’s story', () => {
    it('FF4-12: names each step in turn as its mark is set, and nothing once the story is over', () => {
        expect(catalogue.walkthrough).toBe(FFIV_WALKTHROUGH);
        expect(ffivSource.capabilities).toContain('objectives');
        expect(FFIV_STEPS.length).toBeGreaterThan(50);
        const wrong = FFIV_STEPS.flatMap((step, i) => (nextIn(after(FFIV_STEPS.slice(0, i))) === `step_${step.id}` ? [] : [step.id]));
        expect(wrong).toEqual([]);
        expect(nextIn(after(FFIV_STEPS))).toBeUndefined();
        expect(new Set(FFIV_STEPS.map(first)).size).toBe(FFIV_STEPS.length);
        expect(new Set(FFIV_STEPS.map(s => s.id)).size).toBe(FFIV_STEPS.length);
    });

    it('FF4-12: goes on past a step the game lets one pass by, and past a mark the story takes away again', () => {
        const stuck = FFIV_STEPS.flatMap((step, i) => {
            const state = after(FFIV_STEPS.slice(0, i + 2).filter(s => s !== step));
            const next = FFIV_STEPS[i + 2];
            return step.orNext && nextIn(state) !== (next && `step_${next.id}`) ? [step.id] : [];
        });
        expect(stuck).toEqual([]);
        expect(FFIV_STEPS.filter(s => s.orNext).length).toBeGreaterThan(8);
        const upTo = (id: string): number[] => FFIV_STEPS.slice(0, FFIV_STEPS.findIndex(s => s.id === id)).map(first);
        const [WELL, DOWN] = [0x30, 0x32];
        expect(nextIn(marked([...upTo('dwarves').filter(m => m !== WELL)]))).toBe('step_dwarves');
        expect(nextIn(marked([...upTo('lugae').filter(m => m !== WELL && m !== DOWN)]))).toBe('step_lugae');
    });

    it('FF4-14: offers nothing above while the story holds everybody under the ground', () => {
        const [FALCON, DRILL] = [0x39, 0x3d];
        const told = (marks: readonly number[]): string[] => catalogue.missions.filter(m => m.revealWhen === undefined || evaluate(m.revealWhen, marked(marks)) === 'met').map(m => m.id.slice('side_'.length));
        expect(told([FALCON, 0x3f, 0x1a])).toEqual(['asura', 'sylvan_house']);
        expect(told([FALCON, 0x3f, 0x1a, DRILL])).toEqual(['odin', 'asura', 'sylvan_house', 'pan', 'wake', 'rat_tail']);
        /* who waits below the castle does nothing until the Land of Summons has been seen */
        expect(told([FALCON, DRILL])).not.toContain('odin');
    });

    it('FF4-13: names no place in the title of a side trip or of what can be missed, for the app holds back a title that names one not reached', () => {
        const titles = [...catalogue.missions.map(m => m.title), ...catalogue.reference.filter(s => s.id === 'missable').flatMap(s => s.entries.map(e => e.title))];
        expect(titles.length).toBeGreaterThan(20);
        expect(titles.filter(title => FFIV_PLACES.some(({ name }) => title.toLowerCase().includes(name.toLowerCase())))).toEqual([]);
    });

    it('FF4-13: says from the save which places have been reached, and holds back no name for another that is part of it', () => {
        const reached = (state: GameState): string[] => [...FFIV_WORLDS, ...FFIV_PLACES].filter(({ id }) => {
            const { reachedWhen } = ffivReachedWhen(id);
            return reachedWhen !== undefined && evaluate(reachedWhen, state) === 'met';
        }).map(p => p.id);
        const atOnce = reached(marked([]));
        expect(atOnce.filter(id => !/^(overworld|underworld|moon|baron|chocobo-forest-\w+)$/.test(id))).toEqual([]);
        expect(atOnce).toHaveLength(9);
        const more = (marks: readonly number[]): string[] => reached(marked(marks)).filter(id => !atOnce.includes(id));
        expect(more([0x04])).toEqual(['castle-baron', 'mist']);
        expect(more([0x0d])).toEqual(['mist-cave']);
        expect(more([0x44])).toEqual(['land-of-summons']);
        /* once a place is reached by the story, no other's name that is part of its own holds it back */
        const held = FFIV_STEPS.flatMap((step, i) => {
            const there = reached(after(FFIV_STEPS.slice(0, i + 1)));
            const unreached = FFIV_PLACES.filter(p => !there.includes(p.id));
            const own = FFIV_PLACES.find(p => p.id === step.at);
            return own && unreached.some(p => own.name.includes(p.name)) ? [step.id] : [];
        });
        expect(held).toEqual([]);
        const every = new Set(reached(after(FFIV_STEPS)));
        expect(FFIV_STEPS.filter(s => !every.has(s.at)).map(s => s.id)).toEqual([]);
    });

    it('FF4-12: a step’s end, set at any earlier step, ends that step alone, but where the game lets one pass by', () => {
        /* the app takes a chapter as over with its last step */
        const lastOf = new Map(FFIV_STORY.flatMap(({ steps }) => steps.map(s => [s, steps.at(-1)] as const)));
        const jumped = FFIV_STEPS.flatMap((at, i) => FFIV_STEPS.slice(i + 1).flatMap((early, ahead) => {
            const isPassedBy = (at.orNext && ahead === 0) || lastOf.get(at) === early || at.marks.includes(first(early));
            const next = nextIn(marked([...FFIV_STEPS.slice(0, i), early].map(first)));
            return (next === `step_${at.id}`) === isPassedBy ? [`${early.id} at ${at.id}: ${next}`] : [];
        }));
        expect(jumped).toEqual([]);
        expect(FFIV_STEPS.filter(s => s.marks.length > 1).map(s => s.id)).toEqual(['well', 'way_down']);
        /* these kinds end more than themselves. Which of them the game's scripts keep from coming early: story.disc.test.ts; the other three wait on the only way there (README, Missions) */
        expect(FFIV_STEPS.filter(s => s.orNext).map(s => s.id)).toEqual(['house', 'cavern', 'cavern_out', 'hobs', 'ordeals', 'ordeals_up', 'ordeals_top', 'ordeals_bridge', 'troia', 'zot_doors', 'babil_up', 'sealed_wall']);
        expect(FFIV_STORY.map(c => c.steps.at(-1)?.id)).toEqual(['inn', 'cure', 'ship', 'elder_again', 'throne', 'airship', 'zot_out', 'tower_out', 'falcon', 'drill', 'last']);
        /* the necklace is still to fetch when the sickroom, open as early, was looked into first */
        const upTo = FFIV_STEPS.slice(0, FFIV_STEPS.findIndex(s => s.id === 'necklace')).map(first);
        expect(nextIn(marked([...upTo, 0x39]))).toBe('step_necklace');
        expect(nextIn(marked([...upTo, 0x39, 0x3a]))).toBe('step_sealed_door');
    });

    it('FF4-12: tells of a step, and of its chapter, only once the one before is over', () => {
        for (const [i, step] of FFIV_STEPS.entries()) {
            const now = after(FFIV_STEPS.slice(0, i));
            const open = shown.filter(s => s.revealWhen === undefined || evaluate(s.revealWhen, now) === 'met').map(s => s.id);
            expect(open, step.id).toEqual(FFIV_STEPS.slice(0, i + 1).map(s => `step_${s.id}`));
            const chapters = FFIV_WALKTHROUGH.chapters.filter(c => c.revealWhen === undefined || evaluate(c.revealWhen, now) === 'met').length;
            expect(chapters, step.id).toBe(FFIV_STORY.findIndex(c => c.steps.includes(step)) + 1);
        }
    });

    it('FF4-12: knows nothing of any step on the title, or while the marks aren’t read', () => {
        const raw = readFfivRaw(seedFfivConsole().memory);
        const unread = raw && ffivState(raw, 1, new Set([...FFIV_ALL_GROUPS].filter(g => g !== 'events')));
        const title = readFfivRaw(consolePsx(FFIV_BUILD).memory);
        for (const state of [unread, title && ffivState(title, 1)]) {
            if (!state) throw new Error('no state');
            expect([...new Set(shown.flatMap(s => (s.done ? [evaluate(s.done, state)] : [])))]).toEqual(['unknown']);
        }
    });

    it('FF4-12: gives every step a place the Map has', () => {
        const places = new Set<string | undefined>([...FFIV_PLACES, ...FFIV_WORLDS].map(p => p.id));
        expect(shown.filter(s => !places.has(s.locationId)).map(s => s.id)).toEqual([]);
        expect(shown.filter(s => s.pinId !== undefined).length).toBeGreaterThan(35);
    });

    it('FF4-13: a note, and what a side trip says, names no place the story has yet to come to but one there is something to go to for', () => {
        const [FALCON, LAND_OF_SUMMONS] = [0x39, 0x3f];
        const [missable] = catalogue.reference.filter(r => r.id === 'missable');
        const texts = [
            ...(missable?.entries ?? []).map(e => ({ id: e.id, at: '', from: e.revealWhen, said: [e.title, e.summary ?? '', ...(e.notes ?? [])].join(' ') })),
            ...FFIV_SIDES.map(s => ({ id: s.id, at: s.at, from: catalogue.missions.find(m => m.id === `side_${s.id}`)?.revealWhen, said: [s.title, s.detail, s.reward ?? ''].join(' ') })),
        ];
        expect(texts.length).toBeGreaterThan(20);
        const sideMarks = (marks: readonly number[]): number[] => {
            /* every side trip done as soon as it can be: a note is told no sooner */
            const all = [...marks, ...(marks.includes(FALCON) ? [LAND_OF_SUMMONS] : [])];
            for (let before = -1; before !== all.length; ) {
                before = all.length;
                for (const side of FFIV_SIDES) if (side.from.every(m => all.includes(m))) for (let m = 0; m < 256; m++) if (!all.includes(m) && JSON.stringify(side.done).includes(JSON.stringify(ffivHappened(m)))) all.push(m);
            }
            return all;
        };
        const stages = [...FFIV_STEPS.keys(), FFIV_STEPS.length].map(i => marked(sideMarks(FFIV_STEPS.slice(0, i).map(first))));
        const told = texts.flatMap(({ id, at, from, said: words }) => {
            const state = stages.find(s => from === undefined || evaluate(from, s) === 'met');
            if (!state) return [`${id} is never told`];
            const toGo = new Set(FFIV_SIDES.filter(s => s.from.every(m => evaluate(ffivHappened(m), state) === 'met')).map(s => s.at));
            return FFIV_PLACES.filter(p => p.id !== at && !toGo.has(p.id) && words.includes(p.name)).filter(p => {
                const { reachedWhen } = ffivReachedWhen(p.id);
                return reachedWhen === undefined || evaluate(reachedWhen, state) !== 'met';
            }).map(p => `${id} names ${p.name}`);
        });
        expect(told).toEqual([]);
    });

    it('HONEST-01: each thing no run has seen follow play is marked (untested) in Caveats', () => {
        const readme = readReadme(new URL('./README.md', import.meta.url));
        const unseen = ['Level, experience, most HP and most MP', 'What is worn', 'Who is in the party', 'Cecil’s, Rosa’s and Edge’s spells', 'The story’s marks no run saw set'];
        for (const topic of unseen) expect(caveatAbout(readme, topic), topic).toContain('(untested)');
        expect(caveatsIn(readme)).toHaveLength(unseen.length);
    });

    it('FF4-13: names nobody before the game has, and nobody in a title he hasn’t met', () => {
        const from = new Map<string, string>();
        for (const step of FFIV_STEPS) for (const name of new Set(FFIV_PEOPLE.filter(n => n !== ''))) if (new RegExp(`\\b${name}\\b`).test(said(step)) && !from.has(name)) from.set(name, step.id);
        expect(Object.fromEntries(from)).toEqual({ Tellah: 'lake', Rosa: 'zot_doors', Cecil: 'waterway', Cid: 'hook', Edge: 'babil_up' });
        /* who is fought is told only once it is opened */
        const [fights] = catalogue.reference.filter(r => r.id === 'story-fights');
        expect(fights?.defaultOpen).toBe(false);
        expect(fights?.entries.length).toBeGreaterThan(20);
        const names = FFIV_STEPS.flatMap(s => s.fights ?? []).map(f => f.name);
        for (const { title, summary } of fights?.entries ?? []) for (const name of names) expect(`${title} ${summary ?? ''}`).not.toContain(name);
    });
});

describe('what the story doesn’t ask for', () => {
    it('FF4-14: is told only once it can be done, and has a mark for its end', () => {
        const early = marked([]);
        expect(FFIV_SIDES.length).toBeGreaterThan(12);
        for (const { id } of FFIV_SIDES) {
            const mission = catalogue.missions.find(m => m.id === `side_${id}`);
            if (!mission?.revealWhen) throw new Error(`${id} is always told`);
            expect([evaluate(mission.revealWhen, early), evaluate(mission.done, early)], id).toEqual(['unmet', 'unmet']);
        }
    });

    it('FF4-14: says what is lost for good, and when', () => {
        const [KNIFE, PAN, WOKEN, SEEN, GIANT] = [0x4f, 0x4d, 0x4e, 0x1a, 0x48];
        const statusOf = (id: string, marks: readonly number[]) => {
            const mission = catalogue.missions.find(m => m.id === id);
            if (!mission) throw new Error(`no mission ${id}`);
            const state = marked(marks);
            return getMissionStatus(mission, state, createEvaluationContext(catalogue, state));
        };
        expect(statusOf('side_knife', [SEEN, PAN, WOKEN])).not.toBe('failed');
        expect(statusOf('side_knife', [SEEN, PAN, WOKEN, GIANT])).toBe('failed');
        expect(statusOf('side_knife', [SEEN, PAN, WOKEN, KNIFE, GIANT])).toBe('done');
        const missable = catalogue.reference.find(r => r.id === 'missable');
        expect(missable?.entries.filter(e => e.revealWhen === undefined).map(e => e.id)).toEqual(['missable_worn']);
    });
});
