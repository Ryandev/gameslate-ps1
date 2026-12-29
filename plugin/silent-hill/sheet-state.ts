import type { GameState } from '@gameslate/sdk';
import type { GameMemory } from '@gameslate/sdk/plugin';
import type { ShPlace } from './places.js';
import type { ShRaw } from './raw.js';
import { shOwnSheet, shSheetFlag } from './sheet-maps.js';
import { shArrow } from './sheets/arrow.js';
import { SH_SHEET_NUMBERS } from './sheets/marks.js';
import { SH_SHEET_PARTS, shProgram, type ShProgram } from './sheets/program.js';

/** The program never changes while a game is played, so one good read is kept; null when a read failed. */
export function shSheetReader(memory: GameMemory): () => ShProgram | null {
    let kept: ShProgram | null = null;
    return () => {
        if (kept) return kept;
        const parts = SH_SHEET_PARTS.flatMap(({ address, length }) => {
            const bytes = memory.read(BigInt(address), length);
            return bytes ? [{ address, bytes: bytes.data }] : [];
        });
        if (parts.length < SH_SHEET_PARTS.length) return null;
        kept = shProgram(parts);
        return kept;
    };
}

const holds = (raw: Pick<ShRaw, 'sheets'>, sheet: number): boolean => (raw.sheets & (1 << sheet)) !== 0;

/** Which sheets he has. */
export const shSheetFlags = (raw: Pick<ShRaw, 'sheets'>): Record<string, boolean> => Object.fromEntries(SH_SHEET_NUMBERS.map(n => [shSheetFlag(n), holds(raw, n)]));

/** Where the game's own arrow is on the sheet he is on; none without the sheet, or where the game has none. */
export function shPositionOnSheet({ sheet, map, player, sheets }: ShRaw, place: ShPlace, program: ShProgram): GameState['position'] {
    const own = shOwnSheet(place, sheet);
    /* the game shows no sheet he hasn't got, and the Map no floor without its own */
    if (own === undefined || !holds({ sheets }, sheet) || !holds({ sheets }, own)) return null;
    const arrow = shArrow(program, { sheet, map, x: player.x, z: player.z, headingDeg: player.facingDeg });
    return arrow && { x: arrow.x, y: 0, z: arrow.y, headingDeg: arrow.headingDeg, roomId: own };
}
