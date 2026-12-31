import { consolePsx } from '../fake-psx.js';
import { MGS_KEPT, MGS_ON_RADAR, MGS_PLAYER, MGS_RAM } from './addresses.js';
import { MGS_STORY_AT } from './marks.js';

/* A console with made-up values in it: no save or dump of the game's is here. */
export const RECORD = 0x801a0000;
export const PART_RECORD = 0x801b0000;
/** Five more besides him: a guard, someone else, one the radar leaves out, a noise and a camera. */
export const OTHERS = 0x801c0000;
const OTHER_PART = 0x801d0000;
/** Where he stands. His own height isn't the floor's: he is taller than he is flat on it. */
export const STANDS = { x: -2500, height: 1604, floor: 500, z: 3250, facing: 1024 } as const;
export const LIFE = { now: 180, most: 288 } as const;

/** How far the story is, and a thing taken four comings and goings ago. */
export const STORY = 260;
export const MARKED = { at: 0x79, count: 140, now: 144 } as const;

export type Console = ReturnType<typeof seedMgsConsole>;

export const writeKept = ({ write }: Pick<Console, 'write'>, index: number, value: number): void => write(MGS_RAM.kept + 2 * index, 2, value);
export function writeStage({ writeBytes }: Pick<Console, 'writeBytes'>, stage: string): void {
    writeBytes(MGS_RAM.stage, Uint8Array.from({ length: 8 }, (_, i) => stage.charCodeAt(i) || 0));
}

/** In the hangar with a pistol, two rations and a card of level 3. */
export function seedMgsConsole(stage = 's02a') {
    const psx = consolePsx('test');
    const { write, writeU32 } = psx;
    for (let i = MGS_KEPT.weapons; i < MGS_KEPT.itemsMax; i++) writeKept(psx, i, -1);
    const kept: readonly (readonly [number, number])[] = [
        [MGS_KEPT.difficulty, 2], [MGS_KEPT.life, LIFE.now], [MGS_KEPT.lifeMax, LIFE.most], [MGS_KEPT.weaponInHand, 0], [MGS_KEPT.itemInHand, -1],
        [MGS_KEPT.weapons, 12], [MGS_KEPT.weaponsMax, 97], [MGS_KEPT.weapons + 8, 0], [MGS_KEPT.weaponsMax + 8, 6],
        [MGS_KEPT.items, 1], [MGS_KEPT.items + 13, 2], [MGS_KEPT.items + 14, 0], [MGS_KEPT.items + 17, 3],
        [MGS_KEPT.itemsMax, 4], [MGS_KEPT.itemsMax + 1, 5], [MGS_KEPT.itemsMax + 2, 6], [MGS_KEPT.hours, 1], [MGS_KEPT.seconds, 61],
    ];
    for (const [index, value] of kept) writeKept(psx, index, value);
    writeStage(psx, stage);
    write(MGS_RAM.marks + MGS_STORY_AT, 2, STORY);
    write(MGS_RAM.marks, 1, MARKED.now);
    write(MGS_RAM.marks + MARKED.at, 1, MARKED.count);
    writeU32(MGS_RAM.frames, 5000);
    writeU32(MGS_RAM.alert, 2);
    writeU32(MGS_RAM.player, RECORD);
    write(RECORD + MGS_PLAYER.x, 2, STANDS.x);
    write(RECORD + 2, 2, STANDS.height);
    write(RECORD + MGS_PLAYER.z, 2, STANDS.z);
    write(RECORD + MGS_PLAYER.facing, 2, STANDS.facing);
    write(RECORD + MGS_PLAYER.floor, 2, STANDS.floor);
    writeU32(RECORD + MGS_PLAYER.part, PART_RECORD);
    writeU32(PART_RECORD, 1);
    const { seen, looks, everywhere, noise, camera } = MGS_ON_RADAR;
    const others = [seen | looks | everywhere, seen | looks, looks | everywhere, seen | noise, seen | looks | camera];
    writeU32(MGS_RAM.everyoneCount, 1 + others.length);
    writeU32(MGS_RAM.everyone, RECORD);
    others.forEach((radar, i) => {
        const record = OTHERS + i * MGS_PLAYER.bytes;
        writeU32(MGS_RAM.everyone + 4 * (i + 1), record);
        write(record + MGS_PLAYER.x, 2, 1000 * (i + 1));
        write(record + MGS_PLAYER.z, 2, -2000);
        write(record + MGS_PLAYER.floor, 2, 4000);
        write(record + MGS_PLAYER.facing, 2, 2048);
        write(record + MGS_ON_RADAR.at, 2, radar);
        writeU32(record + MGS_PLAYER.part, OTHER_PART);
    });
    writeU32(OTHER_PART, 1);
    /* the radar draws another part than theirs */
    writeU32(MGS_RAM.partsDrawn, 2);
    return psx;
}
