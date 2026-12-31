/*
 * Which of a guide's texts name a thing, as the app tells names (the sdk's `namesMatcher`). Every game here loads at once and has
 * seconds to do it, and the app's own search makes a pattern for each name, of every letter there is: 145 of them were a tenth of a
 * load. So its rules are written out here again, for one name in plain text; `load.test.ts` holds the two to the same answers.
 */

const FEWEST_CHARS = 3;
const LETTER_OR_DIGIT = /[\p{L}\p{N}]/u;

/** Quotes that look alike are one, and so are capitals and small letters. */
const folded = (text: string): string =>
    text.replace(/[\u2018\u2019\u201A\u201B\u02BC\u02B9\u2032\u0060\u00B4\uFF07]/g, "'").replace(/[\u201C\u201D\u201E\u201F\u2033\u00AB\u00BB\uFF02]/g, '"').toLowerCase();

/** A leading article is left aside, where two words or more follow it. */
function tidied(name: string): string {
    const whole = folded(name.trim());
    const rest = whole.replace(/^(?:the|an?)\s+/, '');
    return /\s/.test(rest) ? rest : whole;
}

const isInWord = (char: string | undefined): boolean => char !== undefined && LETTER_OR_DIGIT.test(char);

/** The last of `starts`, which go up, that isn't past `place`. */
function lastBefore(starts: readonly number[], place: number): number {
    let [low, high] = [0, starts.length - 1];
    while (low < high) {
        const middle = Math.ceil((low + high) / 2);
        if ((starts[middle] ?? Infinity) <= place) low = middle;
        else high = middle - 1;
    }
    return low;
}

/** For one list of texts: the places in it of those that name a thing, first to last. */
export function textsNaming(texts: readonly string[]): (name: string) => readonly number[] {
    /* one text of them all, for most names are in one or two: asking each text for each name was a tenth of the load's steps (LOAD-01) */
    const starts: number[] = [];
    let all = '';
    for (const text of texts) {
        starts.push(all.length);
        all += `${folded(text)}\n`;
    }
    const found = new Map<string, readonly number[]>();
    const search = (name: string): readonly number[] => {
        const words = tidied(name);
        if (words.length < FEWEST_CHARS || words === 'the') return [];
        const naming: number[] = [];
        for (let at = all.indexOf(words); at >= 0; ) {
            /* as words of its own, not inside a longer one; the next text is where to go on once it is */
            const isThere = !isInWord(all[at - 1]) && !isInWord(all[at + words.length]);
            const text = isThere ? lastBefore(starts, at) : 0;
            if (isThere) naming.push(text);
            at = all.indexOf(words, isThere ? (starts[text + 1] ?? all.length) : at + 1);
        }
        return naming;
    };
    return name => {
        const known = found.get(name) ?? search(name);
        found.set(name, known);
        return known;
    };
}
