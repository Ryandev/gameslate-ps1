import type { Bytes } from '@mabelguide/sdk';
import { FF8_LEVEL, FF8_SAVE } from './addresses.js';

/* What the game keeps of the journey. A memory card's save is the same bytes, so this reads either. */
export interface Ff8Person {
    readonly who: number;
    readonly level: number;
    readonly hp: number;
    /** How many of each spell they hold, by its number. */
    readonly spells: ReadonlyMap<number, number>;
    /** The Guardian Forces they have junctioned, by number. */
    readonly guardians: readonly number[];
}
export interface Ff8Save {
    /** Those in the party, in their order; nobody for an empty place. */
    readonly party: readonly (Ff8Person | null)[];
    readonly guardians: readonly { readonly id: number; readonly hp: number }[];
    readonly gil: number;
    readonly items: ReadonlyMap<number, number>;
    readonly seconds: number;
    readonly seedLevel: number;
    readonly story: number;
    /** How far the World Map has come. */
    readonly worldStage: number;
    /** Which of the field's people the player is. */
    readonly walker: number;
    /** How many of each card, by its number: the common ones, then the rare ones, of which there is one each. */
    readonly cards: readonly number[];
    /** The rare cards won at least once, a bit each from the lowest. */
    readonly cardsWon: readonly number[];
    /** The scripts' variables, a byte each. */
    readonly marks: readonly number[];
}

const upTo = (count: number): number[] => Array.from({ length: count }, (_, i) => i);

/** Things and how many: two bytes a slot, the number first. */
function countsIn(save: Bytes, at: number, slots: number): Map<number, number> {
    const held = new Map<number, number>();
    for (const slot of upTo(slots)) {
        const [id, count] = [save.readUInt8(at + 2 * slot), save.readUInt8(at + 2 * slot + 1)];
        if (id > 0 && count > 0) held.set(id, (held.get(id) ?? 0) + count);
    }
    return held;
}

/** Whose record somebody has: their own, or in the dream that of the one they stand in for. Null when nobody's says so. */
function recordOf(save: Bytes, who: number): number | null {
    const { people, party } = FF8_SAVE;
    if (who < party.dreamers) return who;
    return upTo(people.count).find(i => save.readUInt8(people.at + i * people.stride + people.actsAs) === who) ?? null;
}

function personIn(save: Bytes, who: number): Ff8Person | null {
    const { people, party } = FF8_SAVE;
    const record = who < party.all ? recordOf(save, who) : null;
    if (record === null) return null;
    const at = people.at + record * people.stride;
    const junctioned = save.readUInt16LE(at + people.guardians);
    return {
        who,
        level: Math.min(FF8_LEVEL.most, Math.floor(save.readUInt32LE(at + people.exp) / FF8_LEVEL.exp) + 1),
        hp: save.readUInt16LE(at + people.hp),
        spells: countsIn(save, at + people.spells, people.spellSlots),
        guardians: upTo(FF8_SAVE.guardians.count).filter(id => ((junctioned >> id) & 1) === 1),
    };
}

export function readFf8Save(save: Bytes): Ff8Save {
    const { guardians, party, items, marks, cards } = FF8_SAVE;
    const walking = upTo(party.slots).map(slot => save.readUInt8(party.at + slot));
    const isDream = walking.some(who => who >= party.dreamers && who < party.all);
    return {
        party: walking.map(who => personIn(save, who)),
        guardians: upTo(guardians.count)
            .filter(id => (save.readUInt8(guardians.at + id * guardians.stride + guardians.isHere) & 1) === 1)
            .map(id => ({ id, hp: save.readUInt16LE(guardians.at + id * guardians.stride + guardians.hp) })),
        gil: save.readUInt32LE(isDream ? FF8_SAVE.dreamGil : FF8_SAVE.gil),
        items: countsIn(save, items.at, items.slots),
        seconds: save.readUInt32LE(FF8_SAVE.seconds),
        seedLevel: Math.floor(save.readUInt16LE(marks.at + FF8_SAVE.seed) / 100),
        story: save.readUInt16LE(marks.at + FF8_SAVE.story),
        worldStage: save.readUInt8(marks.at + FF8_SAVE.worldStage) & 0x1f,
        walker: save.readUInt8(marks.at + FF8_SAVE.walkers),
        cards: [
            /* the top bit says the card has been seen */
            ...upTo(cards.common).map(i => save.readUInt8(cards.at + i) & 0x7f),
            ...upTo(cards.rare).map(i => Number(save.readUInt8(cards.at + cards.common + i) === cards.isHeld)),
        ],
        cardsWon: upTo(Math.ceil(cards.rare / 8)).map(i => save.readUInt8(cards.at + cards.won + i)),
        marks: upTo(marks.bytes).map(i => save.readUInt8(marks.at + i)),
    };
}
