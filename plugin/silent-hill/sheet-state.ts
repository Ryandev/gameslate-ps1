import type { GameState } from '@gameslate/sdk';
import type { GameMemory } from '@gameslate/sdk/plugin';
import type { ShPlace } from './places.js';
import type { ShRaw } from './raw.js';
import { shMarkFlag, shOwnSheet, shSheetFlag } from './sheet-maps.js';
import { shArrow } from './sheets/arrow.js';
import { readShSheets, SH_SHEET_NUMBERS, shMarksDrawn, type ShSheet } from './sheets/marks.js';
import { SH_SHEET_PARTS, shProgram, type ShProgram } from './sheets/program.js';

/** What the running game's own program says of its paper maps. */
export interface ShSheets {
    readonly program: ShProgram;
    readonly sheets: readonly ShSheet[];
}

/** The program never changes while a game is played, so one good read is kept; null when a read failed. */
export function shSheetReader(memory: GameMemory): () => ShSheets | null {
    let kept: ShSheets | null = null;
    return () => {
        if (kept) return kept;
        const parts = SH_SHEET_PARTS.flatMap(({ address, length }) => {
            const bytes = memory.read(BigInt(address), length);
            return bytes ? [{ address, bytes: bytes.data }] : [];
        });
        if (parts.length < SH_SHEET_PARTS.length) return null;
        const program = shProgram(parts);
        kept = { program, sheets: readShSheets(program) };
        return kept;
    };
}

const holds = (raw: Pick<ShRaw, 'sheets'>, sheet: number): boolean => (raw.sheets & (1 << sheet)) !== 0;

/** The sheets he has, and each mark drawn on them. One not drawn is left out: the Map draws only what is told. */
export function shSheetFlags(raw: Pick<ShRaw, 'sheets' | 'eventFlags'>, read: ShSheets | undefined): Record<string, boolean> {
    const isOn = (flag: number): boolean => ((raw.eventFlags[flag >> 5] ?? 0) & (1 << (flag & 31))) !== 0;
    const held = (read?.sheets ?? []).filter(({ number }) => holds(raw, number));
    return Object.fromEntries([
        ...SH_SHEET_NUMBERS.map(n => [shSheetFlag(n), holds(raw, n)] as const),
        ...held.flatMap(sheet => shMarksDrawn(sheet, isOn)).map(({ flag }) => [shMarkFlag(flag), true] as const),
    ]);
}

/** Where the game's own arrow is on the sheet he is on; none without the sheet, or where the game has none. */
export function shPositionOnSheet({ sheet, map, player, sheets }: ShRaw, place: ShPlace, { program }: ShSheets): GameState['position'] {
    const own = shOwnSheet(place, sheet);
    /* the game shows no sheet he hasn't got, and the Map no floor without its own */
    if (own === undefined || !holds({ sheets }, sheet) || !holds({ sheets }, own)) return null;
    const arrow = shArrow(program, { sheet, map, x: player.x, z: player.z, headingDeg: player.facingDeg });
    return arrow && { x: arrow.x, y: 0, z: arrow.y, headingDeg: arrow.headingDeg, roomId: own };
}
