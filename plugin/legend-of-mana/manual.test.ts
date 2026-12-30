import fs from 'node:fs';
import {
    createEvaluationContext,
    evaluate,
    getMissionReach,
    GameManifestSchema,
    referenceFound,
    spoilerView,
    type GameState,
    type ReferenceEntry,
} from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { LOM_STORY_ORDER, LOM_STORY_REACH, LOM_STORY_SECTION_ID, storyEntryId } from './manual.js';
import { LOM_ARTIFACTS, LOM_EVENTS } from './items.js';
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

/* a save in Home, with the flags the Events read as; none while they can't be read */
const save = (events?: Readonly<Record<string, boolean>>): GameState => ({
    phase: 'in_stage',
    provenance: { source: 'ram', asOf: 1 },
    locationId: 'home',
    position: null,
    objectives: {},
    flags: { placed_artifact_mailbox: true, ...events },
});
/* every Event's flags, only `done` of them done */
const eventsRead = (...done: number[]) =>
    Object.fromEntries(
        LOM_EVENTS.flatMap(ev => [
            [ev.doneFlagId, done.includes(ev.eventId)],
            [ev.activeFlagId, false],
            [ev.failedFlagId, false],
        ]),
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

    it('LOM-02: tells the opening from the start, and each tale only once its own last Event is over', () => {
        expect(Object.keys(LOM_STORY_REACH)).toEqual([...LOM_STORY_ORDER]);
        const told = (state: GameState) => story.filter(e => !e.revealWhen || evaluate(e.revealWhen, state) === 'met').map(e => e.id);
        expect(told(save(eventsRead()))).toEqual(['story_home']);
        expect(told(save(eventsRead(36)))).toEqual(['story_home', 'story_jumi']);
        expect(told(save(eventsRead(16)))).toEqual(['story_home', 'story_faerie-war']);
        expect(told(save(eventsRead(43)))).toEqual(['story_home', 'story_dragons']);
        expect(told(save(eventsRead(20)))).toEqual(['story_home', 'story_mana-tree']);
        /* a tale that ended badly has ended too */
        for (const [id, tale] of [[36, 'jumi'], [16, 'faerie-war'], [43, 'dragons']] as const) {
            const failed = { ...eventsRead(), [`event_failed_${id}`]: true };
            expect(told(save(failed))).toEqual(['story_home', `story_${tale}`]);
        }
        /* begun again after the ending: the Events are cleared, the save says it was finished */
        expect(told(save({ ...eventsRead(), newGamePlus: true }))).toEqual(['story_home', 'story_mana-tree']);
    });

    it('LOM-02: before the Events can be read (no game loaded), holds every later part back: "?" at level 2, nothing at level 1', () => {
        const s = save();
        const [first, ...rest] = story;
        if (!first) throw new Error('no story');
        expect(views(first, s)).toEqual(['shown', 'shown', 'shown']);
        for (const e of rest) {
            expect(reveal(e, s), e.id).toBe('unknown');
            expect(views(e, s), e.id).toEqual(['withheld', 'masked', 'shown']);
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

describe('LOM-20: Missions before any Event can be read', () => {
    /* as the page's MissionList draws a mission */
    const drawn = (state: GameState, level: 'found' | 'left') => {
        const ctx = createEvaluationContext(cat, state);
        return cat.missions.map(m => {
            const reach = getMissionReach(m, state, ctx);
            return spoilerView(level, {
                found: reach === 'reached' ? 'met' : reach === 'ahead' ? 'unmet' : 'unknown',
                ...(m.revealWhen ? { safe: evaluate(m.revealWhen, state, ctx) } : {}),
                kind: 'title',
            });
        });
    };

    it.each([
        ['found', 'withheld'],
        ['left', 'masked'],
    ] as const)('LOM-20: at level %s the title screen names no Event', (level, view) => {
        const title: GameState = { ...save(), phase: 'title', locationId: 'menus', flags: {} };
        expect(drawn(title, level)).toEqual(LOM_EVENTS.map(() => view));
        /* and one the game's own list has is named */
        expect(drawn(save({ ...eventsRead(), event_active_07: true }), level).filter(v => v === 'shown')).toHaveLength(1);
    });
});

describe('LOM-23: a Land the hero has placed is named on any device', () => {
    const { locations } = GameManifestSchema.parse(
        JSON.parse(fs.readFileSync(new URL('../registry/games/legend-of-mana/manifest.json', import.meta.url), 'utf8')),
    );

    it.each(LOM_ARTIFACTS.map(a => [a.landName, a.id] as const))('%s is reached once its Artifact is placed', (name, artifactId) => {
        const land = Object.values(locations).find(l => l.name === name);
        expect(land?.reachedWhen).toEqual({ flag: `placed_${artifactId}` });
    });

    it('the places no Artifact makes say nothing', () =>
        expect(Object.keys(locations).filter(id => !locations[id]?.reachedWhen)).toEqual(['the-flames', 'world-map', 'cutscene', 'menus']));

    /* the app holds back a title that names a place not reached, and a new hero has only Home */
    it("the story's opening names no place but Home in its title", () =>
        expect(LOM_ARTIFACTS.filter(a => a.landName !== 'Home' && story[0]?.title.includes(a.landName))).toEqual([]));
});
