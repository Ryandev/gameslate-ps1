import {
    createEvaluationContext,
    evaluate,
    referenceFound,
    spoilerView,
    type GameState,
    type ReferenceEntry,
} from '@gameslate/sdk';
import { describe, expect, it } from 'vitest';
import { LOM_STORY_ORDER, LOM_STORY_REACH, LOM_STORY_SECTION_ID, storyEntryId } from './manual.js';
import { LOM_TRACKED } from './evidence.js';
import { LOM_EVENTS } from './items.js';
import { lomPack } from './pack.js';

const cat = lomPack.catalogue;
const section = (id: string) => {
    const s = cat.reference.find(x => x.id === id);
    if (!s) throw new Error(`no Ref section ${id}`);
    return s;
};
const story = section(LOM_STORY_SECTION_ID).entries;

const reveal = (e: ReferenceEntry | undefined, s: GameState) => {
    if (!e) throw new Error('no entry');
    return e.revealWhen ? evaluate(e.revealWhen, s, createEvaluationContext(cat, s)) : 'met';
};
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

/* every text the Ref draws: section titles and intros, entries' titles, lines and rows */
const textOf = (e: ReferenceEntry) => [
    e.title,
    e.summary ?? '',
    e.where ?? '',
    ...(e.notes ?? []),
    ...(e.rows ?? []).flatMap(r => [r.label, r.detail]),
];
const ALL_TEXT = cat.reference.flatMap(s => [s.title, s.intro ?? '', ...s.entries.flatMap(textOf)]);

/* a save in Home: the shipped decode leaves the Events' flags out (source.test.ts, HONEST-02),
 * so `events` absent is the shipped state, and a record of flags the state once they're read */
const save = (events?: Readonly<Record<string, boolean>>): GameState => ({
    phase: 'in_stage',
    provenance: { source: 'ram', asOf: 1 },
    locationId: 'home',
    position: null,
    objectives: {},
    flags: { placed_artifact_mailbox: true, ...events },
});
/* every Event's flags, each done but the final story's (id 20) unless `finalDone` */
const eventsRead = (finalDone: boolean) =>
    Object.fromEntries(
        LOM_EVENTS.flatMap(ev => {
            const done = ev.eventId === 20 ? finalDone : true;
            return [
                [ev.doneFlagId, done],
                [ev.activeFlagId, false],
            ];
        }),
    );

describe("LOM-01: Ref reads like the game's manual", () => {
    it('LOM-01: keeps the pack’s own sections, then the manual’s in a manual’s order', () =>
        expect(cat.reference.map(s => s.id)).toEqual([
            'land_make_and_mana',
            'mana_spirits',
            'fadiel_lands',
            'all_locations',
            'backstory',
            'story_so_far',
            'people',
            'how_to_play',
        ]));

    it('LOM-01: leaves no TODO in any entry', () => expect(ALL_TEXT.filter(t => /TODO/.test(t))).toEqual([]));

    it('LOM-01: gives every person a one-line summary of 80 characters at most', () => {
        for (const e of section('people').entries) expect(e.summary, e.id).toMatch(/^[^\n]{1,80}$/);
    });

    it('LOM-01: names no person in their own summary (the title is drawn above it)', () => {
        const people = section('people').entries;
        expect(people.length).toBe(10);
        expect(people.filter(e => (e.summary ?? '').toLowerCase().includes(e.title.toLowerCase())).map(e => e.id)).toEqual([]);
    });
});

