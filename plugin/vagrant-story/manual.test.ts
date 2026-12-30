import {
    createEvaluationContext,
    evaluate,
    packViewsFor,
    referenceFound,
    spoilerProblems,
    spoilerView,
    type GameState,
    type ReferenceEntry,
} from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { VS_ADDR } from './addresses.js';
import { VS_STORY_ORDER, VS_STORY_SECTION_ID, storyEntryId } from './manual.js';
import type { VsStoryStage } from './manual-text.js';
import { vsPack } from './pack.js';
import { seedWineCellarConsole } from './source.fixtures.js';
import { readVsRaw, vsState } from './source.js';
import { VS_TRACKED } from './evidence.js';

const cat = vsPack.catalogue;
const sections = cat.reference ?? [];
const section = (id: string) => {
    const s = sections.find(x => x.id === id);
    if (!s) throw new Error(`no Ref section ${id}`);
    return s;
};
const entry = (sectionId: string, id: string) => {
    const e = section(sectionId).entries.find(x => x.id === id);
    if (!e) throw new Error(`no entry ${id}`);
    return e;
};
const story = section(VS_STORY_SECTION_ID).entries;

const textOf = (e: ReferenceEntry) => [
    e.title,
    e.summary ?? '',
    e.where ?? '',
    ...(e.notes ?? []),
    ...(e.rows ?? []).flatMap(r => [r.label, r.detail]),
];
const MANUAL_IDS = ['backstory', VS_STORY_SECTION_ID, 'people', 'how_to_play'];
const MANUAL = MANUAL_IDS.map(section);
const ALL_TEXT = MANUAL.flatMap(s => [s.title, s.intro ?? '', ...s.entries.flatMap(textOf)]);

/*
 * The route's bosses in the order a playthrough beats them (TASVideos 6315M's snapshots and the
 * BradyGames walkthrough), each with one of its `enemyKillFlags` bits, written out rather than read
 * from items.ts. Guildenstern's is his first form's, the earliest his flag sets.
 */
const ROUTE = [
    ['minotaur', 114],
    ['dullahan', 108],
    ['golem', 126],
    ['dragon', 152],
    ['wyvern', 144],
    ['earth-dragon', 158],
    ['ogre-lord', 122],
    ['kali', 132],
    ['arch-dragon', 162],
    ['guildenstern', 171],
] as const;
type RouteBoss = (typeof ROUTE)[number][0];
const KILL_FLAG_WORDS = 9; /* source.ts reads 9 words of enemyKillFlags */

/* A save as the live pack reads it: the Wine Cellar console with exactly these bosses' bits set. */
function decodeSave(beaten: readonly RouteBoss[]): GameState {
    const psx = seedWineCellarConsole();
    for (let w = 0; w < KILL_FLAG_WORDS; w++) psx.writeU32(VS_ADDR.ENEMY_KILL_FLAGS + w * 4, 0);
    const words = new Map<number, number>();
    for (const [boss, bit] of ROUTE) {
        if (!beaten.includes(boss)) continue;
        const word = Math.floor(bit / 32);
        words.set(word, ((words.get(word) ?? 0) | (1 << (bit % 32))) >>> 0);
    }
    for (const [word, value] of words) psx.writeU32(VS_ADDR.ENEMY_KILL_FLAGS + word * 4, value);
    const raw = readVsRaw(psx.memory);
    if (!raw) throw new Error('expected a raw read');
    const state = vsState(raw, 0, VS_TRACKED);
    if (!state) throw new Error('expected a state');
    return state;
}

/* step n: the first n route bosses beaten */
const STEPS = ROUTE.map((_, i) => ROUTE.slice(0, i).map(([b]) => b)).concat([ROUTE.map(([b]) => b)]);
const upTo = (boss: RouteBoss) => {
    const i = ROUTE.findIndex(([b]) => b === boss);
    return ROUTE.slice(0, i + 1).map(([b]) => b);
};

const reveal = (e: ReferenceEntry, s: GameState) =>
    e.revealWhen ? evaluate(e.revealWhen, s, createEvaluationContext(cat, s)) : 'met';
const views = (e: ReferenceEntry, s: GameState) => {
    const ctx = createEvaluationContext(cat, s);
    return (['found', 'left', 'all'] as const).map(level =>
        spoilerView(level, {
            found: referenceFound(e, s, ctx),
            safe: e.revealWhen ? evaluate(e.revealWhen, s, ctx) : undefined,
            kind: 'title',
        }),
    );
};

