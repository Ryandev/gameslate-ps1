import type { Bytes } from '@mabelguide/sdk';
import { seqlockSample, type GameMemory } from '@mabelguide/sdk/plugin';
import { SUIKODEN2_FIELD, SUIKODEN2_MODE, SUIKODEN2_RAM, SUIKODEN2_RECORD, SUIKODEN2_ROOT, SUIKODEN2_SAVE, SUIKODEN2_VIEW } from './addresses.js';

/*
 * What one sample reads out of the console. Nothing shows it yet: the addresses come from the program and from
 * retro-save-docs, and each waits for a run that proves it (docs/specs/suikoden-ii.md).
 */
export interface Suikoden2Person {
    readonly who: number;
    readonly level: number;
    readonly hp: number;
    readonly maxHp: number;
}
export interface Suikoden2Game {
    readonly mode: number;
    readonly zone: number;
    readonly area: number;
    readonly screen: number;
    /** In halves of a tile; null while the place isn't shown. */
    readonly hero: { readonly x: number; readonly y: number } | null;
    /** The six places; nobody in an empty one. */
    readonly party: readonly (Suikoden2Person | null)[];
    readonly potch: number;
    readonly seconds: number;
}
export type Suikoden2Raw = Suikoden2Game | 'title';

const at = (address: number): bigint => BigInt(address >>> 0);
const [RAM_START, RAM_END] = [0x80000000, 0x80200000];
const isPointer = (word: number, bytes: number): boolean => word >= RAM_START && word + bytes <= RAM_END && word % 4 === 0;
const wordAt = (memory: GameMemory, address: number): number | null => memory.read(at(address), 4)?.readUInt32LE(0) ?? null;
const [HOUR, MINUTE] = [3600, 60];

/** The six, or null when the game's own list of their records doesn't say the same: it isn't set up, or isn't this game. */
function partyOf(save: Bytes): (Suikoden2Person | null)[] | null {
    const party: (Suikoden2Person | null)[] = [];
    const theirs = new Set(Array.from({ length: SUIKODEN2_SAVE.recordsOfPartyCount }, (_, i) => save.readUInt32LE(SUIKODEN2_SAVE.recordsOfParty + 4 * i)));
    for (let slot = 0; slot < SUIKODEN2_SAVE.slots; slot++) {
        const who = save.readUInt8(SUIKODEN2_SAVE.party + slot);
        if (who === 0) {
            party.push(null);
            continue;
        }
        const record = SUIKODEN2_SAVE.records + who * SUIKODEN2_SAVE.recordBytes;
        if (who > SUIKODEN2_SAVE.people || !theirs.has(SUIKODEN2_SAVE.from + record)) return null;
        party.push({ who, level: save.readUInt16LE(record + SUIKODEN2_RECORD.level), hp: save.readUInt16LE(record + SUIKODEN2_RECORD.hp), maxHp: save.readUInt16LE(record + SUIKODEN2_RECORD.maxHp) });
    }
    return party.some(p => p !== null) ? party : null;
}

function readOnce(memory: GameMemory): Suikoden2Raw | null {
    const [root, mode] = [wordAt(memory, SUIKODEN2_RAM.root), wordAt(memory, SUIKODEN2_RAM.mode)];
    if (root !== SUIKODEN2_ROOT || mode === null) return null;
    if (mode === SUIKODEN2_MODE.title) return 'title';
    const [field, save] = [wordAt(memory, SUIKODEN2_RAM.field), memory.read(at(SUIKODEN2_SAVE.from), SUIKODEN2_SAVE.bytes)];
    if (field === null || save === null || !isPointer(field, SUIKODEN2_FIELD.bytes)) return null;
    const [place, party] = [memory.read(at(field), SUIKODEN2_FIELD.bytes), partyOf(save)];
    if (place === null || party === null) return null;
    const shown = place.readUInt32LE(SUIKODEN2_FIELD.view);
    const isShown = mode === SUIKODEN2_MODE.field && isPointer(shown, SUIKODEN2_VIEW.bytes);
    const view = isShown ? memory.read(at(shown), SUIKODEN2_VIEW.bytes) : null;
    if (isShown && view === null) return null;
    return {
        mode, party,
        zone: place.readUInt8(SUIKODEN2_FIELD.zone), area: place.readUInt8(SUIKODEN2_FIELD.area), screen: place.readUInt8(SUIKODEN2_FIELD.screen),
        hero: view === null ? null : { x: view.readInt16LE(SUIKODEN2_VIEW.x), y: view.readInt16LE(SUIKODEN2_VIEW.y) },
        potch: save.readUInt32LE(SUIKODEN2_SAVE.potch),
        seconds: save.readUInt16LE(SUIKODEN2_SAVE.playtime) * HOUR + save.readUInt16LE(SUIKODEN2_SAVE.playtime + 2) * MINUTE + save.readUInt16LE(SUIKODEN2_SAVE.playtime + 4),
    };
}

/** One whole sample, or null when a read failed or the game moved on while it was taken. */
export const readSuikoden2Raw = (memory: GameMemory): Suikoden2Raw | null => seqlockSample(() => wordAt(memory, SUIKODEN2_RAM.tick), () => readOnce(memory))?.value ?? null;
