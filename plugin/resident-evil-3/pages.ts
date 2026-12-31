/*
 * The floors of the game's map, by its own rule. A sheet with more than one floor shows the one the player is on, and four rooms are
 * shown only by themselves, since others lie over them.
 */


const between = (at: number, from: number, to: number): boolean => at >= from && at <= to;
/** The floor of each place, from the lowest up, on the sheets that have floors. */
const FLOOR_OF: Readonly<Record<number, (place: number) => number>> = {
    2: place => (place === 0xc ? 2 : Number(place >= 0xa)),
    4: place => Number(between(place, 0, 3) || between(place, 8, 0xa)),
    5: place => Number(place >= 8),
    6: place => (between(place, 5, 8) ? 2 : Number(place <= 4)),
};
/** The places shown by themselves, by sheet; each is a page of its own past the sheet's floors. */
const ALONE: Readonly<Record<number, readonly number[]>> = { 1: [0xf, 0x12], 3: [0x10, 0x15] };
const FIRST_ALONE = 8;

export function re3FloorOf(sheet: number, place: number): number {
    const alone = ALONE[sheet]?.indexOf(place) ?? -1;
    return alone >= 0 ? FIRST_ALONE + alone : (FLOOR_OF[sheet]?.(place) ?? 0);
}

/** A page by one number, for what sorts by it. */
const FLOORS_A_SHEET = 16;
export const re3PageNumberOf = ({ sheet, floor }: { readonly sheet: number; readonly floor: number }): number => sheet * FLOORS_A_SHEET + floor;
export const re3SheetOfPage = (page: number): number => Math.floor(page / FLOORS_A_SHEET);
export const re3PageNumber = (sheet: number, place: number): number => re3PageNumberOf({ sheet, floor: re3FloorOf(sheet, place) });
