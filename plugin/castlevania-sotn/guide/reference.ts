import type { ReferenceSection } from '@gameslate/sdk';
import { roomsToTenthsOfPercent, SECOND_CASTLE_OPEN } from '../story.js';
import {
    CENTER_OPEN,
    has,
    heldOrDone,
    MET_LIBRARIAN,
    RICHTER_PLAYED,
    SECOND_CENTER_OPEN,
    TA,
    timeAttack,
} from './conditions.js';

/*
 * Ref sections a completionist reaches for: what each relic opens, in the order the castle asks
 * for them; what the second castle asks and gives; the endings and what decides them; and the
 * Master Librarian. Our own words, cut from the git-ignored private/sotn/master.md and checked
 * with `gameslate-plugin overlap`. Game facts come from sotn-decomp where it decides them (the
 * ending's room count, the Vlad relics' bonuses, the clock room's check), named beside them.
 * Everything past the throne room waits for the second castle (SOTN-02). A section's heading and
 * intro are drawn at every level whatever its entries gate (a Ref section has no reveal of its
 * own), so the two sections held back whole are titled to tell nothing: "After the throne room"
 * said the game goes on past that fight, and "Endings" that it has more than one (and so would
 * the endings' count).
 */

/** The fewest rooms for Maria's ending: sotn-decomp `boss/rbo6/e_conclude_fight.c` picks it on `g_RoomCount > 1846`. */
export const MARIA_FOLLOWS_ROOMS = 1847;
/** That count as the map shows it: 196.0%. */
export const mariaFollowsFigure = `${(roomsToTenthsOfPercent(MARIA_FOLLOWS_ROOMS) / 10).toFixed(1)}%`;

export const relicRoute: ReferenceSection = {
    id: 'movement_gates',
    title: 'What each relic opens',
    intro: 'The castle’s gates, in the order it asks for them.',
    defaultOpen: false,
    entries: [
        { id: 'gate_blue_doors', title: 'Blue doors', summary: 'The Jewel of Open opens them; the Master Librarian sells it for 500 gold.', notes: ['Two matter early: the laboratory’s sealed door before the Royal Chapel, and the Marble Gallery’s floor switch, which opens the way into the Underground Caverns.'], needs: ['relic_jewel_of_open'], done: has('relic_jewel_of_open') },
        { id: 'gate_high_ledges', title: 'High ledges', summary: 'A double jump and a super jump (Down, Up, Jump) reach what a plain jump can’t.', notes: ['The super jump costs MP, can be repeated in the air and clings to a ceiling it hits.'], needs: ['relic_leap_stone', 'relic_gravity_boots'], done: { all: [has('relic_leap_stone'), has('relic_gravity_boots')] } },
        { id: 'gate_iron_grates', title: 'Iron grates', summary: 'Mist form slips through grates while you press against them.', notes: ['A later relic lets the form last for as long as your MP does.', 'One grate guards a relic in the Long Library; another hides the Outer Wall’s Mirror Cuirass.'], needs: ['relic_form_of_mist'], done: has('relic_form_of_mist') },
        { id: 'gate_vertical_shafts', title: 'Out-of-reach rooms and tall climbs', summary: 'The bat form flies up what jumps cannot reach.', notes: ['A hit drops you out of the form. Most of the optional relics are in rooms only it reaches.'], needs: ['relic_soul_of_bat'], done: has('relic_soul_of_bat') },
        { id: 'gate_dark_rooms', title: 'Dark rooms', summary: 'Bat sonar lights pitch-black rooms.', notes: ['The Catacombs’ spike room is the one that needs it; a glowing platform at its far end lights the whole room.'], needs: ['relic_echo_of_bat'], done: has('relic_echo_of_bat') },
        { id: 'gate_ferry', title: 'The second ferry', summary: 'A relic on the western ride’s far shore calls the boatman at the Caverns’ eastern dock.', notes: ['The western ride needs nothing; the eastern one ends in the far-right cavern.'], needs: ['relic_merman_statue'], done: has('relic_merman_statue') },
        { id: 'gate_deep_water', title: 'Deep water', summary: 'A relic found beyond the eastern ferry stops submerged water from hurting you.', needs: ['relic_holy_symbol'], done: has('relic_holy_symbol') },
        {
            id: 'gate_dark_spikes',
            title: 'Spike corridors',
            summary: 'The Spike Breaker lets you walk through floor and ceiling spikes.',
            notes: ['The Royal Chapel’s corridor, with the Silver Ring beyond, needs it, and Mist for the grate just past the first few; crossing it unprotected kills.', 'The Catacombs’ spike room is a different test: bat sonar and a careful route.'],
            needs: ['relic_echo_of_bat', 'gear_spike_breaker'],
            /* the ring can be sold; the centre opening needs it, so either counts */
            done: heldOrDone('gear_silver_ring', CENTER_OPEN),
        },
        {
            id: 'gate_clock_floor',
            title: 'The Clock Room’s floor',
            summary: 'Wear the Gold and Silver Rings at the centre of the gallery’s Clock Room to open the floor.',
            notes: ['The Gold Ring is the Succubus’s, in the Caverns; the Silver Ring is in the Royal Chapel’s spike corridor.'],
            needs: ['gear_gold_ring', 'gear_silver_ring'],
            done: CENTER_OPEN,
        },
        {
            /* the throne room's secret waits for the glasses (SOTN-02) */
            id: 'gate_inverted_castle',
            title: 'Holy Glasses in the Keep',
            summary: 'Wear them in the throne-room fight and strike what they show instead of the man you face.',
            done: timeAttack(TA.saveRichter),
            needs: ['gear_holy_glasses'],
            revealWhen: has('gear_holy_glasses'),
        },
    ],
};

