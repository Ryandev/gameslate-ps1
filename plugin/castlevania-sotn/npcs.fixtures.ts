import type { SotnPlacedThings } from './map.js';

/** The people's pin ids on their zones' maps, one a place the disc gives them (`SOTN_NPCS`). */
export const SOTN_NPC_PIN_IDS = [
    'npc_death-entrance',
    'npc_ferryman-left_0',
    'npc_ferryman-left_1',
    'npc_ferryman-right_0',
    'npc_ferryman-right_1',
    'npc_librarian',
    'npc_maria-center',
    'npc_maria-chapel',
    'npc_maria-clock-room',
    'npc_maria-hippogryph',
    'npc_maria-laboratory',
];

/** A zone's map with nothing of the disc's in its rooms. */
export const NOTHING_PLACED: SotnPlacedThings = { npcs: [], pickups: [], switches: [], bosses: [] };
