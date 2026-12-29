import { createPsxCpu, type PsxHook } from '../../psx-cpu.js';
import { SH_PROGRAM_BASE } from './program.js';

/*
 * The game's own two routines, run from the player's disc on memory of our own: what the arrow and the
 * marks are held to. Nothing of theirs is written here but where they are and what they are given.
 */
const DRAW_ARROW = 0x80067914;
const DRAW_MARKS = 0x80068e0c;
const TO_ANGLE = 0x8005bf38;
/** Words the routines find their way by, and where this puts what they point at. */
const SAVE = { pointer: 0x80024d48, at: 0x80100000 } as const;
const PAD = { pointer: 0x80024d4c, at: 0x80110000 } as const;
const SHAPES = { pointer: 0x800c7018, at: 0x80120000 } as const;
const ORDER = { pointer: 0x800a8f78, at: 0x80140000 } as const;
const PLAYER = { x: 0x800ba024, z: 0x800ba02c, heading: 0x800ba032 } as const;
const [SAVE_MAP, SAVE_SHEET, SAVE_FLAGS] = [0xa4, 0xa9, 0x168];
const [ALL_OF_IT, WHOLE_SIZE, NEW_MARKS_TOO, GREY] = [0, 0x1000, 1, 0x80];
const SHAPE_BYTES = 0x28;

export function gameRoutines(program: Uint8Array) {
    const seen: { angle: number } = { angle: 0 };
    const toAngle: PsxHook = angle => { seen.angle = angle; return angle & 0xfff; };
    const cpu = createPsxCpu({ stackTop: 0x801ff000, hooks: new Map([[TO_ANGLE, toAngle]]) });
    cpu.u8.set(program, cpu.at(SH_PROGRAM_BASE));
    const put = (address: number, value: number): void => { cpu.s32[cpu.at(address) >> 2] = value; };
    const byte = (at: number): number => cpu.u8[at] ?? 0;
    const half = (address: number): number => cpu.s16[cpu.at(address) >> 1] ?? 0;
    for (const { pointer, at } of [SAVE, PAD, SHAPES, ORDER]) put(pointer, at);
    const shapesDrawn = (): number => ((cpu.s32[cpu.at(SHAPES.pointer) >> 2] ?? 0) >>> 0) - SHAPES.at;

    return {
        /** The arrow for a player at a place in the game's own numbers: its spot from the middle of a screen of 320 by 240, its angle, and its tip in rows of 480. */
        arrow(sheet: number, map: number, x: number, z: number, heading: number) {
            put(SHAPES.pointer, SHAPES.at);
            cpu.u8[cpu.at(SAVE.at + SAVE_MAP)] = map;
            cpu.u8[cpu.at(SAVE.at + SAVE_SHEET)] = sheet;
            put(PLAYER.x, x);
            put(PLAYER.z, z);
            cpu.s16[cpu.at(PLAYER.heading) >> 1] = heading;
            const packed = cpu.call(DRAW_ARROW, [sheet, ALL_OF_IT, ALL_OF_IT, WHOLE_SIZE]);
            if (shapesDrawn() === 0) return null;
            const across = (packed << 16) >> 16;
            return { x: across, y: (packed - across) >> 16, angle: seen.angle, tip: { x: half(SHAPES.at + 8), y: half(SHAPES.at + 10) } };
        },
        /** The marks of a sheet with only `flags` on: corners from the middle of 320 by 480, and what they are cut from. */
        marks(sheet: number, flags: Iterable<number>) {
            put(SHAPES.pointer, SHAPES.at);
            cpu.u8.fill(0, cpu.at(SAVE.at + SAVE_FLAGS), cpu.at(SAVE.at + SAVE_FLAGS + 52 * 4));
            for (const flag of flags) {
                const at = cpu.at(SAVE.at + SAVE_FLAGS + (flag >> 3));
                cpu.u8[at] = byte(at) | (1 << (flag & 7));
            }
            cpu.call(DRAW_MARKS, [NEW_MARKS_TOO, sheet, 0, GREY, ALL_OF_IT, ALL_OF_IT, WHOLE_SIZE]);
            return Array.from({ length: shapesDrawn() / SHAPE_BYTES }, (_, i) => {
                const at = SHAPES.at + SHAPE_BYTES * i;
                const [x, y] = [half(at + 8), half(at + 10)];
                /* the marks' picture lies in the right half of its page */
                return { x, y, width: half(at + 16) - x, height: half(at + 26) - y, left: byte(cpu.at(at + 12)) - 128, top: byte(cpu.at(at + 13)) };
            });
        },
    };
}