export const afterTheThroneRoom: ReferenceSection = {
    id: 'second_castle',
    title: 'Later on',
    defaultOpen: false,
    entries: [
        { id: 'sc_opening', title: 'Opening the Inverted Castle', summary: 'Wear the Holy Glasses for the throne-room fight and break the green orb above Richter instead of beating him.', notes: ['The orb is how Shaft holds Richter; breaking it ends the fight and sends Alucard to the upside-down castle.', 'Win the fight without the glasses and the game simply ends.'], revealWhen: SECOND_CASTLE_OPEN, done: SECOND_CASTLE_OPEN },
        { id: 'sc_vlad_relics', title: 'The five Relics of Vlad', summary: 'Medusa, the Creature, Akmodan II, Darkwing Bat and Death each drop one.', notes: ['Heart: Medusa, Anti-Chapel. Immune to Curse.', 'Tooth: the Creature, Reverse Outer Wall. STR +10.', 'Rib: Death Wing’s Lair, from Akmodan II. CON +10.', 'Ring: Darkwing Bat, Reverse Clock Tower. INT +10.', 'Eye: Death, Cave. LCK +10.', 'Each bonus applies while the relic is held and switched on.', 'With all five held, stand at the centre of the clock room in Black Marble Gallery to open the way to Reverse Castle Center.'], revealWhen: SECOND_CASTLE_OPEN, done: SECOND_CENTER_OPEN },
        { id: 'sc_map', title: 'Rooms across both castles', summary: 'One map percentage counts both castles; 200.6% is a full clear.', notes: ['A clear short of that leaves rooms unvisited; the Whole map layer shows which are still dark.'], revealWhen: SECOND_CASTLE_OPEN },
    ],
};

export const endings: ReferenceSection = {
    id: 'endings',
    title: 'How it ends',
    intro: 'Each entry opens as you get there.',
    /*
     * an empty badge draws none: the core's count would read "0/5" at every level, which says how
     * many endings there are. Remove once the core's count follows the spoiler level.
     */
    badge: '',
    defaultOpen: false,
    entries: [
        { id: 'ending_worst', title: 'Keep fight won the plain way, no glasses', summary: 'Never holding the Holy Glasses and beating the throne-room fight ends the game there.', revealWhen: SECOND_CASTLE_OPEN },
        { id: 'ending_bad', title: 'Keep fight won, glasses held but not worn', summary: 'Beating the fight the plain way with the glasses only carried gives a short ending of its own, and the game ends.', revealWhen: SECOND_CASTLE_OPEN },
        { id: 'ending_maria_stays', title: `Dracula beaten, map under ${mariaFollowsFigure}`, summary: 'Maria stays with Richter when Alucard leaves.', revealWhen: SECOND_CASTLE_OPEN },
        { id: 'ending_maria_follows', title: `Dracula beaten, map ${mariaFollowsFigure} or more`, summary: 'Maria goes after Alucard when he leaves.', notes: [`The game counts the rooms explored in both castles: ${MARIA_FOLLOWS_ROOMS - 1} or fewer and Maria stays; ${MARIA_FOLLOWS_ROOMS} or more and she follows.`], revealWhen: SECOND_CASTLE_OPEN },
        { id: 'ending_richter', title: 'Richter’s own game', summary: 'After a clear, name a new file RICHTER; beating Shaft in his game has an ending of its own.', revealWhen: RICHTER_PLAYED },
    ],
};

export const librarian: ReferenceSection = {
    id: 'librarian',
    title: 'The Master Librarian',
    intro: 'The Long Library’s shop is the only one in the game.',
    defaultOpen: false,
    entries: [
        { id: 'lib_jewel_of_open', title: 'Jewel of Open', summary: 'Sold for 500 gold; it is the one purchase the story needs.', item: 'relic_jewel_of_open' },
        { id: 'lib_castle_map', title: 'Castle map', summary: 'Sold for 103 gold; it marks the first castle’s rooms on your map before you walk them.', done: { flag: 'boughtCastleMap' } },
        { id: 'lib_enemy_list', title: 'Enemy list', summary: 'The game’s enemy list is his; it is the Enemies section here.', revealWhen: MET_LIBRARIAN },
    ],
};

export const guideReference: ReferenceSection[] = [relicRoute, afterTheThroneRoom, endings, librarian];
