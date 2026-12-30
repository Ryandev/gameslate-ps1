import { Bytes } from '@mabelguide/sdk';
import type { GameMemory } from '@mabelguide/sdk/plugin';

export const PSX_RAM_BYTES = 2 * 1024 * 1024;
const KSEG_MASK = 0x1fffffff;
const KSEG0 = 0x80000000;
const KSEG1 = 0xa0000000;

function physicalOffset(address: bigint, byteLength: number): number | null {
    const unsigned = Number(address & 0xffffffffn) >>> 0;
    const segment = (unsigned & ~KSEG_MASK) >>> 0;
    if (segment !== KSEG0 && segment !== KSEG1) return null;
    const phys = unsigned & KSEG_MASK;
    return byteLength >= 0 && phys + byteLength <= PSX_RAM_BYTES ? phys : null;
}

/** A synthetic 2 MB PlayStation console memory read at guest addresses (0x80…), little-endian. */
export function consolePsx(buildId: string) {
    const ram = new Uint8Array(PSX_RAM_BYTES);
    const view = new DataView(ram.buffer);
    const at = (guest: number) => {
        const phys = physicalOffset(BigInt(guest >>> 0), 0);
        if (phys === null) throw new Error(`guest address 0x${(guest >>> 0).toString(16)} outside PSX KSEG`);
        return phys;
    };
    const memory: GameMemory = {
        buildId,
        commandLine: [],
        moduleBase: 0n,
        read: (address, n) => {
            const phys = physicalOffset(address, n);
            return phys !== null ? new Bytes(ram.slice(phys, phys + n)) : null;
        },
        isValidRange: (address, n) => physicalOffset(address, n) !== null,
        resolveSymbol: () => null,
        refreshMappings: () => {},
    };
    const write = (guest: number, size: 1 | 2 | 4, value: number) => {
        const off = at(guest);
        if (size === 1) view.setUint8(off, value & 0xff);
        else if (size === 2) view.setInt16(off, value, true);
        else view.setInt32(off, value, true);
    };
    const writeU32 = (guest: number, value: number) => view.setUint32(at(guest), value >>> 0, true);
    const writeBytes = (guest: number, bytes: Uint8Array) => ram.set(bytes, at(guest));
    return { ram, memory, write, writeU32, writeBytes };
}

/**
 * Every guest address `decode` reads, each blocked alone: returns the ones whose failed read
 * didn't abort the sample (decode didn't return null). A decoder that keeps defaults past a
 * failed read shows up here; an empty list means every read fails loud.
 */
export function readsThatDontAbort(
    memory: GameMemory,
    decode: (memory: GameMemory) => unknown,
): { reads: number[]; survivors: number[] } {
    const reads: number[] = [];
    decode({
        ...memory,
        read: (address, n) => {
            const guest = Number(address);
            if (!reads.includes(guest)) reads.push(guest);
            return memory.read(address, n);
        },
    });
    const survivors = reads.filter(
        blocked =>
            decode({
                ...memory,
                read: (address, n) => (Number(address) === blocked ? null : memory.read(address, n)),
            }) !== null,
    );
    return { reads, survivors };
}
