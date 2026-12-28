import type { consolePsx } from '../fake-psx.js';
import { CT_RAM } from './addresses.js';

/** The nine party slots: who walks, then who waits, the rest empty. */
export function writeCtRoster(psx: ReturnType<typeof consolePsx>, walking: readonly number[], waiting: readonly number[] = []): void {
    for (let i = 0; i < CT_RAM.partySlotCount; i++) {
        psx.write(CT_RAM.partySlot1 + i, 1, (i < 3 ? walking[i] : waiting[i - 3]) ?? 0x80);
    }
}