/*
 * The turns of the story, each with the step (route bosses beaten) from which it is safe to tell,
 * written out here: the manor's end and Callo taken (1), Samantha, Duane and the Grimoire (5),
 * Rosencrantz (6), the false memory, Grissom and the Blades' pair (7), the heir, the city as the
 * Grimoire and Rosencrantz's end (9), the Blood-Sin and Samantha's fate (10).
 */
const TWISTS: ReadonlyArray<readonly [number, RegExp]> = [
    [1, /cult leader escapes|keep Ashley busy|Hardin|Joshua|Callo taken|cult’s prisoner|family Ashley lost/i],
    [5, /Samantha|Duane|Gran Grimoire|never to die|immortal/i],
    [6, /Rosencrantz|Another Riskbreaker|more of Leá Monde’s past/i],
    [7, /Grissom|demon|memory|false past|killing strangers|worked beside|Who Rosencrantz is|Ashley’s past|bears out|Tieger|Neesa/i],
    [9, /\bheir\b|into hearts|Rosencrantz is dead|killed by Sydney|itself the Gran Grimoire/i],
    [10, /Blood-Sin|Samantha died|meant it for Ashley|top of the cathedral/i],
];

/* each person met on the way, by bare name, and the step from which they may be named */
const NAMED_FROM: ReadonlyArray<readonly [string, number]> = [
    ['Hardin', 1],
    ['Joshua', 1],
    ['Samantha', 5],
    ['Duane', 5],
    ['Rosencrantz', 6],
    ['Grissom', 7],
    ['Tieger', 7],
    ['Neesa', 7],
];

describe("VS-01: Ref reads like the game's manual", () => {
    it('VS-01: keeps the pack’s own sections, then the manual’s in a manual’s order', () =>
        expect(sections.map(s => s.id)).toEqual(['combat_mechanics', 'lea_monde_areas', ...MANUAL_IDS]));

    it('VS-01: leaves no TODO in any entry', () => expect(ALL_TEXT.filter(t => /TODO/.test(t))).toEqual([]));

    it('VS-01: gives every person a one-line summary of 90 characters at most, without their own name', () => {
        const people = section('people').entries;
        for (const e of people) expect(e.summary, e.id).toMatch(/^[^\n]{1,90}$/);
        const names = (e: ReferenceEntry) => (e.title.split(',')[0] ?? e.title).split(/ and | /);
        const naming = (e: ReferenceEntry) => names(e).some(n => new RegExp(`\\b${n}\\b`).test(e.summary ?? ''));
        expect(people.filter(naming).map(e => e.id)).toEqual([]);
        expect(naming({ id: 'x', title: 'Jan Rosencrantz', summary: 'Rosencrantz is a stranger.' })).toBe(true);
    });

    it('VS-01: titles each part apart', () => expect(new Set(story.map(e => e.title)).size).toBe(story.length));

    it('VS-01: the pack’s text gives no gated title away', () => expect(spoilerProblems(cat)).toEqual([]));
});

