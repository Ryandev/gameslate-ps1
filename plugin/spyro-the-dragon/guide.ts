import type { Catalogue, Condition, ReferenceEntry, ReferenceSection, Walkthrough } from '@mabelguide/sdk';
import { SPYRO1_FIGHTS } from './notes/fights.js';
import { SPYRO1_HOW_TO } from './notes/how-to.js';
import { SPYRO1_LEVEL_NOTES, type Spyro1LevelNote } from './notes/levels.js';
import { SPYRO1_BEFORE, SPYRO1_SCREEN, SPYRO1_SO_FAR, SPYRO1_WHO, type Spyro1Told } from './notes/story.js';
import { SPYRO1_HOLDS, SPYRO1_LAST_GATE, SPYRO1_MENUS_ID, SPYRO1_PLACES, SPYRO1_WORLDS, spyro1FoundAll, spyro1Home, spyro1Over, spyro1Place, spyro1Visited, spyro1WorldAsks, type Spyro1Level } from './places.js';

/*
 * The guide's words (`notes/`) as the app's pages: Missions goes from world to world in the game's order, and Reference has the
 * moves, who is in a level, and the bosses. What is left in a level he has been in is counted live (`left.ts`).
 */
const been = (level: Spyro1Level): Condition => ({ flag: spyro1Visited(level) });
const over = (level: Spyro1Level): Condition => ({ flag: spyro1Over(level) });

/** Never a world's name: the title of what is still to come would tell it. */
const CHAPTERS = ['First world', 'Second world', 'Third world', 'Fourth world', 'Fifth world', 'Last world'];
const TO_DO = {
    level: ({ name }: Spyro1Level) => `Get through ${name}`,
    boss: ({ name }: Spyro1Level) => `Beat ${name}`,
    flight: ({ name }: Spyro1Level) => `Fly ${name}`,
    home: ({ name }: Spyro1Level) => name,
};
const ENDS = {
    level: 'Free the dragons you meet, and take the whirlwind home at its end.',
    boss: 'How he is beaten is in Reference, under Bosses.',
    flight: 'Clear one of the four kinds of target before the time runs out. The rest can wait.',
    home: '',
};

/** The first gate of the last world asks for a dragon of the home as well. */
const GNEXUS_DRAGON: Condition = { counter: 'dragons_gnorc_gnexus', gte: 1 };
const LAST_HOME = SPYRO1_WORLDS.at(-1)?.[0]?.at;

/** From when a level can be told of: its world's home names it, but the last world's gates open one by one. */
export function spyro1Told(home: Spyro1Level, level: Spyro1Level): Condition {
    const before = SPYRO1_PLACES[level.at - 1];
    if (home.at !== LAST_HOME || level === home || !before || before.kind === 'home') return been(home);
    return { any: [level.id === 'twilight_harbor' ? { all: [over(before), GNEXUS_DRAGON] } : over(before), been(level)] };
}

/**
 * Once he has what the balloonist wants, the way on is Next, whatever is still to do here: that is in Side Quests then, and isn't asked of him again
 * when he comes back. What he has done stays in the list. With no game going there is nothing to go by, and the list is whole.
 */
function untilPaid(world: number, done: Condition): { when?: Condition } {
    const asks = spyro1WorldAsks(world);
    return asks ? { when: { any: [{ at: SPYRO1_MENUS_ID }, done, { not: { counter: asks.counter, gte: asks.gte } }] } } : {};
}

const LEFT = {
    dragons: ({ name }: Spyro1Level) => `Free the dragons left in ${name}`,
    treasure: ({ name }: Spyro1Level) => `Collect the treasure left in ${name}`,
    eggs: ({ name }: Spyro1Level) => `Win back the eggs left in ${name}`,
};
const holds = (what: 'dragons' | 'treasure' | 'eggs', { id }: Spyro1Level): boolean => {
    const [treasure = 0, dragons = 0, eggs = 0] = SPYRO1_HOLDS[id] ?? [];
    return { dragons, treasure, eggs }[what] > 0;
};

/**
 * Through with a world's levels and still short of its price, he is led to what he left: in this world first, then from the first on. Each place that holds
 * what the balloonist wants is a step until all of it is found, or he has enough. A flight that holds none of it isn't waited for.
 */
