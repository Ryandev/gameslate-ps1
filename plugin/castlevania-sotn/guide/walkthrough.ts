import type { Condition, Walkthrough, WalkthroughStep } from '@gameslate/sdk';
import { fightNamedWhen, findBossPinId } from '../bosses.js';
import { placeReachedWhen, SECOND_CASTLE_OPEN } from '../story.js';
import {
    CENTER_OPEN,
    has,
    heldOrDone,
    MET_LIBRARIAN,
    SECOND_CENTER_OPEN,
    TA,
    timeAttack,
} from './conditions.js';

/*
 * The story in chapters, both castles. Our own words, cut from the git-ignored
 * private/sotn/master.md and checked with `gameslate-plugin overlap`. Written for a player who
 * knows the genre: where to go and what opens it, no hand-holding. A step ticks from the game's
 * own record (a relic or ring held, a time-attack clear, a castle flag); a step with no record
 * has no `done` and reads not tracked. A step's place reveals it (pack.ts `withStepReveals`), so a
 * boss is named only once its zone is; a chapter of the second castle waits for it to open, and a step there
 * to be next or done.
 * The first castle's optional finds are a chapter of their own after the rings, so the next-step
 * card never sends the player to one before the story needs it.
 */

interface StepSpec {
    id: string;
    title: string;
    text: string;
    locationId: string;
    done?: Condition;
    needs?: string[];
    pinId?: string;
    /** when it is named, where that isn't its place reached (pack.ts `withStepReveals`) */
    revealWhen?: Condition | undefined;
}

const step = (s: StepSpec): WalkthroughStep => ({ ...s });
/** a relic picked up from its orb: done once held, its pin on its zone's map */
const relic = (id: string, locationId: string, title: string, text: string, needs?: string[]): WalkthroughStep =>
    step({ id: id.replace(/^relic_/, 'get_'), title, text, locationId, done: has(id), pinId: `pin_${id}`, ...(needs ? { needs } : {}) });
/** the pin of the fight an event records, where it is one (SOTN-94) */
const fightPin = (ta: number): Pick<StepSpec, 'pinId'> => {
    const pinId = findBossPinId(ta);
    return pinId === undefined ? {} : { pinId };
};
/** a relic of Vlad, dropped by its zone's guardian: done once picked up, which the clock room counts */
const vlad = (part: string, guardian: number, locationId: string, title: string, text: string): WalkthroughStep =>
    step({ id: `${part}_of_vlad`, title, text, locationId, done: has(`relic_${part}_of_vlad`), ...fightPin(guardian) });
/**
 * The last step of a chapter taken in any order: done once every step above it is, so the chapter
 * stays open (and the next-step card on it) until the last of them, whichever that is.
 */
function closing(id: string, title: string, text: string, locationId: string, before: readonly WalkthroughStep[]): WalkthroughStep {
    const all = before.flatMap(st => (st.done ? [st.done] : []));
    return step({ id, title, text, locationId, done: { all } });
}
const withClosing = (
    steps: WalkthroughStep[],
    id: string,
    title: string,
    text: string,
    locationId: string,
): WalkthroughStep[] => [...steps, closing(id, title, text, locationId, steps)];
const boss = (id: string, ta: number, locationId: string, title: string, text: string, needs?: string[]): WalkthroughStep =>
    step({ id, title, text, locationId, done: timeAttack(ta), ...fightPin(ta), ...(needs ? { needs } : {}) });
/** the same step with the save room its text sends the player to first as its pin, by the disc's room number */
const savingAt = (zoneId: string, room: number, s: WalkthroughStep): WalkthroughStep => ({ ...s, pinId: `save_${zoneId}_r${room}` });