describe('LOM-02: the story so far waits for a proven read', () => {
    it('LOM-02: tells the opening, the three arcs and the final story, in that order', () =>
        expect(story.map(e => e.id)).toEqual((['home', 'jumi', 'faerie-war', 'dragons', 'mana-tree'] as const).map(storyEntryId)));

    it('LOM-02: tells the opening from the start and holds every later part on the final story’s Event', () => {
        expect(story.map(e => e.revealWhen)).toEqual([
            undefined,
            ...LOM_STORY_ORDER.slice(1).map(() => ({ flag: 'event_done_20' })),
        ]);
        expect(Object.keys(LOM_STORY_REACH)).toEqual([...LOM_STORY_ORDER]);
    });

    /* the shared gate opens all three arcs at the end, played or not: fine while it never holds,
     * wrong once the Events are read, so lifting the group fails here until each arc has its own */
    it('LOM-02: uses the one shared gate only while the Events are unread', () => {
        const arcs = story.slice(1, 4).map(e => JSON.stringify(e.revealWhen));
        expect({
            eventsTracked: LOM_TRACKED.has('events'),
            arcsShareOneGate: new Set(arcs).size === 1,
            introSaysUnread: /can’t yet tell/.test(section(LOM_STORY_SECTION_ID).intro ?? ''),
        }).toEqual({ eventsTracked: false, arcsShareOneGate: true, introSaysUnread: true });
    });

    it('LOM-02: as shipped (the Events unread), holds every later part back: "?" at level 2, nothing at level 1', () => {
        const s = save();
        const [first, ...rest] = story;
        if (!first) throw new Error('no story');
        expect(views(first, s)).toEqual(['shown', 'shown', 'shown']);
        for (const e of rest) {
            expect(reveal(e, s), e.id).toBe('unknown');
            expect(views(e, s), e.id).toEqual(['withheld', 'masked', 'shown']);
        }
    });

    it('LOM-02: once the Events are read, opens the later parts when the final story is done and not before', () => {
        for (const e of story.slice(1)) {
            expect(reveal(e, save(eventsRead(false))), e.id).toBe('unmet');
            expect(reveal(e, save(eventsRead(true))), e.id).toBe('met');
        }
    });

    /* what the arcs and the final story keep back: names and turns the manual never prints */
    const TWISTS = /Sandra|Blackpearl|Florina|Bejeweled|Matilda|Irwin|Lucemia|Drakonis|Vadise|Deathbringer|Goddess|Sword of Mana|Cage of Dreams|die[sd]?\b|death|killed|corrupt|rotten|sister|brother/i;

    it('LOM-02: names no twist in the always-shown text (backstory, the opening, characters, how to play)', () => {
        const shown = [
            ...['backstory', 'people', 'how_to_play'].flatMap(id => [section(id).intro ?? '', ...section(id).entries.flatMap(textOf)]),
            section(LOM_STORY_SECTION_ID).intro ?? '',
            ...story.filter(e => !e.revealWhen).flatMap(textOf),
        ];
        expect(shown.filter(t => TWISTS.test(t))).toEqual([]);
    });

    it('LOM-02: the twist list does catch the held-back parts (each arc and the last story)', () => {
        for (const e of story.filter(x => x.revealWhen)) expect(textOf(e).some(t => TWISTS.test(t)), e.id).toBe(true);
    });
});

describe('LOM-03: characters are the manual’s own', () => {
    it('LOM-03: names Li’l Cactus and the manual’s nine party members, in its order', () =>
        expect(section('people').entries.map(e => e.title)).toEqual([
            'Li’l Cactus',
            'Niccolo',
            'Daena',
            'Pearl',
            'Elazul',
            'Escad',
            'Sierra',
            'Larc',
            'Lisa',
            'Bud',
        ]));

    it('LOM-03: shows each at every level, as the manual names them all', () => {
        const s = save();
        for (const e of section('people').entries) {
            expect(e.revealWhen, e.id).toBeUndefined();
            expect(views(e, s), e.id).toEqual(['shown', 'shown', 'shown']);
        }
    });
});

describe('LOM-04: how to play names the PlayStation’s buttons the sources agree on', () => {
    const howText = section('how_to_play').entries.flatMap(textOf);

    it('LOM-04: gives exactly the agreed rows, no more', () =>
        expect(section('how_to_play').entries.map(h => [h.id, h.rows?.map(r => `${r.label}: ${r.detail}`) ?? []])).toEqual([
            [
                'how_controls',
                [
                    'Move: Directional buttons or left stick',
                    'Talk: Cross',
                    'Look: Cross',
                    'Choose: Cross',
                    'Open the menu: Start',
                    'Special Technique or magic, in battle: L1, L2, R1 or R2, as set in the menu',
                    'Turn the menu’s pages: L1 or R1',
                    'Help, on the World Map: Select',
                    'Back to the title screen: L1, L2, R1, R2, Start and Select together',
                ],
            ],
            ['how_land-make', []],
            ['how_mana', []],
            ['how_battles', []],
            ['how_home', []],
        ]));

    /* the face buttons the manual's scan doesn't name legibly (README, Limitations) */
    it('LOM-04: names no Circle, Square or Triangle anywhere in How to Play', () =>
        /* lower-case "square" stays allowed: Land Make's grid has squares */
        expect(howText.filter(t => /Circle|Square|Triangle|circle|triangle|square button|[○△□◯]/.test(t))).toEqual([]));
});
