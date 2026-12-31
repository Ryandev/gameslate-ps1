import type { Re3PageName } from '../resident-evil-3/place-names.js';

/*
 * The parts of the game, by its own way of numbering: which part a room's file is of, the floor of it, and what each is called. The floors
 * and their names are those the game's own map has them on.
 */

export interface Re1Place {
    /** Which part of the game, from 0, and the number of the room there. */
    readonly sheet: number;
    readonly place: number;
}

/** The rooms of a disc's stage: the mansion's two are there again as they are later, and the first seven again for the Arrange game. */
export const RE1_STAGES = { inOneGame: 7, parts: 5 } as const;
export const isRe1Arranged = (stage: number): boolean => stage >= RE1_STAGES.inOneGame;
export const re1SheetOf = (stage: number): number => (stage % RE1_STAGES.inOneGame) % RE1_STAGES.parts;

/** From which room on a part's next floor is. */
const FLOORS_FROM: readonly (readonly number[])[] = [[], [0x1a], [6], [0xd], [2, 5, 0x13]];
/** A room the game's map leaves out is a page of its own. */
export const RE1_ALONE = 8;
const NOT_ON_MAP: readonly Re1Place[] = [{ sheet: 2, place: 3 }];
/** The lift between two floors of the laboratory: the map has it on the upper one, whatever its number. */
const LIFT = { sheet: 4, place: 0x15, floor: 2 } as const;

export function re1FloorOf(sheet: number, place: number): number {
    if (NOT_ON_MAP.some(n => n.sheet === sheet && n.place === place)) return RE1_ALONE;
    if (sheet === LIFT.sheet && place === LIFT.place) return LIFT.floor;
    return (FLOORS_FROM[sheet] ?? []).filter(from => place >= from).length;
}

interface Part {
    readonly name: string;
    /** From the lowest up. */
    readonly pages: readonly Re3PageName[];
}
export const RE1_PLACES = {
    mansion: { name: 'Mansion', pages: [{ sheet: 1, floor: 1, name: 'B1' }, { sheet: 0, floor: 0, name: '1F' }, { sheet: 1, floor: 0, name: '2F' }] },
    courtyard: { name: 'Courtyard', pages: [{ sheet: 2, floor: 1, name: 'B1' }, { sheet: 2, floor: 0, name: '1F' }] },
    guardhouse: { name: 'Guardhouse', pages: [{ sheet: 3, floor: 1, name: 'B1' }, { sheet: 3, floor: 0, name: '1F' }] },
    laboratory: { name: 'Laboratory', pages: [{ sheet: 4, floor: 3, name: 'B4' }, { sheet: 4, floor: 2, name: 'B3' }, { sheet: 4, floor: 1, name: 'B2' }, { sheet: 4, floor: 0, name: 'B1' }] },
    heliport: { name: 'Heliport', pages: [{ sheet: 2, floor: RE1_ALONE, name: 'Heliport' }] },
} as const satisfies Readonly<Record<string, Part>>;

export type Re1Area = keyof typeof RE1_PLACES;
export const isRe1Area = (id: string): id is Re1Area => Object.hasOwn(RE1_PLACES, id);
export const RE1_AREAS: readonly Re1Area[] = Object.keys(RE1_PLACES).filter(isRe1Area);
export const re1PagesOf = (area: Re1Area): readonly Re3PageName[] => RE1_PLACES[area].pages;
/** The area a room's floor is in; none for a number the game has no room for. */
export const re1AreaOf = (sheet: number, floor: number): Re1Area | undefined => RE1_AREAS.find(area => re1PagesOf(area).some(p => p.sheet === sheet && p.floor === floor));

/** What the title and the menus are filed under. */
export const RE1_REGISTRY_LOCATIONS: Readonly<Record<string, string>> = Object.fromEntries(Object.entries(RE1_PLACES).map(([id, { name }]) => [id, name]));
