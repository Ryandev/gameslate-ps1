import { guardNotNull, type Catalogue, type CollectibleSet, type Condition } from '@mabelguide/sdk';
import type { Bof4Feat } from './feats.js';
import { bof4Over } from './story.js';
import { BOF4_SAFE_TO_NAME } from './things.js';

/*
 * The masters, each a side quest: what they want to see, how much for each gift, and how much of it the player has. How much is in
 * the disc's own files, and how far one is, in the save.
 */
export interface Bof4Master {
    readonly name: string;
    readonly at: string;
    readonly where: string;
    /** The step after which the player has been there. */
    readonly from: string;
    readonly wants: Bof4Feat;
    /** How much, gift by gift. */
    readonly marks: readonly number[];
    readonly note?: string;
}
/** In the game's own order. */
export const BOF4_MASTERS: readonly Bof4Master[] = [
    { name: 'Rwolf', at: 'kurok', where: 'Kurok, near the first wreck', from: 'repair', wants: 'hits', marks: [5, 10, 15, 20] },
    { name: 'Momo', at: 'wyndia', where: 'Wyndia', from: 'king', wants: 'hours', marks: [25, 30, 40, 50] },
    { name: 'Kryrik', at: 'shikk', where: 'Shikk', from: 'sailors', wants: 'hits', marks: [30, 40, 50, 70] },
    { name: 'The Abbess', at: 'chek', where: 'Chek', from: 'ice_peak', wants: 'kinds', marks: [70, 85, 100] },
    { name: 'Njomo', at: 'near-ahm-fen', where: 'Near Ahm Fen', from: 'king', wants: 'faeries', marks: [8, 12, 16, 20] },
    { name: 'Gyosil', at: 'lyp', where: 'Lyp', from: 'ashore', wants: 'fishing', marks: [4000, 6000, 9500] },
    { name: 'Stoll', at: 'hideout', where: 'The Hideout', from: 'thief', wants: 'bag', marks: [80, 120] },
    { name: 'Una', at: 'worent', where: 'Worent', from: 'chief_wanted', wants: 'combo', marks: [1500, 3000, 10000] },
    { name: 'Bunyan', at: 'hut', where: 'The Hut in the west', from: 'chickens', wants: 'blow', marks: [3000, 5000, 8000, 12000] },
    { name: 'Lyta', at: 'synesta', where: 'Synesta', from: 'told', wants: 'level', marks: [20, 25, 30], note: 'She takes somebody on only while one of you learns from the master who asks for fishing points.' },
    { name: 'Kahn', at: 'near-saldine', where: 'Near Saldine', from: 'out_of_marsh', wants: 'fights', marks: [300, 400, 500, 600] },
];
export const BOF4_FEAT_WORDS: Readonly<Record<Bof4Feat, string>> = {
    hits: 'Hits in one combo', hours: 'Hours played', kinds: 'Kinds of enemy fought', faeries: 'Faeries who live in their village', fishing: 'Fishing points',
    bag: 'Different things in your bag', combo: 'Damage in one combo', blow: 'Damage in one hit', level: 'Ryu’s level', fights: 'Fights fought',
};
export const bof4FeatCounter = (feat: Bof4Feat): string => `feat_${feat}`;
export const bof4GaveCounter = (master: number): string => `gave_${master + 1}`;

export const BOF4_MASTER_COUNTERS: Catalogue['counters'] = [
    ...Object.entries(BOF4_FEAT_WORDS).map(([feat, label]) => ({ id: `feat_${feat}`, label, amount: true as const, revealWhen: BOF4_SAFE_TO_NAME })),
    ...BOF4_MASTERS.map(({ name, marks, from }, i) => ({ id: bof4GaveCounter(i), label: `Gifts from ${name}`, max: marks.length, revealWhen: bof4Over(from) })),
];

export const BOF4_MASTER_MISSIONS: Catalogue['missions'] = BOF4_MASTERS.map(({ name, where, from, wants, marks, note }, i) => {
    const [met, last] = [bof4Over(from), marks.at(-1)];
    guardNotNull(last, name);
    const gave = (gifts: number): Condition => ({ counter: bof4GaveCounter(i), gte: gifts });
    return {
        id: `master_${i + 1}`, title: name, group: 'side' as const, section: 'Masters', where, revealWhen: met, availableWhen: met,
        needsText: `${BOF4_FEAT_WORDS[wants]}: ${marks.join(', ')}`,
        ...(note ? { detail: note } : {}),
        progress: { counter: bof4FeatCounter(wants), target: last },
        steps: marks.map((mark, gift) => ({ id: `gift_${gift + 1}`, label: `Talk to them at ${mark}`, done: gave(gift + 1) })),
        done: gave(marks.length),
    };
});
export const BOF4_MASTER_SECTIONS: Catalogue['missionSections'] = [{
    section: 'Masters',
    note: 'A pupil grows in the way their master teaches, with each level they gain. Show a master what they want to see, and they teach a skill or give you something.',
}];

export interface Bof4Shape {
    /** The number of its name on the disc, that name, and the one the game's list has once it has grown. */
    readonly skill: number;
    readonly name: string;
    readonly grown?: string;
    /** The place that gives it, and how one finds it there. */
    readonly at: string;
    readonly where: string;
    /** The step after which the player can go there; none where the story itself brings it. */
    readonly from?: string;
}
/** By the game's own order of them. */
export const BOF4_SHAPES: readonly Bof4Shape[] = [
    { skill: 211, name: 'Aura', at: 'tomb-first', where: 'With the story, early on' },
    { skill: 212, name: 'Kaiser', at: 'empty-village', where: 'With the story' },
    { skill: 215, name: 'Wyvern', grown: 'Weyr', at: 'mt-giga', where: 'Mt. Giga', from: 'put_off' },
    { skill: 217, name: 'Myrmidon', grown: 'Knight', at: 'near-tomb', where: 'Near Tomb, a “?” on the World Map', from: 'chickens' },
    { skill: 221, name: 'Behemoth', grown: 'Mammoth', at: 'near-pabpab', where: 'Near Pabpab, a “?” on the World Map', from: 'tide' },
    { skill: 223, name: 'Mutant', grown: 'Punk', at: 'en-jhou', where: 'En Jhou. Its weak wall breaks only with Ershin in the lead', from: 'fu' },
];
export const BOF4_SHAPES_COUNTER = 'shapes';
export const bof4ShapeFlag = (shape: number): string => `shape_${shape + 1}`;
export const BOF4_SHAPES_SET: CollectibleSet = {
    id: 'dragon_shapes', title: 'Dragon shapes', noun: 'shape', counter: BOF4_SHAPES_COUNTER,
    entries: BOF4_SHAPES.map(({ name, grown, where, from }, i) => {
        const has: Condition = { flag: bof4ShapeFlag(i) };
        return { id: bof4ShapeFlag(i), name: grown ? `${name}, once grown ${grown}` : name, where, collectedBy: has, revealWhen: i === 0 ? BOF4_SAFE_TO_NAME : from === undefined ? has : { any: [has, bof4Over(from)] } };
    }),
};
