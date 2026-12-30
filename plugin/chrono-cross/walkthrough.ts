import type { Condition, Walkthrough } from '@mabelguide/sdk';
import { wayInPinId } from '../ways-in.js';
import { scriptBitSet } from './addresses.js';
import { CC_MISSIONS, chapterReachedOrAgain } from './missions.js';
import type { CcWorld } from './places.js';

/*
 * What to do next, chapter by chapter (CC-24 to CC-27). The words are this pack's own.
 *
 * A step ends on what the save says: the story's own count (SCENARIO), at a value a script on the
 * disc sets; a key item the story hands over and never takes back in the same chapter; a bit a
 * script sets as the thing is done; or being in the one place the step sends the player to. The first way listed is the fine one, and the count
 * at which the story is past the step comes last, so a step can't be left behind undone. The core
 * takes a chapter as over once its LAST step is done, so that one ends on the chapter's own end.
 *
 * Who helps, who joined and which way round a choice went is in the words, never in a condition:
 * the story's count goes on the same either way.
 */

interface StepSpec {
    readonly id: string;
    readonly title: string;
    readonly text: string;
    /** where the step is done, a place's id */
    readonly at: string;
    /**
     * The world whose map marks the way in to that place (NEXT-01). Left out: a step inside, one that starts in
     * another place or world, one of several places, and one with more than one way to go.
     */
    readonly world?: CcWorld;
    /** the SCENARIO value that says the story is past the step; the chapter's end when left out */
    readonly past?: number;
    /** what ends the step before that */
    readonly when?: Condition;
}

const has = (id: string): Condition => ({ has: id });
const at = (id: string): Condition => ({ at: id });

/* the bone in the restaurant's back room (README, Things run) */
const BONE_TAKEN = scriptBitSet(129, 128);
/* set in the room where the last of the three pups is caught (rooms 50, 52 and 54) */
const PUPS_CAUGHT = scriptBitSet(448, 4);
/* set as the boat leaves Guldove, for the cure or for good (room 204) */
const BOAT_FOUND = scriptBitSet(393, 8);
/* set as the hermit's talk indoors ends (room 283); bit 1 is only him coming out to ask the party in */
const HERMIT_HEARD = scriptBitSet(210, 16);
/* set in the first street of the village, as someone there takes fright at the party (room 27) */
const VILLAGE_FLED = scriptBitSet(133, 64);
/* set as the scene after the dive ends and carries the party to the harbour (room 449) */
const DIVE_DONE = scriptBitSet(276, 4);

