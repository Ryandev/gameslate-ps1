import { namesMatcher } from '@mabelguide/sdk';

/*
 * Which of a guide's texts name a thing, as the app tells names (`namesMatcher`). Every game here loads at once and has
 * seconds to do it, and the app's own search is the slow part of a load: a text without the name's longest word can't have the
 * name, so only those that have the word are searched.
 */

/** The last of a name's longest words. */
const longestWord = (name: string): string => name.toLowerCase().split(/[^a-z0-9]+/).reduce((longest, word) => (word.length >= longest.length ? word : longest), '');

/** For one list of texts: the places in it of those that name a thing, first to last. */
export function textsNaming(texts: readonly string[]): (name: string) => readonly number[] {
    const lower = texts.map(text => text.toLowerCase());
    const found = new Map<string, readonly number[]>();
    const search = (name: string): readonly number[] => {
        const word = longestWord(name);
        const maybe = texts.flatMap((text, at) => (lower[at]?.includes(word) === true ? [{ text, at }] : []));
        if (maybe.length === 0) return [];
        const names = namesMatcher([name]);
        return maybe.filter(({ text }) => names(text)).map(({ at }) => at);
    };
    return name => {
        const known = found.get(name) ?? search(name);
        found.set(name, known);
        return known;
    };
}