function leftBehind(world: number): Walkthrough['chapters'][number]['steps'] {
    const [asks, [home, ...levels] = []] = [spyro1WorldAsks(world), SPYRO1_WORLDS[world]];
    if (!asks || !home) return [];
    const isShort: Condition[] = [{ not: { at: SPYRO1_MENUS_ID } }, { not: { counter: asks.counter, gte: asks.gte } }, ...levels.filter(level => level.kind !== 'flight' || holds(asks.counter, level)).map(over)];
    return [home, ...levels, ...SPYRO1_WORLDS.slice(0, world).flat()].filter(level => holds(asks.counter, level)).flatMap((level): Walkthrough['chapters'][number]['steps'] => {
        const from = spyro1Home(level.number);
        if (!from) return [];
        const foundAll: Condition = { flag: spyro1FoundAll(asks.counter, level) };
        const flown = from === home ? '' : `The balloonist flies you back to ${from.name}.`;
        const way = level === from ? `${from.name} itself, outside the portals.` : `${from.name}, the portal to ${level.name}.`;
        return [{
            id: `more_${home.id}_${level.id}`,
            title: LEFT[asks.counter](level),
            text: [way, flown, level === from ? '' : (SPYRO1_LEVEL_NOTES[level.id]?.way ?? ''), `The balloonist in ${home.name} wants ${asks.words}.`].filter(Boolean).join(' '),
            locationId: from.id,
            ...(level === from ? {} : { pinId: `portal_${level.id}` }),
            /* he has been there; it is said for the names in it */
            revealWhen: been(from),
            done: foundAll,
            when: { all: [...isShort, { not: foundAll }] },
        }];
    });
}

/** The way to a level is its portal in the home; the last world's are shut until the level before it is over. */
function stepOf(home: Spyro1Level, level: Spyro1Level, world: number): Walkthrough['chapters'][number]['steps'][number] {
    const isShut = home.at === LAST_HOME && SPYRO1_PLACES[level.at - 1] !== home;
    return {
        id: `through_${level.id}`,
        title: TO_DO[level.kind](level),
        text: [`${home.name}, the portal to ${level.name}.`, SPYRO1_LEVEL_NOTES[level.id]?.way ?? '', ENDS[level.kind]].filter(Boolean).join(' '),
        locationId: home.id,
        pinId: `portal_${level.id}`,
        done: over(level),
        ...(isShut ? { revealWhen: spyro1Told(home, level) } : {}),
        ...untilPaid(world, over(level)),
    };
}

const walkthrough: Walkthrough = {
    chapters: SPYRO1_WORLDS.flatMap(([home, ...levels], world): Walkthrough['chapters'] => {
        const title = CHAPTERS[world];
        if (!home || title === undefined) return [];
        const [next] = SPYRO1_WORLDS[world + 1] ?? [];
        const flights = levels.filter(({ kind }) => kind === 'flight');
        const isLast = next === undefined;
        const asks = spyro1WorldAsks(world);
        /* where a flight holds nothing of what the balloonist wants, the way back to what does comes before it */
        const isFlightLast = asks !== undefined && !flights.some(flight => holds(asks.counter, flight));
        const way = [...levels.filter(l => l.kind === 'level' && l.id !== SPYRO1_LAST_GATE), ...(isFlightLast ? [] : flights), ...levels.filter(l => l.kind === 'boss')];
        const chapter = {
            id: `world_${world + 1}`,
            title,
            ...(world === 0 ? {} : { revealWhen: been(home) }),
            steps: [
                ...(world === 0 ? [{ id: 'first_dragon', title: 'Free your first dragon', text: `${home.name}, right in front of you. Walk into the ring at the green statue’s feet.`, locationId: home.id, done: { counter: 'dragons', gte: 1 } }] : []),
                ...way.flatMap(level => [
                    stepOf(home, level, world),
                    ...(level.id === 'gnorc_cove' ? [{ id: 'free_gnexus_dragon', title: `Free the dragon in ${home.name}`, text: `${home.name}, the statue between the gates. The next gate opens once he is free and you have come home from ${level.name} by its whirlwind.`, locationId: home.id, pinId: 'thing_0', done: GNEXUS_DRAGON }] : []),
                ]),
                ...leftBehind(world),
                ...(isFlightLast ? flights.map(flight => stepOf(home, flight, world)) : []),
                ...(next ? [{ id: `leave_${home.id}`, title: `Fly on from ${home.name}`, text: `${home.name}, at the balloon. The balloonist takes you to the next world once you have ${spyro1WorldAsks(world)?.words ?? ''}. He looks at the whole game’s count, so you needn’t finish everything here first, and he flies back too.`, locationId: home.id, done: been(next) }] : []),
            ],
        };
        return isLast ? [chapter, lastGate(home)] : [chapter];
    }),
};

/** What is only for who finds everything. */
function lastGate(home: Spyro1Level): Walkthrough['chapters'][number] {
    const [loot, boss] = [SPYRO1_PLACES.find(({ id }) => id === SPYRO1_LAST_GATE), SPYRO1_PLACES.find(({ id }) => id === 'gnasty_gnorc')];
    if (!loot || !boss) throw new Error('the last world has lost its last levels');
    return {
        id: 'everything',
        title: 'Everything found',
        optional: true,
        revealWhen: over(boss),
        steps: [
            { id: 'open_last_gate', title: 'Open the last gate', text: `${home.name}, the gate that is still shut. It opens once you have all there is before it: 12,000 treasure, 80 dragons and 12 eggs. Side Quests says where some are left.`, locationId: home.id, pinId: `portal_${loot.id}`, done: been(loot) },
            { id: `through_${loot.id}`, title: 'Take the loot behind the last gate', text: `${home.name}, through the last gate. ${SPYRO1_LEVEL_NOTES[loot.id]?.way ?? ''}`, locationId: home.id, pinId: `portal_${loot.id}`, revealWhen: been(loot), done: over(loot) },
        ],
    };
}

