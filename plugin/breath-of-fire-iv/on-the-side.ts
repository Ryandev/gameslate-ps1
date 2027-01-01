import type { Catalogue, Condition, ReferenceSection } from '@mabelguide/sdk';
import { bof4MarkSet, type Bof4Mark } from './marks.js';
import { bof4Over } from './story.js';
import { BOF4_CHESTS_SET } from './treasure.js';

/*
 * What the story doesn't ask for: treasure and trips, and what is there only for a time. Each is told once the story has been
 * where it is, and what goes away is told while it is still there. The masters are side quests (masters.ts).
 */
const MIST = {
    title: 'What still lives in the mist',
    text: 'The closed part of Chamba can be entered again. What waits at the bottom now is far stronger than before, and weak to magic.',
    from: bof4Over('new_friend'),
} as const;
/** The game's own mark of the one fight that can be passed by: it is set as the fight begins, and only who wins it can save afterwards. */
export const BOF4_MIST_MARK: Bof4Mark = [42, 159];
/** That fight as a side quest: Ref tells of it among the trips too. */
export const BOF4_MIST_MISSION: Catalogue['missions'][number] = {
    id: 'mist_again', title: MIST.title, where: 'N.Chamba', detail: MIST.text, group: 'side', section: 'A fight to look for', revealWhen: MIST.from, availableWhen: MIST.from, done: bof4MarkSet(BOF4_MIST_MARK),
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
            revealWhen: bof4Over('dream'),
            notes: ['The faeries build their village anew, and you tell them who does what. Food first: with more to eat there are more of them. Then let them build, and later keep a shop. What they grow and make is yours.'],
        },
        {
            id: 'side_crystals',
            title: 'Dragon crystals',
            revealWhen: bof4Over('put_off'),
            notes: ['A crystal gives a new shape to change into. Your list of dragon shapes says where each lies, once you can go there.'],
        },
        {
            id: 'side_crystal_en_jhou',
            title: 'A crystal in the ruins',
            revealWhen: bof4Over('fu'),
            notes: ['En Jhou has one too, behind walls that can be broken.'],
        },
        {
            id: 'side_dragons',
            title: 'The dragons of the land',
            revealWhen: bof4Over('dragons_word'),
            notes: [
                'The ones you called will help in a fight, if you seek each out where it lives. Only the one who is a dragon himself can talk to them, so let him lead.',
                'One lives in the mud: go back to the “?” near the Dam. One lives in the desert, by the road to Shikk.',
            ],
        },
        {
            id: 'side_rock_dragon',
            title: 'A strange rock',
            revealWhen: bof4Over('rare_thing'),
            notes: ['Somebody by the River tells stories. Talk to him about dragons, and he sends you to a rock in the quarry.'],
        },
        {
            id: 'side_travel',
            title: 'Travel at once',
            revealWhen: bof4Over('sandflier'),
            notes: ['A girl in Shyde teaches you to go back to any place you know: press SELECT on the World Map.'],
        },
        {
            id: 'side_trades',
            title: 'One treasure for another',
            revealWhen: bof4Over('sandflier'),
            notes: ['People in many towns would trade a small treasure for another: in Synesta, Wyndia, Sonne, Shyde and Shikk. Trade up from town to town. Marlok knows what each is worth.'],
        },
        {
            id: 'side_angler',
            title: MIST.title,
            revealWhen: MIST.from,
            notes: [MIST.text],
        },
    ],
};

/** Chests in a place that closes for good, and the steps they can be had between. */
export interface Bof4LastChance {
    readonly id: string;
    readonly title: string;
    readonly at: string;
    readonly where: string;
    readonly chests: readonly number[];
    readonly from: string;
    readonly until: string;
    readonly detail: string;
}
/*
 * Three places close for certain: the World Map turns the player away from the Dam and from Soma by a line of its own once the
 * story has set a mark (story.disc.test.ts), and Ludia by night is there for one flight only.
 */
export const BOF4_LAST_CHANCES: readonly Bof4LastChance[] = [
    { id: 'last_dam', title: 'Three chests in the Dam', at: 'dam', where: 'The Dam', chests: [13, 14, 15], from: 'repair', until: 'lift', detail: 'The World Map shuts the Dam once its key is handed in, so empty all three while you still hold it.' },
    { id: 'last_ludia', title: 'A chest in Ludia', at: 'ludia-night', where: 'The castle in Ludia, by night', chests: [168], from: 'back_to_ludia', until: 'night_escape', detail: 'What lies in it is to be had nowhere else. Look for it before you leave: there is no way back.' },
    { id: 'last_soma', title: 'A chest outside Soma', at: 'soma', where: 'Outside Soma, on the side away from the World Map', chests: [119], from: 'sanctum', until: 'soma', detail: 'You come to it from the town only. Look for it before you walk on into the town: nobody comes back here.' },
];
const isOpen = (chest: number): Condition => ({ bit: { set: BOF4_CHESTS_SET, index: chest >> 3, mask: 1 << (chest & 7) } });
export const BOF4_LAST_CHANCE_MISSIONS: Catalogue['missions'] = BOF4_LAST_CHANCES.map(({ id, title, where, chests, from, until, detail }) => {
    const [all, there] = [{ all: chests.map(isOpen) } satisfies Condition, bof4Over(from)];
    return {
        id, title, where, detail, group: 'side' as const, section: 'While you can', revealWhen: there, availableWhen: there,
        done: all, failed: { all: [bof4Over(until), { not: all }] },
    };
});