describe('VS-02: the story so far opens boss by boss', () => {
    it('VS-02: tells the parts in the route’s order', () =>
        expect(story.map(e => e.id)).toEqual(
            (['manor', 'gates', 'blades', 'stranger', 'vision', 'colleague', 'cathedral', 'dome'] as const).map(storyEntryId),
        ));

    /* the boss each part opens on, written out */
    const OPENS: ReadonlyArray<readonly [VsStoryStage, RouteBoss]> = [
        ['manor', 'minotaur'],
        ['gates', 'minotaur'],
        ['blades', 'wyvern'],
        ['stranger', 'earth-dragon'],
        ['vision', 'ogre-lord'],
        ['colleague', 'ogre-lord'],
        ['cathedral', 'arch-dragon'],
        ['dome', 'guildenstern'],
    ];

    it.each(OPENS)('VS-02: %s opens once the %s is beaten, and not with every boss before it beaten', (stage, boss) => {
        const e = entry(VS_STORY_SECTION_ID, storyEntryId(stage));
        const through = upTo(boss);
        expect(reveal(e, decodeSave(through))).toBe('met');
        expect(reveal(e, decodeSave(through.slice(0, -1)))).toBe('unmet');
        /* the boss alone opens it: the gate is the one bit, not a chain */
        expect(reveal(e, decodeSave([boss]))).toBe('met');
    });

    it('VS-02: before its boss a part is a "?" at level 2 and nothing at level 1', () => {
        const fresh = decodeSave([]);
        for (const e of story) expect(views(e, fresh), e.id).toEqual(['withheld', 'masked', 'shown']);
    });

    it('VS-02: at every step of a playthrough, nothing shown tells a turn the save hasn’t reached', () => {
        const leaks: string[] = [];
        STEPS.forEach((beaten, step) => {
            const s = decodeSave(beaten);
            for (const sec of MANUAL) {
                for (const e of sec.entries) {
                    if (reveal(e, s) !== 'met') continue;
                    for (const t of textOf(e)) {
                        for (const [from, re] of TWISTS) if (step < from && re.test(t)) leaks.push(`${step} ${e.id}: ${t}`);
                        for (const [name, from] of NAMED_FROM) if (step < from && new RegExp(`\\b${name}\\b`).test(t)) leaks.push(`${step} ${e.id}: ${name}`);
                    }
                }
            }
        });
        expect(leaks).toEqual([]);
    });

    it('VS-02, VS-03: once shown at a step of the playthrough, an entry stays shown at every later step', () => {
        const closed: string[] = [];
        const shown = new Set<string>();
        STEPS.forEach((beaten, step) => {
            const s = decodeSave(beaten);
            for (const e of MANUAL.flatMap(sec => sec.entries)) {
                if (reveal(e, s) === 'met') shown.add(e.id);
                else if (shown.has(e.id)) closed.push(`${step} ${e.id}`);
            }
        });
        expect(closed).toEqual([]);
        expect(shown.size).toBe(MANUAL.flatMap(sec => sec.entries).length);
    });

    it('VS-02: the twist and name lists catch every line of each part at its own step, so a reworded line can’t slip past them', () => {
        const AT: Readonly<Record<VsStoryStage, number>> = { manor: 1, gates: 1, blades: 5, stranger: 6, vision: 7, colleague: 7, cathedral: 9, dome: 10 };
        /* lines that tell nothing a player hasn't been shown by then */
        const PLAIN = new Set(['', 'Their road leads to Leá Monde, and Ashley takes it.', 'What the Church is after', 'Callo and Hardin']);
        const uncaught: string[] = [];
        for (const stage of VS_STORY_ORDER) {
            const from = AT[stage];
            const res = [...TWISTS.filter(([f]) => f === from).map(([, re]) => re), ...NAMED_FROM.filter(([, f]) => f === from).map(([n]) => new RegExp(`\\b${n}\\b`))];
            for (const t of textOf(entry(VS_STORY_SECTION_ID, storyEntryId(stage)))) if (!PLAIN.has(t) && !res.some(re => re.test(t))) uncaught.push(`${stage}: ${t}`);
        }
        expect(uncaught).toEqual([]);
        expect(VS_STORY_ORDER).toHaveLength(Object.keys(AT).length);
    });

    it('VS-02: tells no end to the last fight', () =>
        expect(ALL_TEXT.filter(t => /defeat(s|ed)? (him|Guildenstern)|beats? (him|Guildenstern)|the city falls|collapse|escape(s|d)? the city|epilogue|ending/i.test(t))).toEqual([]));

    it('VS-02: no section’s heading or intro, always drawn, tells anything of the story', () => {
        const told = (t: string) => TWISTS.some(([, re]) => re.test(t)) || NAMED_FROM.some(([n]) => new RegExp(`\\b${n}\\b`).test(t));
        expect(sections.flatMap(s => [s.title, s.intro ?? '']).filter(told)).toEqual([]);
        const s = section(VS_STORY_SECTION_ID);
        expect([s.title, s.intro]).toEqual(['The Story So Far', 'Each part opens once your save has beaten the boss that comes after it.']);
    });
});

describe('VS-03: characters: the opening’s cast from the start, the rest as the story reaches them', () => {
    it('VS-03: names the cast in the order the story meets them', () =>
        expect(section('people').entries.map(e => e.title)).toEqual([
            'Ashley Riot',
            'Callo Merlose',
            'Sydney Losstarot',
            'Romeo Guildenstern',
            'Duke Bardorba',
            'Hardin, Sydney’s friend',
            'Joshua, the boy',
            'Samantha, of the Blades',
            'Duane, the priest',
            'Jan Rosencrantz, the stranger',
            'Grissom, the second priest',
            'Tieger and Neesa, the pair',
        ]));

    it('VS-03: shows Ashley, Callo, Sydney, Guildenstern and the duke from the start, at every level', () => {
        const s = decodeSave([]);
        for (const id of ['ashley', 'callo', 'sydney', 'guildenstern', 'bardorba'].map(p => `person_${p}`)) {
            expect(entry('people', id).revealWhen, id).toBeUndefined();
            expect(views(entry('people', id), s), id).toEqual(['shown', 'shown', 'shown']);
        }
    });

    /* each person met on the way, and the boss after their first scene */
    const MEETS: ReadonlyArray<readonly [string, RouteBoss]> = [
        ['hardin', 'minotaur'],
        ['joshua', 'minotaur'],
        ['samantha', 'wyvern'],
        ['duane', 'wyvern'],
        ['rosencrantz', 'earth-dragon'],
        ['grissom', 'ogre-lord'],
        ['tieger-neesa', 'ogre-lord'],
    ];

    it.each(MEETS)('VS-03: %s shows once the %s is beaten, and not before', (id, boss) => {
        const e = entry('people', `person_${id}`);
        const through = upTo(boss);
        expect(reveal(e, decodeSave(through))).toBe('met');
        expect(reveal(e, decodeSave(through.slice(0, -1)))).toBe('unmet');
        expect(views(e, decodeSave([]))).toEqual(['withheld', 'masked', 'shown']);
    });

    it('VS-03: the name list covers every person who waits', () =>
        expect(section('people').entries.filter(e => e.revealWhen).flatMap(e => (e.title.split(',')[0] ?? e.title).split(/ and | /)).filter(n => n !== 'Jan').sort()).toEqual(
            NAMED_FROM.map(([n]) => n).sort(),
        ));
});