const STEPS: ReadonlyArray<readonly StepSpec[]> = [
    /* 1 */
    [
        {
            id: 'step_dream_fort',
            title: 'Climb to the top of the fort',
            text: 'Leave the lift and take the stairs outside the main chamber. Follow the upper walkway round and press Cross at the giant crystal. That lights the platform back inside, at the centre: stand on it to go up.',
            at: 'fort-dragonia-prologue',
            past: 4,
        },
        {
            id: 'step_dream_wake',
            title: 'See what waits at the top',
            text: 'Walk on. There is nothing to win or lose here, and the village comes next.',
            at: 'fort-dragonia-prologue',
        },
    ],
    /* 2 */
    [
        {
            id: 'step_arni_bone',
            title: 'Find a bone in the restaurant',
            text: 'Arni’s restaurant has a room at the back: look under its bed. The pink dog on the green wants the Heckran Bone, and joins you for it. You can leave this out and go straight to the pier.',
            at: 'arni-village',
            world: 'home',
            when: BONE_TAKEN,
        },
        {
            id: 'step_arni_pier',
            title: 'Go to the pier',
            text: 'Someone is waiting for you at the end of Arni’s pier. Talk to her to be sent on an errand.',
            at: 'arni-village',
            world: 'home',
        },
    ],
    /* 3 */
    [
        {
            id: 'step_komodo_scales',
            title: 'Collect three Komodo Scales',
            text: 'Lizard Rock is south-west of Arni. Push the boulder to shut one pup in, chase the second round its loop, and jump down on the third from the ledge with Cross. Then a big blue one attacks: red Elements hurt it most.',
            at: 'lizard-rock',
            world: 'home',
            when: PUPS_CAUGHT,
        },
        {
            id: 'step_opassa_leena',
            title: 'Meet Leena on Opassa Beach',
            text: 'Go out of Lizard Rock’s south side to the beach just below it. Talk to Leena with the three scales. Your answers change nothing later.',
            at: 'opassa-beach-home',
            world: 'home',
        },
    ],
    /* 4 */
    [
        {
            id: 'step_back_to_arni',
            title: 'Walk back to Arni',
            text: 'Go north through Lizard Rock again. The creatures there are stronger now, so heal first.',
            at: 'arni-village',
            world: 'another',
            when: at('arni-village'),
        },
        {
            id: 'step_arni_leena',
            title: 'Find Leena on the pier',
            text: 'Things are not as you left them. Ask around the village, then talk to Leena at the end of the pier.',
            at: 'arni-village',
            world: 'another',
        },
    ],
    /* 5 */
    [
        {
            id: 'step_cape_howl',
            title: 'Go to Cape Howl',
            text: 'It is on the coast, a short walk from Arni. Stand on a geyser as it blows to be thrown up to the next ledge.',
            at: 'cape-howl',
            world: 'another',
            when: at('cape-howl'),
        },
        {
            id: 'step_cape_stone',
            title: 'Look at the stone at the top',
            text: 'Climb to the end of the cape and read the stone. A fight with three soldiers follows, and a girl comes to help. Beat the one with the axe first.',
            at: 'cape-howl',
            world: 'another',
        },
    ],
    /* 6 */
    [
        {
            id: 'step_kid_answer',
            title: 'Answer Kid',
            text: 'Say yes and Kid comes along. Turn her down three times and Leena comes instead; Kid can still join in Termina. Either way you are taken back to Arni.',
            at: 'arni-village',
            world: 'another',
            when: at('arni-village'),
        },
        {
            id: 'step_arni_night',
            title: 'Spend the night and set out',
            text: 'After the night in Arni, leave in the morning. The straw figure in the basement of one of the huts joins if you carry the Shark Tooth.',
            at: 'arni-village',
            world: 'another',
        },
    ],
    /* 7 */
    [
        {
            id: 'step_fossil_valley',
            title: 'Cross Fossil Valley to Termina',
            text: 'The valley is north of Arni. Tell the soldier at the way in that you are the exorcists he sent for. Two bunglers stop you near the far side; then walk on into Termina.',
            at: 'termina',
            world: 'another',
            past: 32,
        },
        {
            id: 'step_termina_guide',
            title: 'Choose a guide to Viper Manor',
            text: 'First talk to the man polishing the statue at the top of Termina. Then pick one of three: the magician in the bar, the singer by way of the girl on the ship at the dock, or the young hero in the smithy’s back room, who wants his medal back from a boy in the yard. The other two will not join later.',
            at: 'termina',
            world: 'another',
        },
    ],
    /* 8 */
    [
        {
            id: 'step_manor_grounds',
            title: 'Reach the manor grounds',
            text: 'With Guile, take the boat by the shrines to the bluffs and climb. With Nikki, go through Shadow Forest: with the Aroma Pouch, a round plant gives you coloured pollen, a creature of that colour follows it, and the big one in the way eats that and moves. With Pierre, walk up to the front gate. Then wait for night.',
            at: 'viper-manor',
            past: 44,
        },
        {
            id: 'step_manor_key',
            title: 'Get the Manor Key',
            text: 'Go round to the dragons’ shed at the back, keeping out of the searchlights. The keeper wants them fed: ten goes does it, and he lets you open the cupboard.',
            at: 'viper-manor',
            when: has('key_manor_key'),
            past: 48,
        },
        {
            id: 'step_manor_library',
            title: 'Find the library',
            text: 'Any code you give the snake statue drops you into a cell. Beat the guards and wear their uniforms. A soldier has the real code on the wall of the sleeping quarters by the kitchen. The library is past the left door of the throne room and over a long bridge.',
            at: 'viper-manor',
            past: 48,
        },
        {
            id: 'step_manor_top',
            title: 'Go up to the lord’s rooms',
            text: 'In the throne room, find two switches: one is on the second pillar to the left, round its back, and one on the arm of the throne. Save, and put white Elements on your party before you go in.',
            at: 'viper-manor',
        },
    ],
    /* 9 */
    [
        {
            id: 'step_guldove_doctor',
            title: 'Hear what the doctor says',
            text: 'You wake in Guldove. Talk to the doctor, then choose: look for the cure he names, or give it up. Both ways go on, and different people join.',
            at: 'guldove',
            world: 'another',
            past: 56,
        },
        {
            id: 'step_guldove_boat',
            title: 'Get a boat from Guldove',
            text: 'Talk to the people at the pier. The young boatman takes you if you want the cure, and his mother if you do not.',
            at: 'guldove',
            world: 'another',
            when: BOAT_FOUND,
            past: 58,
        },
        {
            id: 'step_cure_or_termina',
            title: 'Find the cure, or go on to Termina',
            text: 'For the cure, ask the dwarf in Guldove’s bar for his Green Tinkler, cross over at Opassa Beach with the Astral Amulet, and look in the Hydra Marshes. The beast there is weak to green; take its Humour back to the doctor. With or without it, meet Glenn at the way into Termina to go on.',
            at: 'termina',
        },
    ],
    /* 10 */
    [
        {
            id: 'step_hermit_talk',
            title: 'Talk to the hermit',
            text: 'Take the boat at Termina’s docks, with Korcha or with his mother Macha. At the Hermit’s Hideaway, Harle is in the way: use white Elements. The hermit then asks you in. Talk to him below.',
            at: 'hermits-hideaway',
            when: HERMIT_HEARD,
        },
        {
            id: 'step_hermit_ship',
            title: 'Sail into the fog',
            text: 'Take the boat from the hideaway towards Mount Pyre. A thick fog lies on the sea there. Sail up to it and choose to go on.',
            at: 'world-map-another',
            world: 'another',
        },
    ],
    /* 11 */
    [
        {
            id: 'step_captain_tests',
            title: 'Take the captain’s tests',
            text: 'Fight the crew’s monsters, then the captain himself. Win or lose, you wake in the hold.',
            at: 'ss-invincible',
            past: 76,
        },
        {
            id: 'step_ghost_deck',
            title: 'Fight your way up to the deck',
            text: 'Put on white Elements and climb from the hold. A pirate in a lower room has the key you need, and a vent leads past the fire. Hit the last ghost with plain attacks until the haze over the field lifts, then with white. Leave black at home.',
            at: 'ss-invincible',
        },
    ],
    /* 12 */
    [
        {
            id: 'step_ice_breath',
            title: 'Get the Ice Breath',
            text: 'You can skip this and go straight to Mount Pyre, but its lava hurts without the Ice Breath. Cross to your own world on Opassa Beach. Pay the sleepy fisherman on Arni’s pier 100 G for his boat and sail to Water Dragon Isle. Beat the dwarves and their tank, and the dragon there gives it to you.',
            at: 'water-dragon-isle',
            world: 'home',
            /* no script on the mountain asks for it, but to pick one of two fights (room 300) */
            when: { any: [has('key_ice_breath'), at('mount-pyre')] },
        },
        {
            id: 'step_mount_pyre',
            title: 'Cross Mount Pyre',
            text: 'In the other world, land at Pyre Shore. Heal often if you walk through the lava without the Ice Breath. Blue Elements beat the Fire Dragon. Three Dragoons wait near the end, and Glenn may step in to help.',
            at: 'mount-pyre',
            world: 'another',
        },
    ],
    /* 13 */
    [
        {
            id: 'step_fort_gate',
            title: 'Go on to Fort Dragonia',
            text: 'Leave Mount Pyre by its far side and walk to the fort. Heal and save before you go in.',
            at: 'fort-dragonia',
            world: 'another',
            when: at('fort-dragonia'),
        },
        {
            id: 'step_fort_crystals',
            title: 'Turn off the four crystals and climb',
            text: 'Four side halls lead off the round room. Solve each and turn off its coloured crystal. Two guardians later the way up is open. Save before the top: two hard fights come one after the other, and white Elements help in both.',
            at: 'fort-dragonia',
            world: 'another',
        },
    ],
    /* 14 */
    [
        {
            id: 'step_vortex_hut',
            title: 'Rest in the hut',
            text: 'Step on the branch so the berry drops, and the old woman comes out for it. Slip in behind her and lie down. Sprigg joins you when you get up.',
            at: 'temporal-vortex',
            past: 104,
        },
        {
            id: 'step_vortex_tower',
            title: 'Find the way out of this place',
            text: 'Follow the figure through the same doors it takes. Harle turns up and joins. Pull the lever and drop into the round pit.',
            at: 'temporal-vortex',
        },
    ],
    /* 15 */
    [
        {
            id: 'step_marshes_beach',
            title: 'Walk from the marshes to Opassa Beach',
            text: 'Harle says where to go next. Leave the Hydra Marshes and walk to the beach. You can look round the marshes first.',
            at: 'opassa-beach-home',
            world: 'home',
            when: at('opassa-beach-home'),
        },
        {
            id: 'step_beach_crossing',
            title: 'Try to cross to the other world',
            text: 'Stand where you crossed before and use the Astral Amulet. See what happens.',
            at: 'opassa-beach-home',
            world: 'home',
        },
    ],
    /* 16 */
    [
        {
            id: 'step_home_arni',
            title: 'Go home to Arni',
            text: 'Walk north from the beach. People run from you now, and that is meant to happen.',
            at: 'arni-village',
            world: 'home',
            when: { any: [VILLAGE_FLED, at('arni-village')] },
        },
        {
            id: 'step_home_mother',
            title: 'Look in at your own house',
            text: 'Talk to Serge’s mother. The village chief comes in to stop you: his Elements are green, so yellow ones hurt him. After the fight he joins.',
            at: 'arni-village',
            world: 'home',
        },
    ],
    /* 17 */
    [
        {
            id: 'step_home_smithy',
            title: 'See the smith in Termina',
            text: 'Go through Fossil Valley again. With Radius in the party, talk to the owner of Termina’s smithy. He joins, and from then on you can forge anywhere.',
            at: 'termina',
            world: 'home',
            /* the disc holds a script that would set the count to 118, but nothing runs it */
            when: has('key_smith_spirit'),
            past: 120,
        },
        {
            id: 'step_home_soldiers',
            title: 'Ask the soldiers about a boat',
            text: 'Talk to the soldiers in Termina, on guard by the boats and in the bar. No one sails without their commander’s leave, and he is at Viper Manor.',
            at: 'termina',
            world: 'home',
            past: 120,
        },
        {
            id: 'step_home_commander',
            title: 'Meet the commander under Viper Manor',
            text: 'Climb down the well in the ruined grounds. Follow the tunnel, take the ladder at the upper left, and pass the cells to the last door on the right.',
            at: 'viper-manor',
            world: 'home',
        },
    ],
    /* 18 */
    [
        {
            id: 'step_marbule_toma',
            title: 'Sail to Marbule',
            text: 'Norris lends you his boat in Termina. In Marbule, sleep in the first hut and go to look when you hear a voice. Toma explains the rest.',
            at: 'marbule',
            world: 'home',
            past: 125,
        },
        {
            id: 'step_zelbess_handle',
            title: 'Take the Handle on the S.S. Zelbess',
            text: 'Play Fargo in the casino. You will lose, and your boat with it. Then watch the magic show in the bar: it turns you into cats, small enough for the ladder in the inn. Up there, search the machine.',
            at: 'ss-zelbess',
            world: 'home',
            when: has('key_handle'),
            past: 126,
        },
        {
            id: 'step_zelbess_sage',
            title: 'Get help from the old cleaner',
            text: 'Change back in the dressing room by the bar. Without the Handle the game is fair, so beat Fargo. Then chase the cleaner through the cannon ports and threaten him. He fights you, and gives you the Fiddler Crab.',
            at: 'ss-zelbess',
            world: 'home',
            past: 126,
        },
        {
            id: 'step_deaths_door',
            title: 'Use the Fiddler Crab at Death’s Door',
            text: 'Sail to where the Dead Sea is walled off, and show the wall the Fiddler Crab.',
            at: 'deaths-door',
            world: 'home',
        },
    ],
    /* 19 */
    [
        {
            id: 'step_masamune_hermit',
            title: 'Take Radius to the Hermit’s Hideaway',
            text: 'The way is shut, and Radius knows why. With him in the party, go to the hideaway in your own world. He gives you the Garai Keepsake.',
            at: 'hermits-hideaway',
            world: 'home',
            past: 132,
        },
        {
            id: 'step_masamune_grave',
            title: 'Find the Einlanzer',
            text: 'The Isle of the Damned holds it. Walk straight down the great ribcage and use the Garai Keepsake at the mirror. The grave is in the middle cave. Its ghost hits very hard, so bring healing.',
            at: 'isle-of-the-damned',
            world: 'home',
            past: 136,
        },
        {
            id: 'step_masamune_door',
            title: 'Go back to Death’s Door',
            text: 'Bring the Einlanzer to the sealed way in, and it opens.',
            at: 'deaths-door',
            world: 'home',
        },
    ],
    /* 20 */
    [
        {
            id: 'step_dead_sea_pass',
            title: 'Find the Station Pass',
            text: 'On the upper road, beat the robot and look in the control room up the left tower. Then go to the Tower of Geddon. On its second floor, talk to the ghost on the bench and search the steps of the station.',
            at: 'the-dead-sea',
            when: has('key_station_pass'),
        },
        {
            id: 'step_dead_sea_top',
            title: 'Follow the children up the tower',
            text: 'Climb to the top floor and drop through the hole at the upper left, past the crashed plane. Use the healing machine and save. In the fight at the end, keep black Elements on several members and wait out the haze before you spend them.',
            at: 'the-dead-sea',
            world: 'home',
        },
    ],
    /* 21 */
    [
        {
            id: 'step_return_beach',
            title: 'Go back to Opassa Beach',
            text: 'You are taken to Marbule. Sail to the beach in your own world and stand at the crossing.',
            at: 'opassa-beach-home',
            world: 'home',
            past: 145,
        },
        {
            id: 'step_return_cross',
            title: 'Cross to the other world',
            text: 'The way is open again. On the far side a child is in trouble with shadow cats, so be ready for a fight.',
            at: 'opassa-beach-another',
            past: 148,
        },
        {
            id: 'step_return_valley',
            title: 'Go through Fossil Valley',
            text: 'Walk north past Arni. Soldiers have moved in, so listen to what they say as you pass.',
            at: 'fossil-valley',
            world: 'another',
            past: 152,
        },
        {
            id: 'step_return_bar',
            title: 'Find the hidden room in Termina’s bar',
            text: 'Talk to the bartender to be let into the back room, then try the left end of its back wall. Karsh and Zoah are inside.',
            at: 'termina',
            world: 'another',
        },
    ],
    /* 22 */
    [
        {
            id: 'step_porre_key',
            title: 'Get the Prison Key at Viper Manor',
            text: 'Choose Karsh or Zoah to come along. The guards at the gate let Lynx in. Norris is in the parlour on the first floor, and has the key.',
            at: 'viper-manor',
            world: 'another',
            when: has('key_prison_key'),
            past: 160,
        },
        {
            id: 'step_porre_cells',
            title: 'Go through the sewers to the cells',
            text: 'From the kitchen, push the two barrels, tighten the valve, and come in again to work the dams. Past the giant bug are the cells, with Fargo in the right one. The cook in the last room is red, so use blue.',
            at: 'viper-manor',
            world: 'another',
            past: 160,
        },
        {
            id: 'step_porre_escape',
            title: 'Fight your way out with Riddel',
            text: 'Head for the throne room. Grobyc is black, so use white. Then a big machine attacks twice; heal between. The way out is past the library.',
            at: 'viper-manor',
            world: 'another',
        },
    ],
    /* 23 */
    [
        {
            id: 'step_hideaway_riddel',
            title: 'Talk to Riddel at the Hermit’s Hideaway',
            text: 'Go down the ladder in the hideaway, in the other world. Riddel joins if you talk to her. Rest, and be ready to be attacked.',
            at: 'hermits-hideaway',
            world: 'another',
            past: 168,
        },
        {
            id: 'step_pearly_gates',
            title: 'Let Harle lead you to the Sea of Eden',
            text: 'Below deck on the S.S. Invincible, more people join. Pick a party and Harle takes you to a cave.',
            at: 'sea-of-eden',
        },
    ],
    /* 24 */
    [
        {
            id: 'step_dragon_emblem',
            title: 'Get the Dragon Emblem in Guldove',
            text: 'Go to Guldove in the other world. Orlha stops you there: she is blue, so use red. Then take the Tear of Hate up to the Dragon Shrine.',
            at: 'guldove',
            world: 'another',
            when: has('key_dragon_emblem'),
        },
        /* six jobs in six places, each with a thing of its own to show it: one step for each (CC-35) */
        {
            id: 'step_relic_blue',
            title: 'Win the Blue Relic on Water Dragon Isle',
            text: 'Water Dragon Isle is in your own world. Use red Elements there.',
            at: 'water-dragon-isle',
            world: 'home',
            when: has('key_blue_relic'),
        },
        {
            id: 'step_relic_yellow',
            title: 'Win the Yellow Relic on Earth Dragon Isle',
            text: 'This one is in your own world too. Throw the Explosive, roll rocks into the sand geysers, and use green Elements.',
            at: 'earth-dragon-isle',
            world: 'home',
            when: has('key_yellow_relic'),
        },
        {
            id: 'step_relic_green',
            title: 'Win the Green Relic in Gaea’s Navel',
            text: 'The way there starts in the Hydra Marshes of your own world: ask with the Beeba Flute and the Ancient Fruit. In Gaea’s Navel, clear every creature, then use yellow Elements.',
            at: 'hydra-marshes',
            when: has('key_green_relic'),
        },
        {
            id: 'step_relic_red',
            title: 'Win the Red Relic at Mount Pyre',
            text: 'Mount Pyre is in the other world. Use blue Elements there: whoever has the opposite colour does the most harm.',
            at: 'mount-pyre',
            when: has('key_red_relic'),
        },
        {
            id: 'step_relic_black',
            title: 'Win the Black Relic behind Marbule',
            text: 'The cave is behind Marbule, in the other world. Use white Elements there.',
            at: 'marbule',
            world: 'another',
            when: has('key_black_relic'),
        },
        {
            id: 'step_relic_white',
            title: 'Win the White Relic on Sky Dragon Isle',
            text: 'Sky Dragon Isle, in the other world, comes last of all. Use black Elements there.',
            at: 'sky-dragon-isle',
            world: 'another',
            when: has('key_white_relic'),
        },
        {
            id: 'step_dragon_tear',
            title: 'Get the Dragon Tear in Guldove',
            text: 'Bring all six relics to Steena in Guldove, in your own world. Show her the Dragon Emblem if you haven’t yet. She gives you the Dragon Tear and joins.',
            at: 'guldove',
            world: 'home',
            when: { any: [has('key_dragon_tear'), has('key_tear_of_love')] },
        },
        {
            id: 'step_tear_to_fort',
            title: 'Take the Dragon Tear to Fort Dragonia',
            text: 'Take it to the top of Fort Dragonia in your own world. A hard fight waits there; white Elements help.',
            at: 'fort-dragonia',
            world: 'home',
            when: has('key_tear_of_love'),
        },
        {
            id: 'step_enter_eden',
            title: 'Open the way to the Sea of Eden',
            text: 'In your own world, sail to where the Dead Sea was. Carry all six relics to the glowing points in the ruins. The game asks for Disc 2.',
            at: 'the-dead-sea',
        },
    ],
    /* 25 */
    [
        {
            id: 'step_eden_isles',
            title: 'Visit the three islands',
            text: 'Land on each of the three small islands and touch what you find. A guardian attacks after the last, so heal first. Then the way to the middle opens.',
            at: 'sea-of-eden',
            past: 188,
        },
        {
            id: 'step_card_key',
            title: 'Get the Card Key in Chronopolis',
            text: 'Beat the robot at the doors with black Elements. Below the floor, steer the small robot to put the bridge out. Turn off the lock at the panel on level 2, then take the lift to level 4. After the meeting, talk to the ghost by the harbour and search the room on the left on level 4.',
            at: 'chronopolis',
            world: 'another',
            when: has('key_card_key'),
        },
        {
            id: 'step_chronopolis_deep',
            title: 'Go down to the basement',
            text: 'Save at the docks first. Bring white Elements, a lot of healing and a Black Plate. The enemy counts down to its strongest blow, so heal before it lands.',
            at: 'chronopolis',
            world: 'another',
        },
    ],
    /* 26 */
    [
        {
            id: 'step_star_fragment',
            title: 'Find the Star Fragment',
            text: 'If Starky has not joined, find the Star Fragment at El Nido Triangle in your own world.',
            at: 'el-nido-triangle',
            world: 'home',
            when: { any: [has('key_star_fragment'), has('char_starky')] },
        },
        {
            id: 'step_starky',
            title: 'Bring Starky into the party',
            text: 'Take the Star Fragment to Sky Dragon Isle in your own world. Beat the big form with black Elements, then chase the small one until it gives in. You need Starky to go on.',
            at: 'sky-dragon-isle',
            world: 'home',
            when: has('char_starky'),
        },
        {
            id: 'step_triangle_dive',
            title: 'Dive at El Nido Triangle',
            text: 'Sail there in the other world, Starky with you. Only red Elements hurt what waits below. What you find there is for your boat.',
            at: 'el-nido-triangle',
            world: 'another',
            when: DIVE_DONE,
        },
        {
            id: 'step_chronopolis_boat',
            title: 'Get the boat ready at Chronopolis',
            text: 'You are taken from the dive to the harbour in Chronopolis, where your find goes on the boat. When you are asked, say you are ready. If you left first, sail back there.',
            at: 'chronopolis',
            world: 'another',
        },
    ],
    /* 27 */
    [
        {
            id: 'step_terra_boat',
            title: 'Take the boat up to Terra Tower',
            text: 'The boat leaves the water now. Shop and forge before you go, then steer for the tower in the sky.',
            at: 'terra-tower',
            world: 'another',
            when: at('terra-tower'),
        },
        {
            id: 'step_terra_climb',
            title: 'Climb Terra Tower',
            text: 'Its guardians come one colour at a time: yellow, red, green, black, white, blue. Use the opposite colour on each, and save in between. The enemy at the top changes colour as it goes, so bring some of each.',
            at: 'terra-tower',
            world: 'another',
        },
    ],
];

