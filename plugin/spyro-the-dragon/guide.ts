import type { Catalogue, Condition, ReferenceEntry, ReferenceSection, Walkthrough } from '@mabelguide/sdk';
import { SPYRO1_FIGHTS } from './notes/fights.js';
import { SPYRO1_HOW_TO } from './notes/how-to.js';
import { SPYRO1_LEVEL_NOTES, type Spyro1LevelNote } from './notes/levels.js';
import { SPYRO1_LAST_GATE, SPYRO1_PLACES, SPYRO1_WORLDS, spyro1Over, spyro1Visited, spyro1WorldAsks, type Spyro1Level } from './places.js';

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

/** The way to a level is its portal in the home; the last world's are shut until the level before it is over. */
function stepOf(home: Spyro1Level, level: Spyro1Level, isLast: boolean): Walkthrough['chapters'][number]['steps'][number] {
    const before = SPYRO1_PLACES[level.at - 1];
    const isShut = isLast && before !== undefined && before.kind !== 'home';
    return {
        id: `through_${level.id}`,
        title: TO_DO[level.kind](level),
        text: [`${home.name}, the portal to ${level.name}.`, SPYRO1_LEVEL_NOTES[level.id]?.way ?? '', ENDS[level.kind]].filter(Boolean).join(' '),
        locationId: home.id,
        pinId: `portal_${level.id}`,
        done: over(level),
        ...(isShut ? { revealWhen: { any: [level.id === 'twilight_harbor' ? { all: [over(before), GNEXUS_DRAGON] } : over(before), been(level)] } } : {}),
    };
}

const walkthrough: Walkthrough = {
    chapters: SPYRO1_WORLDS.flatMap(([home, ...levels], world): Walkthrough['chapters'] => {
        const title = CHAPTERS[world];
        if (!home || title === undefined) return [];
        const [next] = SPYRO1_WORLDS[world + 1] ?? [];
        const flights = levels.filter(({ kind }) => kind === 'flight');
        const isLast = next === undefined;
        const way = [...levels.filter(l => l.kind === 'level' && l.id !== SPYRO1_LAST_GATE), ...flights, ...levels.filter(l => l.kind === 'boss')];
        const chapter = {
            id: `world_${world + 1}`,
            title,
            ...(world === 0 ? {} : { revealWhen: been(home) }),
            steps: [
                ...(world === 0 ? [{ id: 'first_dragon', title: 'Free your first dragon', text: `${home.name}, right in front of you. Walk into the ring at the green statue’s feet.`, locationId: home.id, done: { counter: 'dragons', gte: 1 } }] : []),
                ...way.flatMap(level => [
                    stepOf(home, level, isLast),
                    ...(level.id === 'gnorc_cove' ? [{ id: 'free_gnexus_dragon', title: `Free the dragon in ${home.name}`, text: `${home.name}, the statue between the gates. The next gate opens once he is free and you have come home from ${level.name} by its whirlwind.`, locationId: home.id, pinId: 'thing_0', done: GNEXUS_DRAGON }] : []),
                ]),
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
    entries: SPYRO1_PLACES.flatMap((level): ReferenceEntry[] => {
        const note = SPYRO1_LEVEL_NOTES[level.id];
        const rows = HITS.flatMap(([hit, label]) => (note?.[hit] === undefined ? [] : [{ label, detail: note[hit] }]));
        return rows.length === 0 ? [] : [{ id: `enemies_${level.id}`, title: `In ${level.name}`, revealWhen: been(level), rows }];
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

export const SPYRO1_GUIDE: Pick<Catalogue, 'walkthrough' | 'reference'> = { walkthrough, reference: [howTo, enemies, bosses] };
