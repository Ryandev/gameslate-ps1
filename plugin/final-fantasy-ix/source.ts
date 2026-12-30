import type { GameState } from '@mabelguide/sdk';
import type { GamePlugin } from '@mabelguide/sdk/plugin';
import { FF9_BUILDS, FF9_MARKS, FF9_PROGRAM, FF9_WORN, type Ff9Build } from './addresses.js';
import { FF9_TRACKED, type Ff9EvidenceGroup } from './evidence.js';
import { FF9_ITEM_NAMES, FF9_KEY_ITEM_NAMES, ff9PersonOf } from './names.js';
import { FF9_GAME_ID, FF9_MARKS_SET, FF9_MENUS_ID, ff9FieldLocation, ff9Room, FF9_WORLD_ID } from './places.js';
import { FF9_GEAR_COUNTER } from './gear.js';
import { FF9_GEAR_KINDS } from './things.js';
import { ff9WorldAt } from './world-times.js';
import { readFf9Raw, type Ff9Raw } from './raw.js';

type Tracked = ReadonlySet<Ff9EvidenceGroup>;

/** Who is in each place of the party, by their number in FF9_EVERYONE. */
export const FF9_WHO_COUNTERS = ['who', 'member2Who', 'member3Who', 'member4Who'] as const;
export const FF9_PERSON_KEYS = ['level', 'hp', 'maxHp', 'mp', 'maxMp', 'stones', 'maxStones'] as const;
/** A person's own counter, so that the page can say whose it is: a counter has one label. */
export const ff9PersonCounter = (who: number, key: (typeof FF9_PERSON_KEYS)[number] | (typeof FF9_WORN)[number]): string => `person${who}_${key}`;

function positionOf({ player, program, field, camera }: Ff9Raw, tracked: Tracked): GameState['position'] {
    if (player === null) return null;
    const { x, height: y, z, facingDeg: headingDeg } = player;
    if (program === FF9_PROGRAM.world) return tracked.has('worldMap') ? { x, y, z, headingDeg } : null;
    return tracked.has('position') ? { x, y, z, headingDeg, roomId: ff9Room(field, tracked.has('camera') ? camera : 0) } : null;
}

function partyCounters({ party }: Ff9Raw): Record<string, number> {
    const counters: Record<string, number> = {};
    for (const [slot, member] of party.entries()) {
        const place = FF9_WHO_COUNTERS[slot];
        const person = member === null ? undefined : ff9PersonOf(member);
        /* a record not filled in has no HP */
        if (member === null || person === undefined || place === undefined || member.maxHp === 0) continue;
        counters[place] = person;
        for (const key of FF9_PERSON_KEYS) counters[ff9PersonCounter(person, key)] = member[key];
        for (const [i, key] of FF9_WORN.entries()) {
            const thing = member.worn[i];
            if (thing != null && thing < FF9_ITEM_NAMES.length) counters[ff9PersonCounter(person, key)] = thing;
        }
    }
    return counters;
}

/** The bag, and what everyone who has joined wears, in the party or not: the game keeps that out of the bag. A guest's is their own. */
function thingsHeld({ items, people, party, marks }: Ff9Raw): Map<number, number> {
    const held = new Map(items);
    const joined = marks[FF9_MARKS.joined] ?? 0;
    const hasJoined = (who: number): boolean => ((joined >> who) & 1) === 1 || party.some(m => m?.who === who);
    for (const { worn } of people.filter(p => !p.isGuest && ff9PersonOf(p) !== undefined && hasJoined(p.who)))
        for (const thing of worn) if (thing !== null) held.set(thing, (held.get(thing) ?? 0) + 1);
    return held;
}

/** What is held, as ids (`item_236`, `key_12`) and how many of each. */
function heldOf(raw: Ff9Raw, tracked: Tracked): { inventory?: string[]; counters: Record<string, number> } {
    /* one list: a thing left off reads as "not held", so it's given only when every part of it is read */
    if (!(['items', 'keyItems', 'party', 'finds'] as const).every(group => tracked.has(group))) return { counters: {} };
    const items = [...thingsHeld(raw)].filter(([id]) => id < FF9_ITEM_NAMES.length);
    const gear = items.filter(([id]) => FF9_GEAR_KINDS.some(k => id >= k.from && id < k.to)).length;
    const counters = { [FF9_GEAR_COUNTER]: gear, ...Object.fromEntries(items.map(([id, count]) => [`item_${id}`, count])) };
    const keys = raw.keyItems.filter(id => id < FF9_KEY_ITEM_NAMES.length);
    return { inventory: [...items.map(([id]) => `item_${id}`), ...keys.map(id => `key_${id}`)], counters };
}

