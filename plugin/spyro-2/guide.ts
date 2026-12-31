import type { Catalogue, Condition, ReferenceEntry, ReferenceSection, Walkthrough } from '@mabelguide/sdk';
import { SPYRO2_FIGHTS } from './notes/fights.js';
import { SPYRO2_HOW_TO } from './notes/how-to.js';
import { SPYRO2_LEVEL_NOTES } from './notes/levels.js';
import { SPYRO2_SKILL_POINTS } from './notes/skill-points.js';
import { SPYRO2_MOVES, spyro2Over, spyro2Place, SPYRO2_SKILLS_DONE, SPYRO2_TOLL_LIST, spyro2Visited, type Spyro2Level } from './places.js';

/*
 * The guide's words (`notes/`) as the app's pages: Missions goes through the three worlds in an order in which each way is open when it is
 * sent to, and Reference has the moves, the skill points and the bosses. What is left in a level is counted live (`left.ts`).
 */
type Step = Walkthrough['chapters'][number]['steps'][number];
const place = (id: string): Spyro2Level => {
    const level = spyro2Place(id);
    if (!level) throw new Error(`the guide has a level "${id}" the game has not`);
    return level;
};
const been = (level: Spyro2Level): Condition => ({ flag: spyro2Visited(level) });
const over = (level: Spyro2Level): Condition => ({ flag: spyro2Over(level) });

const TO_DO = {
    level: ({ name }: Spyro2Level) => `Get through ${name}`,
    boss: ({ name }: Spyro2Level) => `Beat the boss in ${name}`,
    speedway: ({ name }: Spyro2Level) => `Fly ${name}`,
    home: ({ name }: Spyro2Level) => name,
    park: ({ name }: Spyro2Level) => `Go to ${name}`,
};
const endOf = ({ kind, hasTalisman }: Spyro2Level): string => {
    if (kind === 'boss') return 'How he is beaten is in Reference, under Bosses.';
    if (kind === 'speedway') return 'Clear one of the four kinds of target before the time runs out. The rest can wait.';
    if (kind !== 'level') return '';
    return hasTalisman ? 'Its talisman is at the far end.' : 'Whoever needs you is at the far end.';
};

/** The one level he starts in, before he has seen its home. */
const FIRST = 'glimmer';
/** A boss is named once his gate is open: every talisman of the levels before him. */
const BOSS_GATE: Readonly<Record<string, Condition>> = { crushs_dungeon: { counter: 'talismans', gte: 6 }, gulps_overlook: { counter: 'talismans', gte: 14 } };
/** The portals that wait for orbs, which he may be short of when Next gets there. */
const ORB_GATES: readonly string[] = ['ocean_speedway', 'metro_speedway', 'cloud_temples', 'metropolis'];
const SHORT_OF_ORBS = 'Short of orbs? Side Quests says where some are left.';

function levelStep(home: Spyro2Level, id: string): Step {
    const level = place(id);
    const { way = '', through = '' } = SPYRO2_LEVEL_NOTES[id] ?? {};
    const gate = BOSS_GATE[id];
    const isFirst = id === FIRST;
    return {
        id: `through_${id}`,
        title: TO_DO[level.kind](level),
        text: [isFirst ? `${level.name}, where the game starts.` : `${home.name}. ${way}`, ORB_GATES.includes(id) ? SHORT_OF_ORBS : '', through, endOf(level)].filter(Boolean).join(' '),
        ...(isFirst ? { locationId: id } : { locationId: home.id, pinId: `portal_${id}` }),
        done: over(level),
        ...(gate ? { revealWhen: { any: [gate, been(level)] } } : {}),
    };
}

/** Where Moneybags teaches a move, and what the way on needs it for. */
const LEARN: Readonly<Record<string, readonly [title: string, where: string, why: string]>> = {
    move_swim: ['Learn to swim under water', 'Moneybags stands in the open past the broken bridge', 'The rest of this world is at the other end of a tunnel under water.'],
    move_climb: ['Learn to climb', 'Moneybags stands by the ladder on the left', 'The rest of this world is up there.'],
    move_headbash: ['Learn the headbash', 'Moneybags is down the path from where you come in', 'A rock shuts the way to the rest of this world.'],
};
function moveStep(home: Spyro2Level, id: string): Step {
    const [move, learn] = [SPYRO2_MOVES.find(m => m.id === id), LEARN[id]];
    const toll = move && SPYRO2_TOLL_LIST.get(move.toll);
    if (!toll || !learn) throw new Error(`nobody teaches ${id}`);
    const [title, where, why] = learn;
    return { id: `learn_${id}`, title, text: `${home.name}. ${where}, and wants ${toll.gems.toLocaleString('en-US')} gems for it. ${why} Short of gems? Side Quests says where some are left.`, locationId: home.id, pinId: `thing_${toll.thing}`, done: { counter: id, gte: 1 } };
}

