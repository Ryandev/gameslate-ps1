import { bof4MapOf } from './map-number.js';
import { BOF4_LISTS, bof4Cells, bof4ListOf, type Bof4Program, type Bof4Spot } from './program.js';

/*
 * The ways out of a room, as its map's own list has them. Most name a map; a few numbers mean something else, and one
 * sends the program to a second list, where the story's marks choose.
 */
export interface Bof4Lead {
    readonly map: number;
    readonly section: number;
    /** Where one arrives; null when the place's own program puts the party down. */
    readonly arrives: Bof4Spot | null;
}
export interface Bof4Exit {
    readonly to: 'map' | 'world' | 'back';
    /** Where it can lead: as it is with no mark of the story set first. None for the World Map, or back to where one came from. */
    readonly leads: readonly Bof4Lead[];
    /** The cells one leaves by. */
    readonly cells: readonly Bof4Spot[];
}

const ROW_BYTES = 12;
const [NO_MORE, BY_THE_STORY, BACK, WORLD, SAME_MAP] = [-1, -2, 0, 1, 2];
const LAST_CHOICE = 0xff;

const spotAt = (program: Bof4Program, at: number): Bof4Spot | null => {
    const [x, z] = [program.s16(at) / 256, program.s16(at + 2) / 256];
    return x === 0 && z === 0 ? null : { x, z };
};

/** The list the story's marks choose from: its last row is the one for no mark. */
function choicesAt(program: Bof4Program, list: number): Bof4Lead[] {
    const leads: Bof4Lead[] = [];
    for (let at = list; ; at += ROW_BYTES) {
        leads.unshift({ map: program.u16(at), section: program.u8(at + 6), arrives: spotAt(program, at + 2) });
        if (program.u8(at + 8) === LAST_CHOICE) return leads;
    }
}

/** One row's way out, or null when it is none: the list isn't one then. */
function exitAt(program: Bof4Program, { here, header, at }: { here: number; header: number; at: number }): Bof4Exit | null {
    const [map, section] = [program.s16(at), program.u8(at + 2)];
    const cells = bof4Cells({ x: program.u8(at + 4), z: program.u8(at + 5) }, program.u8(at + 10), (program.u8(at + 3) & 1) !== 0);
    const arrives = spotAt(program, at + 6);
    if (map === BACK) return { to: 'back', leads: [], cells };
    if (map === WORLD) return { to: 'world', leads: [], cells };
    if (map === SAME_MAP) return { to: 'map', leads: [{ map: here, section, arrives }], cells };
    if (map === BY_THE_STORY) {
        const list = bof4ListOf(program, program.u32(header + BOF4_LISTS.choices), section);
        return list === null ? null : { to: 'map', leads: choicesAt(program, list), cells };
    }
    return bof4MapOf(map) === null ? null : { to: 'map', leads: [{ map, section, arrives }], cells };
}

/** The ways out of a section. A few sections' lists point at something else, which no map's number gives away: they have none. */
export function bof4ExitsOf(program: Bof4Program, header: number, here: number, section: number): Bof4Exit[] {
    const list = bof4ListOf(program, program.u32(header + BOF4_LISTS.ways), section);
    const exits: Bof4Exit[] = [];
    if (list === null) return exits;
    for (let at = list; program.has(at + 1) && program.s16(at) !== NO_MORE; at += ROW_BYTES) {
        const exit = program.has(at + ROW_BYTES - 1) ? exitAt(program, { here, header, at }) : null;
        if (exit === null) return [];
        exits.push(exit);
    }
    return exits;
}
