import type { LomRoomFloorplan } from './skmap.js';

/*
 * What a room is called on the Map. The disc has no names for its rooms, only the short codes their
 * files go by, which players never see: where a code plainly says what the room is (and its painting
 * shows it) it gets that word, and every other room goes by its land and a number: "Junkyard, 3". Rooms of a
 * land that would share a word are numbered from the second on. Numbers follow the disc's own order.
 */

/** a scene's code, or the end of it that means the same in every land */
const ROOM_WORDS: Readonly<Record<string, string>> = {
    MHM_OS00: 'Outside the House',
    MHM_OS01: 'Outside the Workshop',
    MHM_OS02: 'Outside the House',
    MHM_RM00: 'Downstairs',
    MHM_BDRM: 'Bedroom',
    MHM_BDR0: 'Bedroom',
    MHM_STDY: 'Study',
    MHM_ALC0: 'Workshop',
    MHM_ALC1: 'Workshop',
    MHM_ALC2: 'Workshop',
    MHM_GLM0: 'Golem Workshop',
    MHM_PET0: 'Monster Corral',
    MHM_GDN0: 'Orchard',
    HTW_BZR0: 'Marketplace',
    HTW_CHR0: 'Outside the Church',
    HTW_CHR1: 'Church',
    HTW_PRK0: 'Park',
    HTW_PUB0: 'Pub',
    HTW_FRM0: 'Farm',
    HTW_FRM1: 'Farm',
    HTW_INN0: 'Inn',
    HTW_INN1: 'Inn Bedroom',
    HTW_INN2: 'Inn Bedroom',
    PRT_LBBY: 'Lobby',
    PRT_REST: 'Restaurant',
    MGC_GAT0: 'Gate',
    MGC_CAFE: 'Café',
    MGC_LBRY: 'Library',
    MGC_CLSS: 'Classroom',
    MGC_GLRY: 'Gallery',
    SHP_DK00: 'Main Deck',
    ALL0: 'Overview',
    VLLG: 'Village',
};

const findWord = (code: string): string | undefined => ROOM_WORDS[code] ?? ROOM_WORDS[code.slice(code.indexOf('_') + 1)];

export interface LomRoomName {
    /** what a doorway to it says it leads to */
    readonly door: string;
    /** its floor's, which says the land too; the land is in either only once */
    readonly floor: string;
    /** Given where the floor's name says the land: the app's line under it then says what the land is in, not the land again. */
    readonly levels?: readonly string[];
}

const WORLD = "Fa'Diel";
const inTheLand = (name: string): LomRoomName => ({ door: name, floor: name, levels: [WORLD, name] });

/** Each of a land's rooms' names by its scene, no two alike. */
export function lomRoomNames(land: string, rooms: ReadonlyArray<Pick<LomRoomFloorplan, 'sceneId' | 'sceneCode'>>): Map<number, LomRoomName> {
    const sorted = [...rooms].sort((a, b) => a.sceneId - b.sceneId);
    const seen = new Map<string | undefined, number>();
    return new Map(
        sorted.map(({ sceneId, sceneCode }) => {
            const word = findWord(sceneCode);
            const nth = (seen.get(word) ?? 0) + 1;
            seen.set(word, nth);
            if (word === undefined) return [sceneId, inTheLand(`${land}, ${nth}`)];
            const door = nth === 1 ? word : `${word} ${nth}`;
            /* one of the Orchard's rooms is the Orchard */
            return [sceneId, word === land ? inTheLand(door) : { door, floor: `${land} — ${door}` }];
        }),
    );
}
