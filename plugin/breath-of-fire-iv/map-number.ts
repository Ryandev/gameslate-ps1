import type { BOF4_HEADERS } from './addresses.ts';

/* A map's number says which kind it is by one bit, and its file by the rest. tools/registry-specs.ts loads this file as it is. */
export type Bof4MapKind = keyof typeof BOF4_HEADERS;
const KIND_BITS = { M: 0x1000, E: 0x800, D: 0x400, S: 0x200 } as const;
const KINDS = ['M', 'E', 'D', 'S'] as const satisfies readonly Bof4MapKind[];
const NUMBER = 0x1ff;

/** A map's kind and number from the game's own number for it; null for the few that are no map. */
export function bof4MapOf(id: number): { kind: Bof4MapKind; number: number } | null {
    const kind = KINDS.find(k => (id & ~NUMBER) === KIND_BITS[k]);
    return kind === undefined ? null : { kind, number: id & NUMBER };
}
export const bof4MapId = (kind: Bof4MapKind, number: number): number => KIND_BITS[kind] | number;
/** As the disc has it: `M000`. */
export const bof4MapName = (id: number): string | null => {
    const map = bof4MapOf(id);
    return map && `${map.kind}${String(map.number).padStart(3, '0')}`;
};