/** The game's own number for the one at the door in the second home, who opens it. */
const DOOR = { orbs: 8, thing: 138 } as const;
const LAST_GATE_ORBS = 40;
const orbStep = (home: Spyro2Level, orbs: number, text: string, pinId: string): Step => ({ id: `find_${orbs}_orbs`, title: `Have ${orbs} orbs`, text: `${home.name}. ${text} Side Quests says where some are left.`, locationId: home.id, pinId, done: { counter: 'orbs', gte: orbs } });

/** What is done in each world, in order; a step is a level by its id, or a move, or the orbs a door wants. */
const WAYS: readonly (readonly [home: string, title: string, ...steps: string[]])[] = [
    ['summer_forest', 'First world', FIRST, 'idol_springs', 'colossus', 'move_swim', 'hurricos', 'sunny_beach', 'aquaria_towers', 'ocean_speedway', 'crushs_dungeon'],
    ['autumn_plains', 'Second world', 'skelos_badlands', 'crystal_glacier', 'breeze_harbor', 'zephyr', 'move_climb', 'scorch', 'fracture_hills', 'the_door', 'metro_speedway', 'magma_cone', 'shady_oasis', 'icy_speedway', 'gulps_overlook'],
    ['winter_tundra', 'Last world', 'mystic_marsh', 'cloud_temples', 'canyon_speedway', 'move_headbash', 'robotica_farms', 'metropolis', 'the_last_gate', 'riptos_arena'],
];
function stepOf(home: Spyro2Level, id: string): Step {
    if (id in LEARN) return moveStep(home, id);
    if (id === 'the_door') return orbStep(home, DOOR.orbs, 'A door shuts the way on past the portal to Scorch. The one who stands at it opens it once you have 8 orbs.', `thing_${DOOR.thing}`);
    if (id === 'the_last_gate') return orbStep(home, LAST_GATE_ORBS, 'The gate up the steps opens once you have 40 orbs.', 'portal_riptos_arena');
    return levelStep(home, id);
}

const walkthrough: Walkthrough = {
    chapters: [
        ...WAYS.map(([id, title, ...ids], world): Walkthrough['chapters'][number] => {
            const home = place(id);
            return { id: `world_${world + 1}`, title, ...(world === 0 ? {} : { revealWhen: been(home) }), steps: ids.map(step => stepOf(home, step)) };
        }),
        everything(place('winter_tundra'), place('dragon_shores'), place('riptos_arena')),
    ],
};

/** What is only for who finds more than the story asks. */
function everything(home: Spyro2Level, park: Spyro2Level, last: Spyro2Level): Walkthrough['chapters'][number] {
    const { way = '', through = '' } = SPYRO2_LEVEL_NOTES[park.id] ?? {};
    return { id: 'everything', title: 'Everything found', optional: true, revealWhen: over(last), steps: [{ id: `to_${park.id}`, title: TO_DO.park(park), text: `${home.name}. ${way} ${through}`, locationId: home.id, pinId: `portal_${park.id}`, done: been(park) }] };
}

const howTo: ReferenceSection = {
    id: 'how_to_play',
    title: 'How to Play',
    pad: 'ps',
    defaultOpen: false,
    entries: SPYRO2_HOW_TO.map(({ id, title, learned, lines, rows }) => ({ id: `how_${id}`, title, ...(learned ? { revealWhen: { counter: learned, gte: 1 } } : {}), ...(lines ? { notes: [...lines] } : {}), ...(rows ? { rows: rows.map(row => ({ ...row })) } : {}) })),
};

const bosses: ReferenceSection = {
    id: 'bosses',
    title: 'Bosses',
    badge: '',
    defaultOpen: false,
    entries: Object.entries(SPYRO2_FIGHTS).map(([id, { nudge, how }]): ReferenceEntry => ({ id: `boss_${id}`, title: `Fight: ${place(id).name}`, summary: nudge, revealWhen: been(place(id)), done: over(place(id)), notes: [...how] })),
};

/** Named as the game's own list names them, each once he has been in its level. */
const skillPoints: ReferenceSection = {
    id: 'skill_points',
    title: 'Skill points',
    intro: 'Feats the game keeps a list of. Each gives you a life, once. They are here for the levels you have been in.',
    badge: '',
    defaultOpen: false,
    entries: SPYRO2_SKILL_POINTS.map(({ at, level, name, words }): ReferenceEntry => ({ id: `skill_${at}`, title: `${name} (${place(level).name})`, revealWhen: been(place(level)), done: { bit: { set: SPYRO2_SKILLS_DONE, index: at, mask: 1 } }, notes: [words] })),
};

export const SPYRO2_GUIDE: Pick<Catalogue, 'walkthrough' | 'reference'> = { walkthrough, reference: [howTo, skillPoints, bosses] };
