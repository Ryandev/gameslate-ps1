/** A door to a room there is nothing to call. */
export const DOORWAY = 'Doorway';
/** What a room is called that the disc has no word for. */
const NAMELESS = 'Area';

/**
 * A place's rooms by the word the disc has for each. The Map's floor buttons need names that differ, so
 * rooms that share a word, or have none, are counted within the place, from 1: never by the game's own
 * number for them, which says nothing to a player.
 */
export function countedRoomNames(words: ReadonlyArray<string | null>): string[] {
    const named = words.map(word => word ?? NAMELESS);
    return named.map((word, i) =>
        named.filter(w => w === word).length === 1 ? word : `${word} ${named.slice(0, i + 1).filter(w => w === word).length}`,
    );
}