/* The last step of all. No count or item says the last fight is won, so nothing ticks it. */
const LAST_GATE = {
    id: 'step_last_gate',
    title: 'Go through the gate on Opassa Beach',
    text: 'The gate is purple, on the beach in your own world: hold up the Time Egg there. For the best ending, have the Chrono Cross on Serge and use it after an Element of each colour with nothing between: yellow, red and green first, then blue, black and white. The enemy’s own Elements count too.',
    locationId: 'opassa-beach-home',
    pinId: wayInPinId('opassa-beach-home', 'home'),
};

/*
 * The early way out counts only once the story has come to the step (`from`): being in Arni in
 * chapter 2 would otherwise end steps of chapters 4, 6 and 16, and Missions draws a chapter ahead
 * as soon as one step of it is done.
 */
function doneWhen(step: StepSpec, from: number, chapterEnd: number): Condition {
    const past: Condition = { counter: 'scenario', gte: step.past ?? chapterEnd };
    return step.when ? { any: [{ all: [step.when, { counter: 'scenario', gte: from }] }, past] } : past;
}

/* the count at which step `n` of a chapter comes up: the latest one a step before it waits on */
const comesUpAt = (steps: readonly StepSpec[], n: number, chapterStart: number): number =>
    steps.slice(0, n).reduce((at, s) => (s.when || s.past === undefined ? at : s.past), chapterStart);

export const CC_WALKTHROUGH: Walkthrough = {
    chapters: CC_MISSIONS.map((mission, i) => ({
        /* the words the chapter's quest has, held back until it opens as that is (CC-22) */
        id: `guide_${mission.id}`,
        title: mission.title,
        locationId: mission.location,
        revealWhen: chapterReachedOrAgain(i + 1),
        steps: [
            ...(STEPS[i] ?? []).map((step, n, all) => ({
                id: step.id,
                title: step.title,
                text: step.text,
                locationId: step.at,
                ...(step.world === undefined ? {} : { pinId: wayInPinId(step.at, step.world) }),
                done: doneWhen(step, comesUpAt(all, n, mission.startScenario), mission.doneScenario),
            })),
            ...(i === CC_MISSIONS.length - 1 ? [LAST_GATE] : []),
        ],
    })),
};
