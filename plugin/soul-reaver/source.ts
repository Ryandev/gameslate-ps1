import type { GameState } from '@mabelguide/sdk';
import type { GamePlugin } from '@mabelguide/sdk/plugin';
import { SR_BUILD, SR_COIL } from './addresses.js';
import { SR_TRACKED, type SrEvidenceGroup } from './evidence.js';
import { SR_GAME_ID, srPlaceOfLevel, srRoom } from './places.js';
import { readSrRaw, type SrRaw } from './raw.js';

type Tracked = ReadonlySet<SrEvidenceGroup>;
export const SR_ABILITIES_SET = 'abilities';
/** Somewhere no Map is made of yet. */
export const SR_ELSEWHERE_ID = 'elsewhere';

const degrees = (turn: number): number => ((turn % 360) + 360) % 360;

/** What is left of his health and what it goes up to, in hundredths of a coil: the material realm keeps one coil back. */
export function srHealthOf({ health, coils, isSpectral }: Pick<SrRaw, 'health' | 'coils' | 'isSpectral'>): { health: number; healthMax: number } {
    const left = isSpectral ? health : health - SR_COIL;
    return { health: Math.max(0, Math.round((left * 100) / SR_COIL)), healthMax: isSpectral ? 100 : coils * 100 };
}

/** The state, or null while nothing says it is proven. */
export function srState(raw: SrRaw, asOf: number, tracked: Tracked = SR_TRACKED): GameState | null {
    if (!tracked.has('place')) return null;
    const { level, isSpectral, x, y, height, turnDeg, abilities } = raw;
    return {
        phase: 'in_stage',
        provenance: { source: 'ram', asOf },
        locationId: srPlaceOfLevel(level) ?? SR_ELSEWHERE_ID,
        position: tracked.has('position') ? { x, y: height, z: y, headingDeg: degrees(turnDeg), roomId: srRoom(level, isSpectral) } : null,
        ...(tracked.has('abilities') ? { flagSets: { [SR_ABILITIES_SET]: [0, 8, 16, 24].map(shift => (abilities >>> shift) & 0xff) } } : {}),
        objectives: {},
        flags: { spectral: isSpectral },
        counters: {
            ...(tracked.has('health') ? { ...srHealthOf(raw), healthCoils: raw.coils, healthPieces: raw.pieces } : {}),
            ...(tracked.has('glyph') ? { glyph: raw.glyph, glyphMax: raw.glyphMost } : {}),
        },
    };
}

export const srSourceFor = (tracked: Tracked = SR_TRACKED): GamePlugin => ({
    gameId: SR_GAME_ID,
    stateSchemaVersion: 2,
    capabilities: ['location', 'map_2d', 'stats'],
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
