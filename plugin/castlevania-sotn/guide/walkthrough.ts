import type { Condition, Walkthrough, WalkthroughStep } from '@gameslate/sdk';
import { SECOND_CASTLE_OPEN } from '../story.js';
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
 * boss is named only once its zone is; a chapter of the second castle waits for it to open.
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
}

const step = (s: StepSpec): WalkthroughStep => ({ ...s });
/** a relic picked up from its orb: done once held, its pin on its zone's map */
const relic = (id: string, locationId: string, title: string, text: string, needs?: string[]): WalkthroughStep =>
    step({ id: id.replace(/^relic_/, 'get_'), title, text, locationId, done: has(id), pinId: `pin_${id}`, ...(needs ? { needs } : {}) });
/** a relic of Vlad, dropped by its zone's guardian: done once picked up, which the clock room counts */
const vlad = (part: string, locationId: string, title: string, text: string): WalkthroughStep =>
    step({ id: `${part}_of_vlad`, title, text, locationId, done: has(`relic_${part}_of_vlad`) });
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
    step({ id, title, text, locationId, done: timeAttack(ta), ...(needs ? { needs } : {}) });

export const walkthrough: Walkthrough = {
    chapters: [
        {
            id: 'prologue',
            title: 'Prologue',
            locationId: 'prologue-bloodlines',
            steps: [boss('prologue_dracula', TA.dracula, 'prologue-bloodlines', 'Win the prologue as Richter', 'Climb the stairs to the throne room and win. How you finish it (hearts kept or spent, saved by Maria or not) decides Alucard’s starting stats and an item or two.')],
        },
        {
            id: 'entrance_and_laboratory',
            title: 'Castle Entrance and Alchemy Laboratory',
            locationId: 'castle-entrance',
            steps: [
                boss('meet_death', TA.meetDeath, 'castle-entrance', 'Let Death take your gear', 'Run the dark halls right past the Merman pool until Death strips Alucard. He scatters your equipment across the castle.'),
                relic('relic_cube_of_zoe', 'castle-entrance', 'Cube of Zoe', 'Climb the ledges of the great hall past its save room to the very top.'),
                boss('slogra_gaibon', TA.slograGaibon, 'alchemy-laboratory', 'Slogra and Gaibon', 'Take the great hall’s red door, climb the lab to the tall room with the Axe torch and exit right. The arena seals behind you.'),
            ],
        },
        {
            id: 'gallery_and_outer_wall',
            title: 'Marble Gallery and Outer Wall',
            locationId: 'marble-gallery',
            steps: [
                relic('relic_spirit_orb', 'marble-gallery', 'Spirit Orb', 'Take the lower route at the first fork. Before the exit on the right, go left to the corner the Marionettes guard.'),
                boss('first_maria', TA.firstMaria, 'marble-gallery', 'Meet Maria in the Clock Room', 'From the save room go up the left ledge then the right, and follow the hallway of clocks to the Clock Room.'),
                boss('doppleganger10', TA.doppleganger10, 'outer-wall', 'The Doppleganger in the Outer Wall', 'Red door off the gallery’s long corridor, then up and left through the Axe Armors to the writer’s room. Save in its lower-left doorway; the boss door is at the upper right.'),
                relic('relic_soul_of_wolf', 'outer-wall', 'Soul of Wolf', 'Go right from the Doppleganger’s arena and climb the tower. The relic is behind the elevator’s top door, which is shut: keep climbing past it, and past the red door on the left, to the big machine in the tower’s top left corner. Strike its lever three times until a message says the elevator runs, then go back down to the door and wait for it to open.'),
            ],
        },
        {
            id: 'long_library',
            title: 'Long Library',
            locationId: 'long-library',
            steps: [
                step({ id: 'meet_librarian', title: 'Meet the Master Librarian', text: 'Enter by the Outer Wall’s first red door below the elevator. Head left, up a stair, left again, then down the long stair to his room.', locationId: 'long-library', done: MET_LIBRARIAN }),
                step({
                    id: 'buy_jewel_of_open',
                    title: 'Buy the Jewel of Open',
                    text: 'He sells it for 500 gold; sell a gem if you are short.',
                    locationId: 'long-library',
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
                    text: 'In the tall room before the boss, drop left off the Axe torch’s ledge. The sealed door down that corridor opens with the Jewel and Maria is beyond.',
                    locationId: 'alchemy-laboratory',
                    done: { flag: 'metMariaInNz0' },
                    needs: ['relic_jewel_of_open'],
                }),
                boss('hippogryph', TA.hippogryph, 'royal-chapel', 'Hippogryph', 'Climb the bell towers, ignoring the spike corridor under the first one for now, and cross the bat corridor. The boss is where the floor and ceiling look worn.'),
                relic('relic_leap_stone', 'castle-keep', 'Leap Stone', 'The last bell tower’s red door leads to the Keep. Take the elevators up and go left through the Flea Rider courtyard to its far end.'),
            ],
        },
        {
            id: 'colosseum',
            title: 'Colosseum',
            locationId: 'colosseum',
            steps: [
                boss('minotaur_werewolf', TA.minotaurWerewolf, 'colosseum', 'Minotaur and Werewolf', 'In the gallery’s Clock Room, double jump through when the left statue slides away. Olrox’s sword room has a red door at the lower left. In the Colosseum save before the dark corridor at the bottom.'),
                relic('relic_form_of_mist', 'colosseum', 'Form of Mist', 'Walk right to the precipice; its edge switch opens the floor onto an elevator. Ride it up and cross to the ledge.'),
            ],
        },
        {
            id: 'taking_flight',
            title: 'Long Library and Marble Gallery again',
            locationId: 'long-library',
            steps: [
                boss('lesser_demon', TA.lesserDemon, 'long-library', 'Lesser Demon', 'Left of the library’s save room, drop through the Flea Armors to the big room’s bottom left. Soul of Bat lies beyond it.'),
                relic('relic_soul_of_bat', 'long-library', 'Soul of Bat', 'Beyond the Lesser Demon, head down and right: a grate only Mist passes guards the relic.', ['relic_form_of_mist']),
                relic('relic_gravity_boots', 'marble-gallery', 'Gravity Boots', 'Fly up from the centre of the Clock Room. In the wide room above, they are on the right.', ['relic_soul_of_bat']),
            ],
        },
        {
            id: 'olroxs_quarters',
            title: 'Olrox’s Quarters',
            locationId: 'olroxs-quarters',
            steps: [
                boss('olrox', TA.olrox, 'olroxs-quarters', 'Olrox’s arena', 'Past Hammer and Blade’s hall, fly up the ceiling gap by the warp room. Cross the prison and the open ruins, then take the passage left of the bridge to the yellow door.'),
                relic('relic_echo_of_bat', 'olroxs-quarters', 'Echo of Bat', 'Leave Olrox’s arena by the upper left. It waits in the last room on that side.'),
            ],
        },
        {
            id: 'caverns',
            title: 'Underground Caverns',
            locationId: 'underground-caverns',
            steps: [
                boss('scylla', TA.scylla, 'underground-caverns', 'Scylla', 'The gallery’s blue-door switch opens the floor into the Caverns. From the shaft’s bottom take the lower-right exit: the Wyrm, a rising-water room, then Scylla.'),
                step({
                    id: 'gold_ring',
                    title: 'Gold Ring from the Succubus',
                    text: 'Drop down the main shaft with Bat or Gravity Boots and go right through the urn rooms to the dead end. The right-hand room that looks like a save room is a coffin: sleep to start the fight. The ring lies on the floor afterwards.',
                    locationId: 'nightmare',
                    needs: ['relic_jewel_of_open'],
                    done: heldOrDone('gear_gold_ring', timeAttack(TA.succubus)),
                }),
            ],
        },
        {
            id: 'mine_and_catacombs',
            title: 'Abandoned Mine and Catacombs',
            locationId: 'catacombs',
            steps: [
                boss('cerberus', TA.cerberus, 'abandoned-mine', 'Cerberus', 'Through the wolf-head entrance the dark tunnels end at its arena. Grab the Life Max Up, then leave right.'),
                boss('granfaloon', TA.granfaloon, 'catacombs', 'Granfaloon', 'From the Gremlin room take the left exit through the coffins and the lava corridor to a four-exit room. Its upper-left exit is the arena.'),
                step({
                    id: 'spike_breaker',
                    title: 'Spike Breaker past the dark spikes',
                    text: 'Take the Gremlin room’s lower-right exit, cross the slime room and leave by its upper right into the pitch-black spike room. Echo of Bat lights the way; a glowing platform at the end lights the whole room. Past it, drop below the urn ledges and go left to a small room.',
                    locationId: 'catacombs',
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
                    text: 'In the first bell tower, enter the room under the rafters where the Hunting Girl stands. Walk the spike corridor in the Spike Breaker, passing the mid-corridor grate as Mist. The ring is in the room beyond.',
                    locationId: 'royal-chapel',
                    done: has('gear_silver_ring'),
                    needs: ['gear_spike_breaker', 'relic_form_of_mist'],
                }),
                step({
                    id: 'clock_room_floor',
                    title: 'Open the Clock Room’s floor',
                    text: 'With both rings on, stand at the centre of the gallery’s Clock Room. The statues close, the bell tolls thirteen times and the floor opens.',
                    locationId: 'marble-gallery',
                    done: CENTER_OPEN,
                    needs: ['gear_gold_ring', 'gear_silver_ring'],
                }),
                step({
                    id: 'holy_glasses',
                    title: 'Holy Glasses from Maria',
                    text: 'Ride the elevator down, drop onto the great structure and take the lift at its bottom centre. Maria hands them over.',
                    locationId: 'center-cube',
                    done: heldOrDone('gear_holy_glasses', timeAttack(TA.holyGlasses)),
                }),
                step({
                    id: 'throne_room',
                    /* SOTN-05: the room, never the fight in it */
                    title: 'The Keep’s throne room',
                    text: 'Wear the Holy Glasses in the fight and strike what they show instead of the man you face.',
                    locationId: 'castle-keep',
                    done: timeAttack(TA.saveRichter),
                    needs: ['gear_holy_glasses'],
                }),
            ],
        },
        {
            id: 'first_castle_finds',
            title: 'The castle’s optional relics',
            locationId: 'castle-entrance',
            steps: withClosing(
                [
                    relic('relic_power_of_wolf', 'castle-entrance', 'Power of Wolf', 'Above the drawbridge, a small turret holds it. Fly up, or use a Gravity Boots jump.', ['relic_soul_of_bat']),
                    relic('relic_skill_of_wolf', 'alchemy-laboratory', 'Skill of Wolf', 'In the hall by the lower save room, fly up through the opening at the top left. Smash the glowing orb on the apparatus.', ['relic_soul_of_bat']),
                    relic('relic_bat_card', 'alchemy-laboratory', 'Bat Card', 'In Slogra and Gaibon’s arena fly to the top right and enter the side room. Smash the orb on its table.', ['relic_soul_of_bat']),
                    relic('relic_faerie_scroll', 'long-library', 'Faerie Scroll', 'At the first fork past the entrance, take the upward branch to its dead end.'),
                    relic('relic_faerie_card', 'long-library', 'Faerie Card', 'Go right from the save room, then fly to the platform at the top left and enter its room.', ['relic_soul_of_bat']),
                    relic('relic_fire_of_bat', 'clock-tower', 'Fire of Bat', 'In the open-air hall before the tower, fly up at the top right into a hidden room.', ['relic_soul_of_bat']),
                    boss('karasuman', TA.karasuman, 'clock-tower', 'Karasuman', 'Cross the broken bridge and climb the gear rooms. At the top, cross the two ram pendulums to the arena.'),
                    relic('relic_power_of_mist', 'castle-keep', 'Power of Mist', 'In the ruined stair hall below the throne room, fly left beneath the broken stairs to the far end of the ledge.', ['relic_soul_of_bat']),
                    relic('relic_ghost_card', 'castle-keep', 'Ghost Card', 'In the same hall fly up at the top right and enter the room. It sits in the lower-right corner.', ['relic_soul_of_bat']),
                    relic('relic_sword_card', 'olroxs-quarters', 'Sword Card', 'Break the unmarked ceiling stretch in the zombie hallway left of the save room, and fly up to the room above.'),
                    relic('relic_merman_statue', 'underground-caverns', 'Merman Statue', 'Take the western ferry, which needs nothing, all the way across.'),
                    relic('relic_holy_symbol', 'underground-caverns', 'Holy Symbol', 'With the statue held, the boatman at the eastern dock takes you to the far-right cavern.', ['relic_merman_statue']),
                    relic('relic_demon_card', 'abandoned-mine', 'Demon Card', 'Below Cerberus, in the deepest tunnel, at its far left.'),
                ],
                'every_first_castle_find',
                'Every first-castle find',
                'Ticks once every relic and boss above is done, in whatever order you took them.',
                'castle-entrance',
            ),
        },
        {
            id: 'second_castle_relics',
            title: 'Five guardians, five relics',
            revealWhen: SECOND_CASTLE_OPEN,
            locationId: 'black-marble-gallery',
            steps: withClosing(
                [
                    vlad('ring', 'reverse-clock-tower', 'Ring of Vlad from Darkwing Bat', 'Through the Medusa Head tower and the gear rooms, descend to the bottom right. The bat drops it.'),
                    vlad('heart', 'anti-chapel', 'Heart of Vlad from Medusa', 'Climb the small tower and take the right exit to the long corridor; Medusa waits at its end.'),
                    vlad('tooth', 'reverse-outer-wall', 'Tooth of Vlad from the Creature', 'Run right past the Paranthropus; in the two-exit room, the right door saves and the lower left leads to the arena.'),
                    vlad('rib', 'death-wings-lair', 'Rib of Vlad from Akmodan II', 'Cross the open ruins and the dim hall to the yellow door, then exit right.'),
                    vlad('eye', 'cave', 'Eye of Vlad from Death', 'Ascend the Reverse Caverns shaft to the wolf’s maw and fight through the Slogra corridor.'),
                ],
                'all_five_relics',
                'All five relics held',
                'Ticks once all five are held, whichever guardian fell last.',
                'black-marble-gallery',
            ),
        },
        {
            id: 'second_castle_finds',
            title: 'Reverse Castle: the other finds',
            revealWhen: SECOND_CASTLE_OPEN,
            locationId: 'floating-catacombs',
            steps: withClosing(
                [
                    boss('beelzebub', TA.beelzebub, 'necromancy-laboratory', 'Beelzebub', 'Red door at the far right of Black Marble Gallery. Leave the first big room by the right section’s exit, then take the top-right exit of the next room (top left saves). The globe at the arena’s lower-left exit holds the Ring of Arcana.'),
                    boss('trevor_grant_sypha', TA.trevorGrantSypha, 'reverse-colosseum', 'Trevor, Grant and Sypha', 'In the Reverse Colosseum, drop from the Gram room and go right.'),
                    boss('doppleganger40', TA.doppleganger40, 'reverse-caverns', 'The second Doppleganger', 'Ascend to the caverns’ upper save room and go left to the arena.'),
                    relic('relic_force_of_echo', 'reverse-caverns', 'Force of Echo', 'Smash the ceiling on the right side of that arena’s room, climb, then go left through three rooms to a closed cave.'),
                    boss('galamoth', TA.galamoth, 'floating-catacombs', 'Galamoth', 'From the Floating Catacombs’ last save room go three rooms right.'),
                    relic('relic_gas_cloud', 'floating-catacombs', 'Gas Cloud', 'Two rooms right of Galamoth’s arena, then down and left, beside a ruby item.'),
                ],
                'every_second_castle_find',
                'Every Reverse Castle find',
                'Ticks once every boss and relic above is done, in whatever order you took them.',
                'floating-catacombs',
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
                    text: 'Holding all five Relics of Vlad, stand at the centre of the clock room in Black Marble Gallery. The bell tolls thirteen times and the way into Reverse Castle Center opens.',
                    locationId: 'black-marble-gallery',
                    done: SECOND_CENTER_OPEN,
                    needs: [
                        'relic_heart_of_vlad',
                        'relic_tooth_of_vlad',
                        'relic_rib_of_vlad',
                        'relic_ring_of_vlad',
                        'relic_eye_of_vlad',
                    ],
                }),
                boss('final_battle', TA.finalBoss, 'reverse-center', 'Shaft, then Dracula', 'Take the lift and climb the great structure. The two fights come back to back.'),
            ],
        },
    ],
};