export const walkthrough: Walkthrough = {
    chapters: [
        {
            id: 'prologue',
            title: 'Prologue',
            locationId: 'prologue-bloodlines',
            steps: [boss('prologue_dracula', TA.dracula, 'prologue-bloodlines', 'Win the prologue as Richter', 'You start at the foot of the last staircase. Climb it, go left through the dining hall and into the throne room. How you finish the fight (hearts kept or spent, rescued or not) decides Alucard’s starting stats and an item or two; you can’t lose it.')],
        },
        {
            id: 'entrance_and_laboratory',
            title: 'Castle Entrance and Alchemy Laboratory',
            locationId: 'castle-entrance',
            steps: [
                { ...boss('meet_death', TA.meetDeath, 'castle-entrance', 'Let Death take your gear', 'Go right from the gate all the way through the dark hall. In the tall flooded room, jump the broken stair and cut a way through the boulder, then keep right until Death stops you. He takes your equipment and scatters it across the castle; carry on without it.'), pinId: 'npc_death-entrance' },
                relic('relic_cube_of_zoe', 'castle-entrance', 'Cube of Zoe', 'Right of where Death stood, climb the tall stair and cross the bridge to the left, jumping its gap. You come out at the foot of a great hall. Climb its left side past the save room; the Cube is on the top floor.'),
                boss('slogra_gaibon', TA.slograGaibon, 'alchemy-laboratory', 'Slogra and Gaibon', 'The great hall has two red doors up top; take the left one. Work up and left through the laboratory to the tall shaft near its left edge, which has a save room on its left. Climb to the top: the opening on the right is the arena, and it seals behind you.'),
            ],
        },
        {
            id: 'gallery_and_outer_wall',
            title: 'Marble Gallery and Outer Wall',
            locationId: 'marble-gallery',
            steps: [
                { ...boss('first_maria', TA.firstMaria, 'marble-gallery', 'Meet Maria in the Clock Room', 'Leave the arena at the bottom right, climb the next shaft and go out at its top right. A long corridor and one more tall room lead to the gallery. At its first fork there’s a save room just off to the right. Go up from the fork and right along the hallway of clocks. She is in the big Clock Room at its end.'), pinId: 'npc_maria-clock-room' },
                boss('doppleganger10', TA.doppleganger10, 'outer-wall', 'The Doppleganger in the Outer Wall', 'Go right from the Clock Room, up the stairs and along the upper hall. Where the stairs split take the lower right way, down the long corridor to a red door. In the Outer Wall go up, then left past two blue Axe Knights to the writer’s room. Save through its lower left doorway; the boss is through the upper right.'),
                /* its lever's pin, not the relic's: the lever is the part that's hard to find */
                { ...relic('relic_soul_of_wolf', 'outer-wall', 'Soul of Wolf', 'Go right from the arena and climb the tower. The relic is behind the elevator’s top door, which is shut: keep climbing past it, then past a red door too, to the big machine in the tower’s top left corner. Strike its lever three times, until a message says the elevator runs. Go back down and stand at the door until it opens.'), pinId: 'switch_outer-wall-lever' },
            ],
        },
        {
            id: 'long_library',
            title: 'Long Library',
            locationId: 'long-library',
            steps: [
                step({ id: 'meet_librarian', title: 'Meet the Master Librarian', text: 'Ride the elevator down one stop; the library’s red door is a little lower, on the left. Go left, up the short stair, then right until the hall ends, and climb. Now head left, past the turning that goes up, down the long stair and on across two rooms to his desk.', locationId: 'long-library', pinId: 'npc_librarian', done: MET_LIBRARIAN }),
                step({
                    id: 'buy_jewel_of_open',
                    title: 'Buy the Jewel of Open',
                    text: 'He sells it for 500 gold. If you’re short, sell him a gem. It opens every blue door from now on.',
                    locationId: 'long-library',
                    pinId: 'npc_librarian',
                    done: has('relic_jewel_of_open'),
                }),
            ],
        },
        {
            id: 'chapel_and_keep',
            title: 'Royal Chapel and Castle Keep',
            locationId: 'royal-chapel',
            steps: [
                step({
                    id: 'maria_in_laboratory',
                    title: 'Through the laboratory’s blue door',
                    text: 'Back in the Outer Wall, climb to the red door just above the elevator’s top door: its Warp Room takes you to the Castle Entrance’s great hall. Return to the laboratory’s tall shaft by the first boss, climb it and drop down its left side. In the corridor above the save room, the blue door now opens. Maria is past it.',
                    locationId: 'alchemy-laboratory',
                    pinId: 'npc_maria-laboratory',
                    done: { flag: 'metMariaInNz0' },
                    needs: ['relic_jewel_of_open'],
                }),
                boss('hippogryph', TA.hippogryph, 'royal-chapel', 'Hippogryph', 'Past Maria, save on the left and climb the long stair. Leave the main hall at its upper right and climb the first bell tower, passing the spiked corridor on its left for now. Take the right exit near the top, cross to a second tower and leave that on the right too. The arena is past the next hall.'),
                relic('relic_leap_stone', 'castle-keep', 'Leap Stone', 'Go on right to the last bell tower; there’s a save room at its foot. Climb to the red door at its upper right, into the Keep. Run right along the corridor to the two lifts, ride up and leave by the left. The stone is across the courtyard, as far left as you can go. You can now jump twice.'),
            ],
        },
        {
            id: 'colosseum',
            title: 'Colosseum',
            locationId: 'colosseum',
            steps: [
                boss('minotaur_werewolf', TA.minotaurWerewolf, 'colosseum', 'Minotaur and Werewolf', 'Use the Warp Room at the foot of the lifts to reach the Outer Wall, then walk back to the Clock Room. When the left statue slides aside, double jump through. Climb to the sword room; its red door is at the lower left. In the Colosseum go left, climb, cross the hall above and drop at its far end. The arena is the dark way right; save first, further left and one floor down.', ['relic_leap_stone']),
                relic('relic_form_of_mist', 'colosseum', 'Form of Mist', 'Go right from the arena. At the edge a switch in the floor opens a lift shaft: double jump across it to the relic. As Mist you can now pass the grate beside it, back to the way you came in.', ['relic_leap_stone']),
            ],
        },
        {
            id: 'taking_flight',
            title: 'Long Library and Marble Gallery again',
            locationId: 'long-library',
            steps: [
                boss('lesser_demon', TA.lesserDemon, 'long-library', 'Lesser Demon', 'From the sword room go upper right, past Hammer and Blade, to a Warp Room, which reaches the Outer Wall. Go back into the library, climb to where the long stair starts and jump to the lower of the two openings on its left: a save room is behind it. Keep left into the big room and take the shaft on its right to the bottom. The arena is on the left. Books shut both its ends until he falls, and the Soul of Bat is past him.', ['relic_leap_stone']),
                relic('relic_soul_of_bat', 'long-library', 'Soul of Bat', 'Go out on the arena’s left side and follow the drop round, down and to the right, into a storeroom. High on its right is a grate: hop up, turn to Mist and drift through. You can now fly.', ['relic_form_of_mist']),
                relic('relic_gravity_boots', 'marble-gallery', 'Gravity Boots', 'Warp to the Outer Wall if you left it, and go back to the Clock Room. Fly straight up from its centre, through the gap in the ceiling. In the wide room above, the Boots are at the far right end.', ['relic_soul_of_bat']),
            ],
        },
        {
            id: 'olroxs_quarters',
            title: 'Olrox’s Quarters',
            locationId: 'olroxs-quarters',
            steps: [
                boss('olrox', TA.olrox, 'olroxs-quarters', 'Olrox’s arena', 'Drop back to the Clock Room, wait for the left statue and climb to the sword room. Go upper right past Hammer and Blade and fly up the shaft in the last room’s ceiling. Go left through the prison, drop into the open ruins and cross their top level to the left. A low gap there needs Mist, Wolf or Bat; the yellow door beyond is the arena.', ['relic_soul_of_bat', 'relic_jewel_of_open']),
                relic('relic_echo_of_bat', 'olroxs-quarters', 'Echo of Bat', 'The way on is high up on the left of Olrox’s arena: fly to it. The relic is in the last room to the left.'),
            ],
        },
        {
            id: 'caverns',
            title: 'Underground Caverns',
            locationId: 'underground-caverns',
            steps: [
                boss('scylla', TA.scylla, 'underground-caverns', 'Scylla', 'In the gallery go right from the Clock Room and along the upper hall. Where the stairs split go upper right to a blue door and stand on the switch behind it. Go back left: the floor under the bowing statue has opened. Drop in and follow the Caverns’ shaft to the bottom. Save on the right, then take the lower right exit: beat the serpent, climb ahead of the rising water, go up at the end, then left.', ['relic_jewel_of_open']),
                /* at the coffin room, the last place he can see: the fight's own place would tell the dream and whom he meets (SOTN-64) */
                savingAt('underground-caverns', 37, step({
                    id: 'gold_ring',
                    /* SOTN-03: she is named once her scene has shown her */
                    title: 'Gold Ring from the coffin room',
                    text: 'Go back up the Caverns’ main shaft. Below the save room near its top, a corridor opens on the right over the long drop: fly to it. Follow it right and down through the rooms of urns. Down there, the door on the right seems to be another save room, but a coffin waits inside: lie in it to start the fight. The ring is on the floor there afterwards.',
                    locationId: 'underground-caverns',
                    needs: ['relic_jewel_of_open', 'relic_soul_of_bat'],
                    done: heldOrDone('gear_gold_ring', timeAttack(TA.succubus)),
                    revealWhen: fightNamedWhen(TA.succubus),
                })),
            ],
        },
        {
            id: 'mine_and_catacombs',
            title: 'Abandoned Mine and Catacombs',
            locationId: 'catacombs',
            steps: [
                step({
                    id: 'break_the_bridge',
                    title: 'Break the bridge to the Abandoned Mine',
                    text: 'From the foot of the Caverns’ main shaft go left, past a wooden bridge with two Max-Ups under it, to the waterfall. Fly over it and press the switch on the wall of the room beyond. Go back to the bridge: a Skeleton Ape now waits left of it. Kill it, leave on the right and come back, then draw it close and let its burning barrel smash the bridge.',
                    locationId: 'underground-caverns',
                    pinId: 'switch_caverns-wall-switch',
                    done: placeReachedWhen('abandoned-mine'),
                    needs: ['relic_soul_of_bat'],
                }),
                boss('cerberus', TA.cerberus, 'abandoned-mine', 'Cerberus', 'Drop where the bridge was; the mine’s red door is on the left. Climb down the well; there’s a save room at its foot, on the right. Enter the stone wolf’s jaws just above that and follow the tunnel right to the arena.'),
                boss('granfaloon', TA.granfaloon, 'catacombs', 'Granfaloon', 'Leave Cerberus’s arena on the right and climb down to the crossroads (a Warp Room is on its right), then down again and out at the bottom right. Drop down that small room to the red door on its left. In the Catacombs go right to the Gremlins’ room and leave at its lower left. Go left past the coffins and over the lava to a room with four ways out. Save through the upper right one; the upper left leads to the arena.'),
                step({
                    id: 'spike_breaker',
                    title: 'Spike Breaker past the dark spikes',
                    text: 'Go back to the Gremlins’ room and leave at its lower right. Cross the slime room to its upper right exit. Beyond is a pitch-black maze of deadly spikes: fly it as the Bat, using Echo of Bat to see. Stand on the glowing block at its end to light the room. Go on right, drop to the floor below and follow it left to the end.',
                    locationId: 'catacombs',
                    pinId: 'pickup_90',
                    done: has('gear_spike_breaker'),
                    needs: ['relic_echo_of_bat'],
                }),
            ],
        },
        {
            id: 'rings_and_glasses',
            title: 'Royal Chapel, Marble Gallery and Castle Keep',
            locationId: 'marble-gallery',
            steps: [
                step({
                    id: 'claim_silver_ring',
                    title: 'Silver Ring in the Royal Chapel',
                    text: 'Warp to the Castle Entrance and go through the laboratory to the Royal Chapel. High in the first bell tower, a Hunting Girl guards an opening on the left. Put the Spike Breaker on: a few spikes come first, then a grate to pass as Mist, then the long run of spikes. The ring lies past the blue door at the end.',
                    locationId: 'royal-chapel',
                    pinId: 'pickup_9a',
                    done: has('gear_silver_ring'),
                    needs: ['gear_spike_breaker', 'relic_form_of_mist'],
                }),
                step({
                    id: 'clock_room_floor',
                    title: 'Open the Clock Room’s floor',
                    text: 'Put on both rings and stand at the centre of the gallery’s Clock Room. The statues shut, the bell tolls thirteen times and the floor opens.',
                    locationId: 'marble-gallery',
                    pinId: 'switch_marble-clock-lift',
                    done: CENTER_OPEN,
                    needs: ['gear_gold_ring', 'gear_silver_ring'],
                }),
                step({
                    id: 'holy_glasses',
                    title: 'Holy Glasses from Maria',
                    text: 'Drop through the open floor; you can save just to the left. Ride the lift down, drop onto the great structure and go round either side of it to the bottom centre, where a lift takes you up inside. Maria gives you the glasses.',
                    locationId: 'center-cube',
                    pinId: 'npc_maria-center',
                    done: heldOrDone('gear_holy_glasses', timeAttack(TA.holyGlasses)),
                }),
                step({
                    id: 'throne_room',
                    /* SOTN-05: the room, never the fight in it */
                    title: 'The Keep’s throne room',
                    text: 'Warp to the Keep, ride its lifts and fly up the gap in the ceiling to a hall of lion lamps, with a save room on the right. Go left and fly up the broken stairs. Wear the Holy Glasses in the fight.',
                    locationId: 'castle-keep',
                    done: timeAttack(TA.saveRichter),
                    ...fightPin(TA.saveRichter),
                    needs: ['gear_holy_glasses', 'relic_soul_of_bat'],
                }),
            ],
        },
        {
            id: 'second_castle_relics',
            title: 'Five guardians, five relics',
            revealWhen: SECOND_CASTLE_OPEN,
            locationId: 'black-marble-gallery',
            steps: withClosing(
                [
                    vlad('ring', TA.darkwingBat, 'reverse-clock-tower', 'Ring of Vlad from Darkwing Bat', 'Everything is upside down here, so fly to get about. From where you arrive, go left through the throne room, off its ledge, and into the opening in the left wall under the broken stair. On the shaft’s left side the lower door leads to a save room; take the red door above it, straight into the arena.'),
                    vlad('heart', TA.medusa, 'anti-chapel', 'Heart of Vlad from Medusa', 'Go back into the Reverse Keep and up to the room with two lifts; the red door at its top left is a Warp Room. Leave right, follow the long hall to its end and through the red door. Climb the tower: left at its top to save, right along the corridor to Medusa.'),
                    vlad('rib', TA.akmodanII, 'death-wings-lair', 'Rib of Vlad from Akmodan II', 'Go on right from Medusa, through a second tower, to a very tall one. Fly up it and out by the red door on its left. Follow the hall left to the open ruins and drop: a door low in the left wall is a save room. The hall at the bottom right, too low in one spot except for the bat, wolf or Mist, ends at Akmodan’s yellow door.'),
                    vlad('tooth', TA.theCreature, 'reverse-outer-wall', 'Tooth of Vlad from the Creature', 'From the ruins’ floor, squeeze down the hole at its left end, go left over the spikes and fly up the shaft. Go right, then up to the top and out by the red door: the clock room is just above. Leave it by the left and keep left to the gallery’s far end. Through the red door, drop one floor and go right until the way splits: right to save, lower left to the arena.'),
                    vlad('eye', TA.death, 'cave', 'Eye of Vlad from Death', 'Go back along the gallery’s long hall and down to the lower floor. Keep right until its ceiling opens, fly up, then go left and up to the red door on the right. Climb the shaft to the top, go right through the flooded cave, and take the gap in the ceiling just past it to another red door. Climb to the wolf’s maw on the left: the door above it is a save room, the maw leads past the Slogras to Death.'),
                ],
                'all_five_relics',
                'All five relics held',
                'Ticks once all five are held, whichever guardian fell last.',
                'black-marble-gallery',
            ),
        },
        {
            id: 'last_chamber',
            title: 'Reverse Castle Center',
            revealWhen: SECOND_CASTLE_OPEN,
            locationId: 'reverse-center',
            steps: [
                step({
                    id: 'second_clock_room',
                    title: 'Open the second Clock Room',
                    text: 'With all five Relics of Vlad held, go to the clock room in Black Marble Gallery and stand in the middle. The bell tolls thirteen times and the ceiling opens. Fly up, save in the side room to the right, then board the lift.',
                    locationId: 'black-marble-gallery',
                    done: SECOND_CENTER_OPEN,
                    needs: [
                        'relic_heart_of_vlad',
                        'relic_tooth_of_vlad',
                        'relic_rib_of_vlad',
                        'relic_ring_of_vlad',
                        'relic_eye_of_vlad',
                    ],
                    /* the room's middle, where the text sends him first; the save room is after */
                    pinId: 'switch_black-marble-clock-statues',
                }),
                boss('final_battle', TA.finalBoss, 'reverse-center', 'The final battle', 'Ride the lift up from above the clock room. Fly round the outside of the great stone block to the top, and drop in through the opening there. The two fights come back to back, with no chance to save between them.'),
            ],
        },
        /*
         * The optional chapters come after the story, not where a player might fit them in: the app takes every
         * step listed before Next for reached, and names it, so a skipped chapter would tell all its finds.
         */
        {
            id: 'first_castle_finds',
            optional: true,
            title: 'The castle’s optional relics',
            locationId: 'castle-entrance',
            steps: withClosing(
                [
                    relic('relic_power_of_wolf', 'castle-entrance', 'Power of Wolf', 'Go to the Castle Entrance’s left edge, by the gate where you came in. Fly straight up: the relic is in a small turret above the drawbridge.', ['relic_soul_of_bat']),
                    relic('relic_skill_of_wolf', 'alchemy-laboratory', 'Skill of Wolf', 'From the laboratory’s lower save room go left into the hall and fly up through the opening at its top left. Go right to the end and break the lit globe on the workbench.', ['relic_soul_of_bat']),
                    relic('relic_bat_card', 'alchemy-laboratory', 'Bat Card', 'In Slogra and Gaibon’s old arena, fly up to the small side room off its right wall. Smash the orb on its table.', ['relic_soul_of_bat']),
                    relic('relic_spirit_orb', 'marble-gallery', 'Spirit Orb', 'Enter Marble Gallery from the laboratory and go down at its first fork, not right or up, to the bottom floor. Its right-hand exit is for later; the Orb is on the left, guarded by Marionettes. It shows how much each hit takes.'),
                    relic('relic_faerie_scroll', 'long-library', 'Faerie Scroll', 'From the library’s entrance go left, up the short stair, right along the hall and up. On the next floor the way splits: take the upper path, which doubles back right to a dead end with the relic.'),
                    relic('relic_faerie_card', 'long-library', 'Faerie Card', 'From the library’s save room go right to the long stair, and fly up to the opening at the top left.', ['relic_soul_of_bat']),
                    relic('relic_fire_of_bat', 'clock-tower', 'Fire of Bat', 'The Clock Tower’s red door is high in the Outer Wall, above the machine with the lever. Go left into the open-air hall and fly up its right-hand wall to a hidden room at the top right.', ['relic_soul_of_bat']),
                    boss('karasuman', TA.karasuman, 'clock-tower', 'Karasuman', 'Cross the broken bridge to the left, into the tower. Climb the first gear room, go down the second, then up the third and out at its top left. In the maze beyond, make for the top left and jump across the two swinging pendulums. The arena is right behind them.', ['relic_leap_stone']),
                    relic('relic_power_of_mist', 'castle-keep', 'Power of Mist', 'Go left from Karasuman’s arena into the hall of lion lamps, ride its lift up and leave by the left. Fly left under the broken stairs, close beneath the rock; the relic is where the ledge ends.', ['relic_soul_of_bat']),
                    relic('relic_ghost_card', 'castle-keep', 'Ghost Card', 'From the same broken stairs, fly up to the top right and into the tower room. The card is in its lower right corner.', ['relic_soul_of_bat']),
                    relic('relic_sword_card', 'olroxs-quarters', 'Sword Card', 'In the open ruins of Olrox’s Quarters, drop to the floor and leave at the bottom left, breaking the small statue there. Follow the hallway almost to its left end and strike the ceiling in the part with the tall columns until it breaks. Fly up into the room above.', ['relic_soul_of_bat']),
                    relic('relic_merman_statue', 'underground-caverns', 'Merman Statue', 'In the Caverns, go left from the foot of the main shaft to the waterfall and drop all the way down it. Go left at the bottom to the boatman and ride across. The statue is at the far left end.'),
                    relic('relic_holy_symbol', 'underground-caverns', 'Holy Symbol', 'At the foot of the Caverns’ main shaft, by the lower right exit, break the ice in the floor and drop down. With the statue held, the boatman there takes you right. The relic is in the last cave on the right.', ['relic_merman_statue']),
                    relic('relic_demon_card', 'abandoned-mine', 'Demon Card', 'Go down from Cerberus’s arena to the crossroads and take the tunnel on the left. The card is at its far end.'),
                ],
                'every_first_castle_find',
                'Every optional find',
                'Ticks once every relic and boss above is done, in whatever order you took them.',
                'castle-entrance',
            ),
        },
        {
            id: 'second_castle_finds',
            optional: true,
            title: 'Reverse Castle: the other finds',
            revealWhen: SECOND_CASTLE_OPEN,
            locationId: 'floating-catacombs',
            steps: withClosing(
                [
                    boss('beelzebub', TA.beelzebub, 'necromancy-laboratory', 'The Necromancy Laboratory’s arena', 'From the clock room in Black Marble Gallery go right to the end and through the red door. Cross over to the right half of the first room and leave halfway down its right side. In the shaft beyond, the middle door on the left is for saving, and the one at the top right opens on the arena. Afterwards leave by its lower left and smash the globe for the Ring of Arcana.'),
                    boss('trevor_grant_sypha', TA.trevorGrantSypha, 'reverse-colosseum', 'The Reverse Colosseum’s arena', 'Go to the Necromancy Laboratory and take its far right red door, to the Anti-Chapel. There, fly up the tallest tower and go right at its top, into the hall with the floating sword. Its top left door leads to the Reverse Colosseum. To save, go up the first shaft and right. The arena is straight left along the hall you came in by.'),
                    boss('doppleganger40', TA.doppleganger40, 'reverse-caverns', 'The Reverse Caverns’ arena', 'Climb the long shaft of the Reverse Caverns to the rocky cave at its top. Two doors on the left, one over the other: the lower is a save room, the upper the arena.'),
                    relic('relic_force_of_echo', 'reverse-caverns', 'Force of Echo', 'Back in the cave outside that arena, strike the blue crystal in the ceiling on the right until it breaks. Fly up through it, then left, all the way through the long cave to a small one at the end.'),
                    boss('galamoth', TA.galamoth, 'floating-catacombs', 'The Floating Catacombs’ arena', 'From Death’s arena go left and climb the shaft to the red door at the top. In the Floating Catacombs go left, up through the big cave, then right along the upper level, past the ice, to a tall room. Drop in it: the door on its left is a save room. The arena is on the right, one small room further.'),
                    relic('relic_gas_cloud', 'floating-catacombs', 'Gas Cloud', 'Leave the Floating Catacombs’ arena by the door at its upper right. Cross one room, drop down in the next and go left: the relic is right under the room you crossed.'),
                ],
                'every_second_castle_find',
                'Every Reverse Castle find',
                'Ticks once every boss and relic above is done, in whatever order you took them.',
                'floating-catacombs',
            ),
        },
    ],
};
