import { guardNotNull } from '@mabelguide/sdk';
import { bof4MapId, type Bof4MapKind } from './program.js';

/*
 * The places of the first stretch, each with the game's own files for it. A name is the one the game's map gives it. A
 * file is a map of the game's, by its kind (M a town, S inside, D the wilds, E on the way) and number, and a section of
 * it a room.
 */
export const BOF4_GAME_ID = 'breath-of-fire-iv';
/** Anywhere the Map has nothing for yet. */
export const BOF4_ELSEWHERE_ID = 'elsewhere';

export interface Bof4Place {
    readonly id: string;
    readonly name: string;
    readonly files: readonly string[];
}
const place = (id: string, name: string, files: string): Bof4Place => ({ id, name, files: files.split(' ') });

export const BOF4_PLACES: readonly Bof4Place[] = [
    place('crash', 'Crash', 'E015 E016 E017'),
    place('cliff', 'Cliff', 'D020'),
    place('sarai', 'Sarai', 'M000 S001 S004'),
    place('valley', 'Valley', 'D028 D029 S009'),
    place('chamba', 'Chamba', 'M003 S007 S008'),
    place('north-chamba', 'N.Chamba', 'D074 D012 D051 D042'),
    place('kurok', 'Kurok', 'D086'),
    place('dam', 'Dam', 'D000 D004 D005'),
    place('kyria', 'Kyria', 'M001 S005 S006 D032 D008 D017 D009 D007'),
    place('woods', 'Woods', 'D019 D021 D006 D022 D023 D025'),
    place('synesta', 'Synesta', 'M002 S011'),
];

/** Sections a file has that are of no use: their lists point outside it, and nothing leads to them. */
export const BOF4_LEFT_OUT: ReadonlySet<string> = new Set(['D021:5', 'D021:6', 'D021:7']);

export const bof4PlaceOf = (file: string | null): Bof4Place | undefined => BOF4_PLACES.find(p => file !== null && p.files.includes(file));

const KINDS: Readonly<Record<string, Bof4MapKind>> = { M: 'M', S: 'S', D: 'D', E: 'E' };
/** A file's number in the game: `M000` is 0x1000. */
export function bof4IdOf(file: string): number {
    const kind = KINDS[file.charAt(0)];
    guardNotNull(kind, () => `${file} is no map`);
    return bof4MapId(kind, Number(file.slice(1)));
}

const FLOORS_A_MAP = 256;
/** A floor's number for the Map: the state says it, and each layer has the ones it draws. */
export const bof4Room = (map: number, floor: number): number => map * FLOORS_A_MAP + floor;