describe('VS-04: how to play gives the PlayStation’s buttons the manual and the guide agree on', () => {
    it('VS-04: gives exactly these rows', () =>
        expect(entry('how_to_play', 'how_controls').rows?.map(r => `${r.label}: ${r.detail}`)).toEqual([
            'Walk: Directional buttons or left stick',
            'Climb: Directional buttons or left stick',
            'Pick a target: Directional buttons or left stick',
            'Draw your weapon: Circle',
            'Open the battle sphere: Circle',
            'Attack: Circle',
            'Confirm: Circle',
            'Back out: Cross',
            'Put your weapon away: Cross',
            'Open doors and chests: Cross',
            'Move cubes: Cross',
            'Jump: Square',
            'The menu: Triangle',
            'Chain Ability, as your blow lands: Circle, Triangle or Square, as you set them',
            'Defense Ability, as the enemy’s blow lands: Circle, Triangle or Square, as you set them',
            'Turn the map: L1 and R1',
            'The shortcut commands: L2',
            'The next target: L2',
            'Walk slowly: Hold R2',
            'Look around in first person: Start, or the right stick',
            'Zoom: Select',
        ]));

    it('VS-04: shows all of How to Play and the Backstory from the start', () =>
        expect([...section('how_to_play').entries, ...section('backstory').entries].filter(e => e.revealWhen).map(e => e.id)).toEqual([]));
});

describe('VS-05: the rest of the pack keeps the manual’s turns back too', () => {
    /* every string the pack draws outside the manual, but ids, conditions and pictures */
    const SKIP = new Set(['id', 'icon', 'flag', 'counter', 'has', 'locationId', 'item', 'needs', 'slots', 'counters', 'location']);
    const CONDITIONS = new Set(['done', 'revealWhen', 'collectedBy', 'when', 'availableWhen', 'hiddenWhen', 'failed']);
    function strings(v: unknown, out: string[]): string[] {
        if (typeof v === 'string') out.push(v);
        else if (Array.isArray(v)) for (const x of v) strings(x, out);
        else if (v && typeof v === 'object') {
            for (const [k, x] of Object.entries(v)) if (!SKIP.has(k) && !CONDITIONS.has(k)) strings(x, out);
        }
        return out;
    }
    const manualIds = new Set(MANUAL_IDS);
    const rest = { ...cat, reference: sections.filter(s => !manualIds.has(s.id)) };

    it('VS-05: no mission, section, chip or item text tells a turn or names a person met on the way', () => {
        const all = strings(rest, []);
        const told = all.filter(t => TWISTS.some(([, re]) => re.test(t)) || NAMED_FROM.some(([n]) => new RegExp(`\\b${n}\\b`).test(t)));
        expect(told).toEqual([]);
    });

    it('VS-05: the status strip and the AI’s state summary tell no turn, even with every boss beaten', () => {
        const state = decodeSave(ROUTE.map(([b]) => b));
        const views = packViewsFor(vsPack, state);
        const drawn = [...(vsPack.describeState?.(state) ?? []), ...strings(views.statusStrip ?? {}, [])];
        expect(drawn.length).toBeGreaterThan(1);
        expect(drawn.filter(t => TWISTS.some(([, re]) => re.test(t)) || NAMED_FROM.some(([n]) => new RegExp(`\\b${n}\\b`).test(t)))).toEqual([]);
    });

    it('VS-05: the check reads mission titles and chips', () => {
        const all = strings(rest, []);
        expect(all).toContain('Great Cathedral Dome');
        expect(all).toContain('My RISK is high');
    });
});
