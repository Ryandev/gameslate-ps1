import { guardNotNull, type GameState } from '@mabelguide/sdk';
import type { GamePlugin } from '@mabelguide/sdk/plugin';
import { SR_BUILD, SR_COIL, SR_MODE } from './addresses.js';
import { SR_TRACKED, type SrEvidenceGroup } from './evidence.js';
import { SR_FOUND_SET } from './finds.js';
import { SR_ABILITIES_SET, SR_GATES_SET, srBeenFlags, srGateBytes } from './marks.js';
import { srTallies } from './tallies.js';
import { SR_GAME_ID, srPlaceOfLevel, srRoom } from './places.js';
import { readSrRaw, SR_TITLE, type SrRaw } from './raw.js';
import { srSpot } from './spots.js';
import { SR_LEVEL_COUNTER } from './stacked.js';

type Tracked = ReadonlySet<SrEvidenceGroup>;
/** Somewhere no Map is made of yet. */
export const SR_ELSEWHERE_ID = 'elsewhere';

const PHASES: ReadonlyMap<number, GameState['phase']> = new Map([[SR_MODE.playing, 'in_stage'], [SR_MODE.menu, 'menu'], [SR_MODE.paused, 'paused']]);
/** At a turn of 0 he looks down the Map, and he turns against the clock. */
const AWAY = 180;
const degrees = (turn: number): number => ((turn % 360) + 360) % 360;

/** What is left of his health and what it goes up to, in hundredths of a coil: the material realm keeps one coil back. */
export function srHealthOf({ health, coils, isSpectral }: Pick<SrRaw, 'health' | 'coils' | 'isSpectral'>): { health: number; healthMax: number } {
    const left = isSpectral ? health : health - SR_COIL;
    return { health: Math.max(0, Math.round((left * 100) / SR_COIL)), healthMax: isSpectral ? 100 : coils * 100 };
}

/** The state, or null while nothing says it is proven. */
export function srState(raw: SrRaw | typeof SR_TITLE, asOf: number, tracked: Tracked = SR_TRACKED): GameState | null {
    if (!tracked.has('place')) return null;
    if (raw === SR_TITLE) return { phase: 'title', provenance: { source: 'ram', asOf }, locationId: SR_ELSEWHERE_ID, position: null, objectives: {}, flags: {} };
    const { mode, level, isSpectral, x, y, height, turnDeg, abilities } = raw;
    const phase = PHASES.get(mode);
    guardNotNull(phase, () => `a mode the game doesn’t have: ${mode}`);
    const [across, high, down] = srSpot([x, y, height]);
    return {
        phase,
        provenance: { source: 'ram', asOf },
        locationId: srPlaceOfLevel(level) ?? SR_ELSEWHERE_ID,
        position: tracked.has('position') ? { x: across, y: high, z: down, headingDeg: degrees(AWAY - turnDeg), roomId: srRoom(level, isSpectral) } : null,
        flagSets: {
            ...(tracked.has('abilities') ? { [SR_ABILITIES_SET]: [0, 8, 16, 24].map(shift => (abilities >>> shift) & 0xff) } : {}),
            ...(tracked.has('found') ? { [SR_FOUND_SET]: [...raw.found] } : {}),
            ...(tracked.has('been') ? { [SR_GATES_SET]: srGateBytes(raw.lit) } : {}),
        },
        objectives: {},
        flags: { spectral: isSpectral, ...(tracked.has('been') ? srBeenFlags(raw.marked, level) : {}) },
        counters: {
            [SR_LEVEL_COUNTER]: level,
            ...(tracked.has('health') ? { ...srHealthOf(raw), healthCoils: raw.coils, healthPieces: raw.pieces } : {}),
            ...(tracked.has('glyph') ? { glyph: raw.glyph, glyphMax: raw.glyphMost } : {}),
            ...srTallies(raw, tracked),
        },
    };
}

export const srSourceFor = (tracked: Tracked = SR_TRACKED): GamePlugin => ({
    gameId: SR_GAME_ID,
    stateSchemaVersion: 2,
    capabilities: ['location', 'map_2d', 'objectives', 'stats', 'chat_chips'],
    supportedBuildIds: new Map([[SR_BUILD, { region: 'Legacy of Kain: Soul Reaver (US)' }]]),
    executableHints: [],
    createSession: memory => ({
        poll: () => {
            const raw = readSrRaw(memory);
            return raw ? srState(raw, Date.now(), tracked) : null;
        },
        close: () => undefined,
    }),
});
export const srSource: GamePlugin = srSourceFor();
