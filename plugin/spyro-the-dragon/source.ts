/*! Derived from theMagicalKarp/open-spyro (CC0-1.0) */
import type { EnemyActor, GameState } from '@mabelguide/sdk';
import type { GamePlugin } from '@mabelguide/sdk/plugin';
import { SPYRO_HEIGHT_COUNTER, spyroWorld } from '../spyro/level-map.js';
import { SPYRO1_BUILDS, SPYRO1_CIRCLE, SPYRO1_DOING, SPYRO1_GAME_ID, SPYRO1_KEY, SPYRO1_TAKEN_BYTES, SPYRO1_THING_RECORD, type Spyro1Build } from './addresses.js';
import { SPYRO1_BOSS_HANDED_ON, SPYRO1_BOSS_KINDS, SPYRO1_BOSS_THINGS, SPYRO1_GATE_LEVELS, SPYRO1_MENUS_ID, SPYRO1_PLACES, SPYRO1_TAKEN, spyro1BossKey, spyro1Count, spyro1FoundAll, spyro1Level, spyro1Most, spyro1Over, spyro1Visited, type Spyro1Level } from './places.js';
import { SPYRO1_FOES } from './notes/foes.js';
import { readSpyro1Raw, type Spyro1Live, type Spyro1Raw } from './raw.js';

const PHASES: ReadonlyMap<number, GameState['phase']> = new Map([
    [SPYRO1_DOING.play, 'in_stage'],
    [SPYRO1_DOING.load, 'loading'],
    [SPYRO1_DOING.pause, 'paused'],
    [SPYRO1_DOING.lists, 'paused'],
    [SPYRO1_DOING.respawn, 'loading'],
    [SPYRO1_DOING.gameOver, 'cutscene'],
    [SPYRO1_DOING.flightOver, 'paused'],
    [SPYRO1_DOING.dragon, 'cutscene'],
    [SPYRO1_DOING.arrival, 'in_stage'],
    [SPYRO1_DOING.menuOpens, 'paused'],
    [SPYRO1_DOING.save, 'paused'],
    [SPYRO1_DOING.talk, 'cutscene'],
    [SPYRO1_DOING.title, 'title'],
    [SPYRO1_DOING.scene, 'cutscene'],
    [SPYRO1_DOING.credits, 'cutscene'],
]);

/** What the title plays by itself is nobody's game; what the game has no number for is no state of it. */
export function spyro1Phase({ doing, demo }: Pick<Spyro1Raw, 'doing' | 'demo'>): GameState['phase'] | null {
    return demo === 0 ? (PHASES.get(doing) ?? null) : 'title';
}

/** 0 faces north, and it goes round with the clock; the game starts at the east and goes against it. */
export const spyro1Heading = (facing: number): number => (((90 - (facing * 360) / SPYRO1_CIRCLE) % 360) + 360) % 360;

/** The one he is in counts before the game has marked it. */
const hasBeen = (raw: Spyro1Raw, { at, number }: Spyro1Level): boolean => raw.visited[at] === 1 || raw.level === number;

/** A boss is over once he is beaten, a flight once it has paid, and any other level once he came home from it by its whirlwind, or has all of it. The last world's gates ask for the whirlwind alone. */
function isOver(raw: Spyro1Raw, { at, id, kind }: Spyro1Level): boolean {
    const boss = SPYRO1_BOSS_THINGS.get(id);
    if (boss !== undefined) return ((raw.taken[SPYRO1_TAKEN_BYTES * at + (boss >> 3)] ?? 0) & (1 << (boss & 7))) !== 0;
    if (kind === 'flight') return (raw.treasureIn[at] ?? 0) > 0;
    const hasAll = raw.treasureIn[at] === raw.treasureMost[at] && raw.dragonsIn[at] === raw.dragonsMost[at] && raw.eggsIn[at] === raw.eggsMost[at];
    return raw.exited[at] === 1 || (kind === 'level' && hasAll && !SPYRO1_GATE_LEVELS.includes(id));
}

/** What there is and what he has of it in each level he has been in, where there is any. */
function countsOf(raw: Spyro1Raw): Record<string, number> {
    const counted = (what: 'treasure' | 'dragons' | 'eggs', has: readonly number[], most: readonly number[]) => (level: Spyro1Level) => {
        const [now, all] = [has[level.at], most[level.at]];
        if (now === undefined || all === undefined || all === 0) return [];
        const id = spyro1Count(what, level);
        return [[id, now], [spyro1Most(id), all]] as const;
    };
    const been = SPYRO1_PLACES.filter(place => hasBeen(raw, place));
    return Object.fromEntries([
        ...been.flatMap(counted('treasure', raw.treasureIn, raw.treasureMost)),
        ...been.flatMap(counted('dragons', raw.dragonsIn, raw.dragonsMost)),
        ...been.flatMap(counted('eggs', raw.eggsIn, raw.eggsMost)),
    ]);
}

