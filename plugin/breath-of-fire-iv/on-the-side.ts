import type { Catalogue, Condition, ReferenceSection } from '@mabelguide/sdk';
import { bof4Over } from './story.js';
import { BOF4_CHESTS_SET } from './treasure.js';

/*
 * What the story doesn't ask for: treasure and trips, and what is there only for a time. Each is told once the story has been
 * where it is, and what goes away is told while it is still there. The masters are side quests (masters.ts).
 */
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
            id: 'side_kyoin',
            title: 'The stalls in Kyoin',
            revealWhen: bof4Over('ymechaf'),
            notes: ['No other shop sells the Scramasax, the Magic Wand, the Steel Bat and the Chain Cap. The stalls go for good once you ask in Shyde for a passage.'],
        },
        {
            id: 'side_crystals',
            title: 'Dragon crystals',
            revealWhen: bof4Over('mayor'),
            notes: ['A crystal gives a new shape to change into. One lies in the Woods.'],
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
            title: 'What still lives in the mist',
            revealWhen: bof4Over('new_friend'),
            notes: ['The closed part of Chamba can be entered again. What waits at the bottom now is far stronger than before, and weak to magic.'],
        },
    ],
};

/** The one chest that the disc's own lists take away for good: its mark, and the steps it is there between. */
export const BOF4_LUDIA_CHEST = 168;
const opened: Condition = { bit: { set: BOF4_CHESTS_SET, index: BOF4_LUDIA_CHEST >> 3, mask: 1 << (BOF4_LUDIA_CHEST & 7) } };
export const BOF4_LAST_CHANCE_MISSIONS: Catalogue['missions'] = [{
    id: 'last_ludia', title: 'A chest in Ludia', group: 'side', section: 'While you can', where: 'The castle in Ludia, by night',
    revealWhen: bof4Over('back_to_ludia'), availableWhen: bof4Over('back_to_ludia'),
    detail: 'What lies in it is to be had nowhere else. Look for it before you leave: there is no way back.',
    done: opened, failed: { all: [bof4Over('night_escape'), { not: opened }] },
}];
