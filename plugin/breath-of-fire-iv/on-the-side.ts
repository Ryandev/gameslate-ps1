import { guardNotNull, type Condition, type ReferenceSection } from '@mabelguide/sdk';
import { bof4MarkSet } from './marks.js';
import { BOF4_STEPS } from './story.js';

/*
 * What the story doesn't ask for: the masters and what each wants to see, the dragons, and what is there only for a time.
 * Each is told once the story has been where it is, and what goes away is told while it is still there. How much a master
 * asks is in the disc's own files.
 */
const over = (id: string): Condition => {
    const step = BOF4_STEPS.find(s => s.id === `step_${id}`);
    guardNotNull(step, () => `no step ${id}`);
    return bof4MarkSet(step.mark);
};
const between = (from: string, to: string): Condition => ({ all: [over(from), { not: over(to) }] });

export interface Bof4Master {
    readonly name: string;
    readonly at: string;
    readonly where: string;
    /** The step after which the player has been there. */
    readonly from: string;
    readonly wants: string;
    /** How much, reward by reward. */
    readonly marks: readonly number[];
    readonly note?: string;
}
/** In the game's own order. */
export const BOF4_MASTERS: readonly Bof4Master[] = [
    { name: 'Rwolf', at: 'kurok', where: 'Kurok, near the first wreck', from: 'repair', wants: 'Hits in one combo', marks: [5, 10, 15, 20] },
    { name: 'Momo', at: 'wyndia', where: 'Wyndia', from: 'king', wants: 'Hours played', marks: [25, 30, 40, 50] },
    { name: 'Kryrik', at: 'shikk', where: 'Shikk', from: 'sailors', wants: 'Hits in one combo', marks: [30, 40, 50, 70] },
    { name: 'The Abbess', at: 'chek', where: 'Chek', from: 'ice_peak', wants: 'Kinds of enemy fought', marks: [70, 85, 100] },
    { name: 'Njomo', at: 'near-ahm-fen', where: 'Near Ahm Fen', from: 'king', wants: 'Faeries in the faerie village', marks: [8, 12, 16, 20] },
    { name: 'Gyosil', at: 'lyp', where: 'Lyp', from: 'ashore', wants: 'Fishing points', marks: [4000, 6000, 9500] },
    { name: 'Stoll', at: 'hideout', where: 'The Hideout', from: 'thief', wants: 'Different things in your bag', marks: [80, 120] },
    { name: 'Una', at: 'worent', where: 'Worent', from: 'chief_wanted', wants: 'Damage in one combo', marks: [1500, 3000, 10000] },
    { name: 'Bunyan', at: 'hut', where: 'The Hut in the west', from: 'chickens', wants: 'Damage in one hit', marks: [3000, 5000, 8000, 12000] },
    { name: 'Lyta', at: 'synesta', where: 'Synesta', from: 'told', wants: 'Ryu’s level', marks: [20, 25, 30], note: 'She takes somebody on only while one of you is Gyosil’s pupil.' },
    { name: 'Kahn', at: 'near-saldine', where: 'Near Saldine', from: 'out_of_marsh', wants: 'Fights fought', marks: [300, 400, 500, 600] },
];

export const BOF4_MASTERS_SECTION: ReferenceSection = {
    id: 'masters',
    title: 'Masters',
    defaultOpen: false,
    entries: [
        {
            id: 'masters_how',
            title: 'What a master does',
            notes: ['A pupil grows in the way their master teaches, with each level they gain. Show a master what they want to see, and they teach a skill or give you something. Talk to them again each time you reach a mark.'],
        },
        ...BOF4_MASTERS.map(({ name, where, from, wants, marks, note }) => ({
            id: `master_${name.replace(/\W+/g, '_').toLowerCase()}`,
            title: name,
            revealWhen: over(from),
            rows: [{ label: 'Where', detail: where }, { label: wants, detail: marks.join(', ') }],
            ...(note ? { notes: [note] } : {}),
        })),
    ],
};

/** Treasure and trips the story doesn't lead to, each told once it can be had. */
export const BOF4_SIDE_SECTION: ReferenceSection = {
    id: 'on_the_side',
    title: 'Worth a trip',
    defaultOpen: false,
    entries: [
        {
            id: 'side_faeries',
            title: 'The faerie village',
            revealWhen: over('dream'),
            notes: ['The faeries build their village anew, and you tell them who does what. Food first: with more to eat there are more of them. Then let them build, and later keep a shop. What they grow and make is yours.'],
        },
        {
            id: 'side_crystals',
            title: 'Dragon crystals',
            revealWhen: over('mayor'),
            notes: ['A crystal gives a new shape to change into. One lies in the Woods.'],
        },
        {
            id: 'side_crystal_en_jhou',
            title: 'A crystal in the ruins',
            revealWhen: over('fu'),
            notes: ['En Jhou has one too, behind walls that can be broken.'],
        },
        {
            id: 'side_dragons',
            title: 'The dragons of the land',
            revealWhen: over('dragons_word'),
            notes: [
                'The ones you called will help in a fight, if you seek each out where it lives. Only the one who is a dragon himself can talk to them, so let him lead.',
                'One lives in the mud: go back to the “?” near the Dam. One lives in the desert, by the road to Shikk.',
            ],
        },
        {
            id: 'side_rock_dragon',
            title: 'A strange rock',
            revealWhen: over('rare_thing'),
            notes: ['Somebody by the River tells stories. Talk to him about dragons, and he sends you to a rock in the quarry.'],
        },
        {
            id: 'side_travel',
            title: 'Travel at once',
            revealWhen: over('sandflier'),
            notes: ['A girl in Shyde teaches you to go back to any place you know: press SELECT on the World Map.'],
        },
        {
            id: 'side_trades',
            title: 'One treasure for another',
            revealWhen: over('sandflier'),
            notes: ['People in many towns would trade a small treasure for another: in Synesta, Wyndia, Sonne, Shyde and Shikk. Trade up from town to town. Marlok knows what each is worth.'],
        },
        {
            id: 'side_angler',
            title: 'What still lives in the mist',
            revealWhen: over('new_friend'),
            notes: ['The closed part of Chamba can be entered again. What waits at the bottom now is far stronger than before, and weak to magic.'],
        },
    ],
};

/** Only what the disc's own lists take away for good, or keep for a time: told while it is there. */
export const BOF4_LAST_CHANCE_SECTION: ReferenceSection = {
    id: 'while_you_can',
    title: 'While You Can',
    defaultOpen: true,
    entries: [
        {
            id: 'last_kyoin',
            title: 'The stalls in Kyoin',
            revealWhen: between('ymechaf', 'sandflier'),
            notes: ['No other shop sells the Scramasax, the Magic Wand, the Steel Bat and the Chain Cap. The stalls go for good once you ask in Shyde for a passage.'],
        },
        {
            id: 'last_ludia',
            title: 'A chest in Ludia',
            revealWhen: between('back_to_ludia', 'night_escape'),
            notes: ['Artemis’ Cap lies in a chest in the castle by night. Nothing else on the disc gives you one, so look for it before you leave.'],
        },
    ],
};