/** What there is all of, told for every level, for nothing is given away by what isn't found yet. */
function foundAllOf(raw: Spyro1Raw): Record<string, boolean> {
    const allOf = (what: 'treasure' | 'dragons' | 'eggs', has: readonly number[], most: readonly number[]) =>
        SPYRO1_PLACES.flatMap((level): [string, boolean][] => {
            const [now, all] = [has[level.at], most[level.at]];
            return now === undefined || all === undefined || all === 0 ? [] : [[spyro1FoundAll(what, level), now >= all]];
        });
    return Object.fromEntries([...allOf('treasure', raw.treasureIn, raw.treasureMost), ...allOf('dragons', raw.dragonsIn, raw.dragonsMost), ...allOf('eggs', raw.eggsIn, raw.eggsMost)]);
}

/** As it is on the Map of the level he is in, which opens what is over him. */
function countersOf(raw: Spyro1Raw): Record<string, number> {
    return {
        sparx: Math.max(0, raw.sparx),
        lives: raw.lives,
        treasure: raw.treasure,
        dragons: raw.dragons,
        eggs: raw.eggs,
        key: raw.key,
        [SPYRO_HEIGHT_COUNTER]: raw.z,
        ...countsOf(raw),
    };
}

/** The one that is the boss now. While the first of two hands over, both are drawn: then it is the one who takes the last hit. */
function bossNow(raw: Spyro1Raw, { id }: Spyro1Level): Spyro1Live | undefined {
    const kind = SPYRO1_BOSS_KINDS.get(id);
    const about = raw.things.filter(({ type, does }) => type === kind && does !== SPYRO1_BOSS_HANDED_ON);
    return about.find(({ index }) => index === SPYRO1_BOSS_THINGS.get(id)) ?? about[0];
}

/** The level's enemies as they are now, its boss among them. */
function enemiesOf(raw: Spyro1Raw, level: Spyro1Level): EnemyActor[] {
    const boss = bossNow(raw, level);
    return raw.things.flatMap((thing): EnemyActor[] => {
        const isBoss = thing === boss;
        const label = isBoss ? level.name : SPYRO1_FOES.get(thing.type)?.name;
        if (label === undefined) return [];
        const [x, y, z] = spyroWorld(thing);
        return [{ id: `thing_${thing.index}`, label, x, y, z, headingDeg: spyro1Heading((thing.faces * SPYRO1_CIRCLE) / SPYRO1_THING_RECORD.circle), ...(isBoss ? { boss: true, notes: spyro1BossKey(level) } : {}) }];
    });
}

/** Null for what is no state of the game: memory it hasn't filled yet. */
export function spyro1State(raw: Spyro1Raw, asOf: number): GameState | null {
    const phase = spyro1Phase(raw);
    if (phase === null) return null;
    const provenance = { source: 'ram', asOf } as const;
    /* on the title the numbers are the last game's, or none's */
    if (phase === 'title') return { phase, provenance, locationId: SPYRO1_MENUS_ID, position: null, objectives: {}, flags: {} };
    const level = spyro1Level(raw.level);
    if (!level) return null;
    const [x, y, z] = spyroWorld(raw);
    return {
        phase,
        provenance,
        locationId: level.id,
        position: phase === 'loading' ? null : { x, y, z, headingDeg: spyro1Heading(raw.facing), roomId: raw.level },
        enemies: enemiesOf(raw, level),
        objectives: {},
        flags: {
            ...Object.fromEntries(SPYRO1_PLACES.map(place => [spyro1Visited(place), hasBeen(raw, place)])),
            ...Object.fromEntries(SPYRO1_PLACES.filter(({ kind }) => kind !== 'home').map(place => [spyro1Over(place), isOver(raw, place)])),
            ...foundAllOf(raw),
            keyHeld: raw.key === SPYRO1_KEY.held,
            gameOver: raw.doing === SPYRO1_DOING.gameOver,
        },
        counters: countersOf(raw),
        flagSets: { [SPYRO1_TAKEN]: [...raw.taken] },
    };
}

/** The source for a set of builds: with none, it supports none and nothing attaches. */
export const spyro1SourceFor = (builds: readonly Spyro1Build[]): GamePlugin => ({
    gameId: SPYRO1_GAME_ID,
    stateSchemaVersion: 2,
    capabilities: ['location', 'map_2d', 'objectives', 'stats', 'chat_chips'],
    supportedBuildIds: new Map(builds.map(b => [b.id, { region: 'Spyro the Dragon (US)' }])),
    executableHints: [],
    createSession: memory => ({
        poll: () => {
            const raw = readSpyro1Raw(memory);
            return raw && spyro1State(raw, Date.now());
        },
        close: () => undefined,
    }),
});

export const spyro1Source: GamePlugin = spyro1SourceFor(SPYRO1_BUILDS);