/** A part of the tale or a person, once he has come to it. */
function toldEntry(kind: string, { id, title, lines, been: at, over: won }: Spyro1Told): ReferenceEntry {
    const [there, beaten] = [at, won].map(level => (level === undefined ? undefined : spyro1Place(level)));
    const revealWhen = beaten ? over(beaten) : there && been(there);
    return { id: `${kind}_${id}`, title, notes: [...lines], ...(revealWhen ? { revealWhen } : {}) };
}
const before: ReferenceSection = { id: 'backstory', title: 'What came before', badge: '', defaultOpen: false, entries: SPYRO1_BEFORE.map(told => toldEntry('before', told)) };
const soFar: ReferenceSection = { id: 'story_so_far', title: 'The story so far', badge: '', defaultOpen: false, entries: SPYRO1_SO_FAR.map(told => toldEntry('story', told)) };
const people: ReferenceSection = { id: 'people', title: 'Who is who', badge: '', defaultOpen: false, entries: SPYRO1_WHO.map(told => toldEntry('who', told)) };
const onScreen: ReferenceSection = {
    id: 'on_screen',
    title: 'On the screen',
    defaultOpen: false,
    entries: SPYRO1_SCREEN.map(({ id, title, rows, lines }) => ({ id: `screen_${id}`, title, ...(lines ? { notes: [...lines] } : {}), ...(rows ? { rows: rows.map(({ label, detail }) => ({ label, detail })) } : {}) })),
};

const howTo: ReferenceSection = {
    id: 'how_to_play',
    title: 'How to Play',
    pad: 'ps',
    defaultOpen: false,
    entries: SPYRO1_HOW_TO.map(({ id, title, lines, rows }) => ({ id: `how_${id}`, title, ...(lines ? { notes: [...lines] } : {}), ...(rows ? { rows: rows.map(row => ({ ...row })) } : {}) })),
};

const HITS: readonly (readonly [keyof Spyro1LevelNote, string])[] = [['flame', 'Flame'], ['charge', 'Charge'], ['either', 'Flame or charge'], ['other', 'Otherwise']];

/** Who is in a level, once he has been there. A title that was the level's bare name would hold that name back in Missions too. */
const enemies: ReferenceSection = {
    id: 'enemies',
    title: 'Enemies by level',
    intro: 'What works on whom, in the levels you have been in.',
    badge: '',
    defaultOpen: false,
    filters: [
        {
            id: 'world',
            label: 'World',
            startsOnHere: true,
            choices: SPYRO1_WORLDS.flatMap(([home, ...levels]) => (home ? [{ id: home.id, label: home.name, locationIds: [home.id, ...levels.map(l => l.id)], revealWhen: been(home) }] : [])),
        },
        { id: 'hit', label: 'What beats them', choices: HITS.map(([id, label]) => ({ id, label })) },
    ],
    entries: SPYRO1_PLACES.flatMap((level): ReferenceEntry[] => {
        const note = SPYRO1_LEVEL_NOTES[level.id];
        const rows = HITS.flatMap(([hit, label]) => (note?.[hit] === undefined ? [] : [{ label, detail: note[hit] }]));
        const filters = { world: SPYRO1_WORLDS.flatMap(([home, ...levels]) => (home && [home, ...levels].includes(level) ? [home.id] : [])), hit: HITS.filter(([hit]) => note?.[hit] !== undefined).map(([hit]) => hit) };
        return rows.length === 0 ? [] : [{ id: `enemies_${level.id}`, title: `Enemies: ${level.name}`, revealWhen: been(level), filters, rows }];
    }),
};

const bosses: ReferenceSection = {
    id: 'bosses',
    title: 'Bosses',
    badge: '',
    defaultOpen: false,
    entries: SPYRO1_PLACES.flatMap((level): ReferenceEntry[] => {
        const fight = SPYRO1_FIGHTS[level.id];
        return fight ? [{ id: `boss_${level.id}`, title: `Fight: ${level.name}`, summary: fight.nudge, revealWhen: been(level), done: over(level), notes: [...fight.how] }] : [];
    }),
};

export const SPYRO1_GUIDE: Pick<Catalogue, 'walkthrough' | 'reference'> = { walkthrough, reference: [soFar, before, people, howTo, onScreen, enemies, bosses] };
