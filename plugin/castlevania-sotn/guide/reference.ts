import type { Condition, ReferenceSection } from '@gameslate/sdk';
import { roomsToTenthsOfPercent, SECOND_CASTLE_OPEN } from '../story.js';
import {
    CENTER_OPEN,
    has,
    heldOrDone,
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

/*
 * What stands in the way in the castle, and what gets past it (SOTN-83). `needs` means every item
 * listed: the app may say "open to you" once all are held, so an obstacle with another way past has
 * a `done` that takes either, and one that takes no item (a switch, a clock) says so in `needsText`.
 * A single switch, wall or lift has its own pin on the Map (`switches-castle.ts`), which says what
 * it does where it stands; here is only what a player asks of the kind. No line names a relic whose
 * step the guide holds back: `needs` shows it, as the spoiler setting allows (SOTN-02).
 */
export const relicRoute: ReferenceSection = {
    id: 'movement_gates',
    title: 'What opens the way',
    intro: 'The castle’s obstacles, in the order most players meet them. A relic works only while it’s on in the game’s Relics menu.',
    defaultOpen: false,
    entries: [
        { id: 'gate_blue_doors', title: 'Glowing blue doors', summary: 'Walk up to one with the Jewel of Open. The Master Librarian sells it for 500 gold.', notes: ['Two to open first: in the Alchemy Laboratory, in the corridor above the lower save room, on to the Royal Chapel; and at the upper right of the Marble Gallery’s hall, to the switch that opens the way down to the Underground Caverns.'], needs: ['relic_jewel_of_open'], done: has('relic_jewel_of_open') },
        { id: 'gate_high_ledges', title: 'Ledges just too high', summary: 'Jump a second time in the air: a relic from the Castle Keep, past the Royal Chapel, lets you.', needs: ['relic_leap_stone'], done: has('relic_leap_stone') },
        { id: 'gate_clock_statues', title: 'The Clock Room’s statues', summary: 'High in this room of the Marble Gallery, two statues block the ways out.', notes: ['Left, to Olrox’s Quarters and the Colosseum: it stands open every other minute of your play time, so wait below.', 'Right: throw a Stopwatch in the room and it slides aside.', 'Both openings are high up: you need the second jump.'], needs: ['relic_leap_stone'], needsText: 'And a minute’s wait, or a Stopwatch' },
        { id: 'gate_stopped_lifts', title: 'Lifts that don’t move', summary: 'Each waits for a switch near its top stop.', notes: ['Outer Wall: hit the lever high among the gears, above the highest stop and to its left.', 'Colosseum: stand on the floor switch beside the top stop.'], needsText: 'Its switch, not a relic' },
        { id: 'gate_one_way', title: 'Gates and shut passages', summary: 'Nothing you carry opens these. The switch is close by, often only on the far side, so you open a short way back.', notes: ['Each switch, lever and gate gets a pin on the Map once you’ve been near it, and the pin says what it does.'], needsText: 'Its switch, not a relic' },
        { id: 'gate_breakable', title: 'Walls and floors that break', summary: 'Hit a wall, floor or ceiling that looks out of place: most of these give way after about three hits.', notes: ['One of the companions you can find points some out.', 'One you’ve broken stays open, and its pin shows on the Map.'], needsText: 'Any weapon' },
        { id: 'gate_iron_grates', title: 'Iron grates', summary: 'Turn into mist and push against the grate to drift through. The relic for that shape is in the Colosseum.', notes: ['Early on the form lasts only a moment, so stand right at the grate first.', 'One in the Long Library guards another relic; one in the Outer Wall, the Mirror Cuirass.'], needs: ['relic_form_of_mist'], done: has('relic_form_of_mist') },
        { id: 'gate_vertical_shafts', title: 'Rooms only wings reach', summary: 'Fly up as a bat. The relic for that shape is deep in the Long Library, behind a grate.', notes: ['Most of the relics off the main path are in such rooms. A hit drops you out of the form.', 'In a straight shaft a super jump also climbs, a leap at a time, once you have the relic for it.'], needs: ['relic_soul_of_bat'], done: has('relic_soul_of_bat') },
        { id: 'gate_dark_rooms', title: 'The pitch-black spike room', summary: 'In the Catacombs: fly it as a bat, and send out the sonar to see the spikes.', notes: ['Stand on the glowing block at its far end and the room stays lit for good.'], needs: ['relic_soul_of_bat', 'relic_echo_of_bat'], done: { any: [{ all: [has('relic_soul_of_bat'), has('relic_echo_of_bat')] }, has('gear_spike_breaker')] } },
        { id: 'gate_dark_spikes', title: 'The corridor of spikes', summary: 'In the Royal Chapel’s first bell tower, on the left near the top. Wear the Spike Breaker and walk: the spikes break. Without it they kill.', notes: ['Just past the first few a grate bars the way: cross it as mist.', 'The Silver Ring lies beyond.'], needs: ['gear_spike_breaker', 'relic_form_of_mist'], /* the ring can be sold; the centre opening needs it, so either counts */ done: heldOrDone('gear_silver_ring', CENTER_OPEN) },
        { id: 'gate_ferry', title: 'The ferry that doesn’t come', summary: 'The boatman at the Underground Caverns’ eastern dock comes once you hold a certain statue.', notes: ['His western ferry takes anyone, and the statue is where that ride ends, all the way left.'], needs: ['relic_merman_statue'], done: has('relic_merman_statue') },
        { id: 'gate_deep_water', title: 'Deep water', summary: 'It hurts you until you hold the relic at the end of the eastern ferry’s ride.', notes: ['A bat or mist changes back in water. The wolf can swim, with one more relic.'], needs: ['relic_holy_symbol'], done: has('relic_holy_symbol') },
        { id: 'gate_wall_switch', title: 'The switch you can’t press', summary: 'A small switch on a wall of the Abandoned Mine. Your own attacks do nothing: one of the companions you can call presses it, when you bring it close.', needs: ['relic_demon_card'], done: has('relic_demon_card') },
        {
            id: 'gate_clock_floor',
            title: 'The Clock Room’s floor',
            summary: 'Wear the Gold and Silver Rings and stand at the centre of the room, in the Marble Gallery: the floor opens.',
            notes: ['The Gold Ring is won in the coffin room of the Underground Caverns; the Silver Ring is past the Royal Chapel’s corridor of spikes.'],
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

/** His own game is known of: it is being played, or the game is beaten and it can be. The prologue tells of neither. */
export const RICHTERS_GAME_REACHED: Condition = { any: [{ flag: 'richterGame' }, timeAttack(TA.finalBoss)] };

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
        { id: 'ending_richter', title: 'Richter’s own game', summary: 'After a clear, name a new file RICHTER; beating Shaft in his game has an ending of its own.', revealWhen: RICHTERS_GAME_REACHED },
    ],
};

export const librarian: ReferenceSection = {
    id: 'librarian',
    title: 'The Master Librarian',
    intro: 'The Long Library’s shop is the only one in the game.',
    defaultOpen: false,
    entries: [
        { id: 'lib_jewel_of_open', title: 'Jewel of Open', summary: 'Sold for 500 gold; it is the one purchase the story needs.', item: 'relic_jewel_of_open' },
        { id: 'lib_castle_map', title: 'Castle map', summary: 'Sold for 103 gold; it marks many of the castle’s rooms on your map before you walk them, but not all.', done: { flag: 'boughtCastleMap' } },
        { id: 'lib_enemy_list', title: 'Enemy list', summary: 'The game’s enemy list is his; it is the Enemies section here.' },
        { id: 'lib_sell_gem', title: 'Sell gem', summary: 'Gems are all he buys from you.' },
        { id: 'lib_tactics', title: 'Tactics', summary: 'He shows you a boss being fought, for a price. Each one is on sale once you’ve started that fight.' },
        { id: 'lib_sound_test', title: 'Sound test', summary: 'Plays the game’s music. It joins his list once you’ve beaten the game.' },
    ],
};

export const guideReference: ReferenceSection[] = [relicRoute, afterTheThroneRoom, endings, librarian];