/** The World Map as it is at this point of the story; the first of them while the story isn't read. */
const worldOf = ({ story }: Ff9Raw, tracked: Tracked): string => (tracked.has('story') ? ff9WorldAt(story)?.id : undefined) ?? FF9_WORLD_ID;

/** A fight, and what follows it, are where they were begun: the last field's number stays through a walk on the World Map. */
const isOnWorld = ({ program, programBefore }: Ff9Raw): boolean =>
    program === FF9_PROGRAM.world || ((program === FF9_PROGRAM.battle || program === FF9_PROGRAM.battleWon) && programBefore === FF9_PROGRAM.world);

/** The ending and the game-over picture have nothing to do in them; the numbers left out are ones the game never sets. */
const PHASES: ReadonlyMap<number, GameState['phase']> = new Map([
    [FF9_PROGRAM.title, 'title'], [FF9_PROGRAM.field, 'in_stage'], [FF9_PROGRAM.battle, 'in_stage'], [FF9_PROGRAM.world, 'in_stage'],
    [FF9_PROGRAM.ending, 'cutscene'], [FF9_PROGRAM.gameOver, 'cutscene'], [FF9_PROGRAM.battleWon, 'in_stage'], [FF9_PROGRAM.cards, 'in_stage'],
]);

/** The state, or null when what is running isn't known, or isn't proven yet. */
export function ff9State(raw: Ff9Raw, asOf: number, tracked: Tracked = FF9_TRACKED): GameState | null {
    const phase = PHASES.get(raw.program);
    if (phase === undefined || !tracked.has('place')) return null;
    const provenance = { source: 'ram', asOf } as const;
    if (phase === 'title') return { phase, provenance, locationId: FF9_MENUS_ID, position: null, objectives: {}, flags: { bagRead: false }, counters: {} };
    const held = heldOf(raw, tracked);
    return {
        phase: phase === 'in_stage' && raw.isHeld ? 'paused' : phase,
        provenance,
        locationId: isOnWorld(raw) ? worldOf(raw, tracked) : ff9FieldLocation(raw.field),
        position: positionOf(raw, tracked),
        ...(held.inventory ? { inventory: held.inventory } : {}),
        ...(tracked.has('finds') ? { flagSets: { [FF9_MARKS_SET]: [...raw.marks] } } : {}),
        objectives: {},
        flags: { bagRead: held.inventory !== undefined, inBattle: raw.program === FF9_PROGRAM.battle },
        counters: {
            ...(tracked.has('gil') ? { gil: raw.gil } : {}),
            ...(tracked.has('playtime') ? { playtimeMs: raw.seconds * 1000 } : {}),
            ...(tracked.has('story') && raw.story <= FF9_MARKS.mostStory ? { storyProgress: raw.story } : {}),
            ...(tracked.has('party') ? partyCounters(raw) : {}),
            ...held.counters,
        },
    };
}

export const ff9SourceFor = (builds: readonly Ff9Build[], tracked: Tracked = FF9_TRACKED): GamePlugin => ({
    gameId: FF9_GAME_ID,
    stateSchemaVersion: 2,
    capabilities: ['location', 'map_2d', 'inventory', 'stats', 'objectives', 'chat_chips'],
    supportedBuildIds: new Map(builds.map(b => [b.id, { region: `Final Fantasy IX (US Disc ${b.disc})` }])),
    executableHints: [],
    createSession: memory => ({
        poll: () => {
            const raw = readFf9Raw(memory);
            return raw ? ff9State(raw, Date.now(), tracked) : null;
        },
        close: () => undefined,
    }),
});

export const ff9Source: GamePlugin = ff9SourceFor(FF9_BUILDS);
