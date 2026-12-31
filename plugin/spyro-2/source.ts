/*! Derived from TheMobyCollective/spyro-2 (CC0-1.0) */
import type { GameState } from '@mabelguide/sdk';
import type { GamePlugin } from '@mabelguide/sdk/plugin';
import { SPYRO_HEIGHT_COUNTER, spyroWorld } from '../spyro/level-map.js';
import { SPYRO2_BUILDS, SPYRO2_CIRCLE, SPYRO2_DOING, SPYRO2_GAME_ID, type Spyro2Build } from './addresses.js';
import { spyro2Count, spyro2Ends, spyro2HasGems, spyro2Level, SPYRO2_MENUS_ID, SPYRO2_MOVES, SPYRO2_ORBS, spyro2Over, SPYRO2_PAID, SPYRO2_PLACES, SPYRO2_SKILLS_DONE, SPYRO2_TAKEN, spyro2Visited, type Spyro2Level } from './places.js';
import { readSpyro2Raw, type Spyro2Raw } from './raw.js';

const PHASES: ReadonlyMap<number, GameState['phase']> = new Map([
    [SPYRO2_DOING.play, 'in_stage'],
    [SPYRO2_DOING.talk, 'cutscene'],
    [SPYRO2_DOING.looksOn, 'cutscene'],
    [SPYRO2_DOING.respawn, 'loading'],
    [SPYRO2_DOING.pause, 'paused'],
    [SPYRO2_DOING.leaves, 'loading'],
    [SPYRO2_DOING.story, 'cutscene'],
    /* from one place to the next, over clouds: his spot is that scene's, not the level's */
    [SPYRO2_DOING.flies, 'loading'],
    [SPYRO2_DOING.scene, 'cutscene'],
    [SPYRO2_DOING.load, 'loading'],
    [SPYRO2_DOING.credits, 'cutscene'],
    [SPYRO2_DOING.title, 'title'],
    [SPYRO2_DOING.beam, 'loading'],
]);
/** The story's own scenes are numbered past the levels. */
const FIRST_SCENE = 70;

/** What the title plays by itself is nobody's game; what the game has no number for is no state of it. */
export function spyro2Phase({ doing, demo }: Pick<Spyro2Raw, 'doing' | 'demo'>): GameState['phase'] | null {
    return demo === 0 ? (PHASES.get(doing) ?? null) : 'title';
}

/** 0 faces north, and it goes round with the clock; the game starts at the east and goes against it. */
export const spyro2Heading = (facing: number): number => (((90 - (facing * 360) / SPYRO2_CIRCLE) % 360) + 360) % 360;

/** The one he is in counts before the game has marked it. */
const hasBeen = (raw: Spyro2Raw, { at, number }: Spyro2Level): boolean => (raw.visited[at] ?? 0) !== 0 || raw.level === number;
const orbsOf = (bits: number, most: number): number => Array.from({ length: most }, (_, bit) => (bits >> bit) & 1).reduce((all, one) => all + one, 0);

/** The game marks a level itself once its talisman is his, its boss is beaten or what it is about is done; a speedway is over once it has paid. */
const isOver = (raw: Spyro2Raw, { at, kind }: Spyro2Level): boolean => ((kind === 'speedway' ? raw.gemsIn : raw.talismansIn)[at] ?? 0) !== 0;

/** What he has of what there is in each level he has been in. */
function countsOf(raw: Spyro2Raw): Record<string, number> {
    const counts: Record<string, number> = {};
    for (const level of SPYRO2_PLACES.filter(place => hasBeen(raw, place))) {
        if (spyro2HasGems(level)) counts[spyro2Count('gems', level)] = raw.gemsIn[level.at] ?? 0;
        if (level.orbs > 0) counts[spyro2Count('orbs', level)] = orbsOf(raw.orbsIn[level.at] ?? 0, level.orbs);
        if (level.hasTalisman) counts[spyro2Count('talisman', level)] = (raw.talismansIn[level.at] ?? 0) === 0 ? 0 : 1;
    }
    return counts;
}

/** His height is for the Map of the level he is in, which opens what is over him. */
function countersOf(raw: Spyro2Raw): Record<string, number> {
    const been = new Set(SPYRO2_PLACES.filter(place => hasBeen(raw, place)).map(({ id }) => id));
    return {
        sparx: Math.max(0, raw.sparx),
        lives: raw.lives,
        gems_held: raw.gemsHeld,
        gems_found: raw.gemsIn.reduce((all, one) => all + one, 0),
        orbs: raw.orbs,
        talismans: raw.talismans,
        ...Object.fromEntries(SPYRO2_MOVES.filter(({ home }) => been.has(home)).map(({ id, toll }) => [id, raw.paid[toll] ?? 0])),
        [SPYRO_HEIGHT_COUNTER]: raw.z,
        ...countsOf(raw),
    };
}

/** Null for what is no state of the game: memory it hasn't filled yet. */
export function spyro2State(raw: Spyro2Raw, asOf: number): GameState | null {
    const phase = spyro2Phase(raw);
    if (phase === null) return null;
    const provenance = { source: 'ram', asOf } as const;
    const nowhere = { provenance, locationId: SPYRO2_MENUS_ID, position: null, objectives: {}, flags: {} } as const;
    /* on the title the numbers are the last game's, or none's */
    if (phase === 'title') return { ...nowhere, phase };
    if (raw.level >= FIRST_SCENE) return { ...nowhere, phase: 'cutscene' };
    const level = spyro2Level(raw.level);
    if (!level) return null;
    const [x, y, z] = spyroWorld(raw);
    return {
        phase,
        provenance,
        locationId: level.id,
        position: phase === 'loading' ? null : { x, y, z, headingDeg: spyro2Heading(raw.facing), roomId: raw.level },
        objectives: {},
        flags: {
            ...Object.fromEntries(SPYRO2_PLACES.map(place => [spyro2Visited(place), hasBeen(raw, place)])),
            ...Object.fromEntries(SPYRO2_PLACES.filter(spyro2Ends).map(place => [spyro2Over(place), isOver(raw, place)])),
        },
        counters: countersOf(raw),
        flagSets: { [SPYRO2_TAKEN]: [...raw.taken], [SPYRO2_ORBS]: [...raw.orbsIn], [SPYRO2_PAID]: [...raw.paid], [SPYRO2_SKILLS_DONE]: raw.skills.map(done => (done === 0 ? 0 : 1)) },
    };
}

/** The source for a set of builds: with none, it supports none and nothing attaches. */
export const spyro2SourceFor = (builds: readonly Spyro2Build[]): GamePlugin => ({
    gameId: SPYRO2_GAME_ID,
    stateSchemaVersion: 2,
    capabilities: ['location', 'map_2d', 'objectives', 'stats', 'chat_chips'],
    supportedBuildIds: new Map(builds.map(b => [b.id, { region: 'Spyro 2: Ripto’s Rage! (US)' }])),
    executableHints: [],
    createSession: memory => ({
        poll: () => {
            const raw = readSpyro2Raw(memory);
            return raw && spyro2State(raw, Date.now());
        },
        close: () => undefined,
    }),
});

export const spyro2Source: GamePlugin = spyro2SourceFor(SPYRO2_BUILDS);
