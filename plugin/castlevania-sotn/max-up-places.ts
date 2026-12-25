/*
 * Where each Max-Up is, in words (SOTN-107): a short name for its row, which shows nothing else until
 * it's opened, and the sentence it opens to. Our own words, written from the player's disc's rooms (the
 * test holds the directions to it) and sotn-decomp's `castle_flags.h`; no coordinate is written here.
 * Keyed by the pickup's id, its bit in the game's flags. A row waits for its place to be reached, so
 * a text may name that place's rooms, but no boss the story doesn't need (SOTN-108) and no relic.
 */

export interface MaxUpPlace {
    readonly room: string;
    readonly where: string;
}

const KEEP_TOWER = 'High in the tower room at the Keep’s top right, one of four on the window ledges. Fly up to them.';
const CLOCK_ATTIC = 'Under the roof above the gear rooms. Break the wall high up between the two gear shafts to get there.';
const REVERSE_ATTIC = 'In the point of the roof under the gear rooms. Break the wall low down between the two gear shafts to get there.';
const REVERSE_KEEP_HALL = 'Six jugs and busts stand in a row, high up in the long hall at the bottom of the Reverse Keep, three on the left and three on the right.';
const THREE_IN_A_ROW = 'In the corridor just across the shaft from the left save room. Three lie side by side.';

export const MAX_UP_PLACES: Readonly<Record<string, MaxUpPlace>> = {
    /* Marble Gallery */
    pickup_0: { room: 'Over the Clock Room, left', where: 'Behind the Clock Room’s left statue, high up. It slides aside while the minutes of your play time are even; jump twice or fly to get in.' },
    pickup_2: { room: 'Over the Clock Room, right', where: 'Behind the Clock Room’s right statue, high up. It slides aside only while a Stopwatch runs.' },
    pickup_8: { room: 'Under the Clock Room', where: 'Right of the lift under the Clock Room’s floor, which opens when you stand in the middle with both rings on.' },
    pickup_9: { room: 'Under the Clock Room', where: 'Right of the lift under the Clock Room’s floor, beside the Life Max Up.' },
    /* Outer Wall */
    pickup_12: { room: 'By the machine with the lever', where: 'In a pot just right of the lever, in the tower’s top left corner.' },
    pickup_15: { room: 'Under the elevator’s lowest stop', where: 'In a pot on the ledge right below the elevator’s lowest stop. Jump the gap in the floor to reach it.' },
    /* Olrox's Quarters */
    pickup_21: { room: 'Hallway left of the ruins', where: 'On the floor of the long hallway that leaves the open ruins at the bottom left, before the part with the tall columns.' },
    /* Castle Entrance */
    pickup_38: { room: 'Turret above the drawbridge', where: 'In the small turret straight above the drawbridge at the castle’s left edge. Fly up to it.' },
    pickup_36: { room: 'Water under the boulder, right end', where: 'By the lever at the right end of the flooded room under the boulder, next to the way to the Underground Caverns.' },
    pickup_30: { room: 'Over the long hall’s right end', where: 'In the small room above the right end of the long hall. Its door faces the open shaft with the broken stair.' },
    pickup_37: { room: 'Great hall, by the Warp Room', where: 'By the floor switch between the great hall’s bottom left corner and the Warp Room.' },
    pickup_31: { room: 'Side room off the great hall', where: 'In the little room off the great hall’s right side, just below the way to the Marble Gallery.' },
    /* Underground Caverns */
    pickup_41: { room: 'Halfway down the main shaft', where: 'In the rooms along the left side of the main shaft, about halfway down. It’s on the top floor of them.' },
    pickup_40: { room: 'Passage at the main shaft’s top', where: 'In the passage left of the main shaft’s top, just before its breakable wall. A second one lies on the bottom of the lake at the far left, but the game counts the two as one: once you take either, the other is gone.' },
    pickup_5c: { room: 'Under the wooden bridge', where: 'Under the left end of the wooden bridge, left of the main shaft’s foot. The bridge has to break first.' },
    pickup_5d: { room: 'Under the wooden bridge', where: 'Under the wooden bridge, left of the main shaft’s foot. The bridge has to break first.' },
    pickup_45: { room: 'Water below the bridge', where: 'At the bottom of the water just right of the broken bridge, on the same level as the way to the Abandoned Mine.' },
    pickup_46: { room: 'Foot of the waterfall', where: 'At the right end of the pool at the waterfall’s foot, away from the boatman.' },
    pickup_58: { room: 'Lake under the ice, right of the boat', where: 'On the bottom of the lake under the broken ice, just right of where the boatman waits.' },
    /* Catacombs */
    pickup_86: { room: 'Closed room above the lava', where: 'In a pot on the upper ledge of the closed room above the lava, right of the left save room. Break its wall to get in.' },
    pickup_89: { room: 'Left of the red coffins', where: 'On the floor just left of the row of red coffins, before you reach the lava.' },
    pickup_8a: { room: 'Left of the red coffins', where: 'On the floor just left of the row of red coffins, beside the Life Max Up.' },
    /* Royal Chapel */
    pickup_a4: { room: 'Top of the first bell tower', where: 'In a pot by the left wall, high under the roof of the first bell tower.' },
    /* Colosseum */
    pickup_d0: { room: 'Bottom floor, far right', where: 'At the far right end of the bottom floor, below the right save room.' },
    /* Castle Keep */
    pickup_ed: { room: 'Top right tower, upper left ledge', where: KEEP_TOWER },
    pickup_ee: { room: 'Top right tower, lower right ledge', where: KEEP_TOWER },
    pickup_ef: { room: 'Top right tower, upper right ledge', where: KEEP_TOWER },
    pickup_f0: { room: 'Top right tower, lower left ledge', where: KEEP_TOWER },
    pickup_f2: { room: 'Dining hall by the throne room', where: 'In a pot in the dining hall, just right of the throne room.' },
    /* Alchemy Laboratory */
    pickup_f9: { room: 'Behind the breakable wall', where: 'In a glass container in a small secret room. Climb the tall shaft left of the lower save room and strike its left wall by the platform across the middle: three hits break it.' },
    pickup_fb: { room: 'Under the breakable floor', where: 'At the bottom of the tall shaft left of the lower save room. Strike the platform across its middle three times to break it, drop, and smash the tank.' },
    /* Clock Tower */
    pickup_112: { room: 'Attic above the gear rooms, left', where: CLOCK_ATTIC },
    pickup_113: { room: 'Attic above the gear rooms, right', where: CLOCK_ATTIC },
    /* Black Marble Gallery */
    pickup_13b: { room: 'Under the clock room, right end', where: 'At the right end of the wide room below the clock room. The clock room’s floor has a gap to drop through.' },
    pickup_13c: { room: 'Under the clock room, left end', where: 'At the left end of the wide room below the clock room. The clock room’s floor has a gap to drop through.' },
    /* Reverse Outer Wall */
    pickup_158: { room: 'Between the stairs at the top', where: 'In the middle of the tower’s top room, between its two stairs.' },
    pickup_15b: { room: 'Left of the red door', where: 'In a pot by the left wall, level with the red door to the Black Marble Gallery.' },
    /* Death Wing's Lair */
    pickup_180: { room: 'Top hall, right of the ruins', where: 'Leave the open ruins at the top, on the right, and follow that hallway nearly to its end.' },
    pickup_183: { room: 'Far right of the bottom floor', where: 'At the far right end of the bottom floor, past the big arena.' },
    /* Reverse Entrance */
    pickup_1a0: { room: 'Small room above the great hall', where: 'In the small room above the great hall. Its door faces the open shaft on its left.' },
    pickup_19b: { room: 'Bottom of the great hall', where: 'On the floor at the very bottom of the great hall, with the way to the Necromancy Laboratory on its right and the Black Marble Gallery’s on its left.' },
    /* Reverse Caverns */
    pickup_1c7: { room: 'Foot of the stairs, far left', where: 'In a pot at the left end of the low corridor off the long shaft, at the foot of the stairs up to the two save rooms.' },
    pickup_1c4: { room: 'By the breakable wall', where: 'Near the shaft’s foot, at the right end of the passage across from the save room, just before a breakable wall.' },
    pickup_1be: { room: 'Flooded cave, right end', where: 'High up at the right end of the flooded cave, near the red door to the Cave.' },
    pickup_1bf: { room: 'Flooded cave, left end', where: 'At the left end of the flooded cave, right by the top of the long shaft.' },
    /* Floating Catacombs */
    pickup_201: { room: 'Upper hall, over the way in', where: 'On the floor of the upper hall, a little left of the ice and above the way in from the Cave.' },
    pickup_202: { room: 'Upper hall, over the way in', where: 'On the floor of the upper hall, a little left of the ice, beside the Life Max Up.' },
    pickup_207: { room: 'Past the far right arena', where: 'In the small room past the arena at the far right. Leave the arena by its upper right door.' },
    pickup_208: { room: 'Past the far right arena', where: 'In the small room past the arena at the far right, beside the Heart Max Up.' },
    /* Anti-Chapel */
    pickup_21d: { room: 'Near the top of the long stair', where: 'In a pot on the long stair, a little below its top.' },
    pickup_229: { room: 'By the save room above the stair', where: 'In the small room above the long stair, next door to the save room, on the side of the Necromancy Laboratory.' },
    pickup_224: { room: 'Foot of the tallest tower', where: 'In a pot by the right wall, at the very bottom of the tallest tower.' },
    /* Reverse Colosseum */
    pickup_27d: { room: 'Right of the left save room, first of three', where: THREE_IN_A_ROW },
    pickup_27e: { room: 'Right of the left save room, middle of three', where: THREE_IN_A_ROW },
    pickup_27f: { room: 'Right of the left save room, last of three', where: THREE_IN_A_ROW },
    /* Reverse Keep */
    pickup_2a2: { room: 'Bottom hall, left three: left', where: REVERSE_KEEP_HALL },
    pickup_2a1: { room: 'Bottom hall, left three: middle', where: REVERSE_KEEP_HALL },
    pickup_2a0: { room: 'Bottom hall, left three: right', where: REVERSE_KEEP_HALL },
    pickup_29f: { room: 'Bottom hall, right three: left', where: REVERSE_KEEP_HALL },
    pickup_29e: { room: 'Bottom hall, right three: middle', where: REVERSE_KEEP_HALL },
    pickup_29d: { room: 'Bottom hall, right three: right', where: REVERSE_KEEP_HALL },
    /* Necromancy Laboratory */
    pickup_2b9: { room: 'Behind the breakable wall', where: 'In a globe behind the breakable wall on the right of the upper shaft. Three hits break the wall.' },
    pickup_2ba: { room: 'Side room above the big arena', where: 'In a globe in the little room just above the big arena, off the shaft on its left.' },
    /* Reverse Clock Tower */
    pickup_2e1: { room: 'Under the gear rooms, left', where: REVERSE_ATTIC },
    pickup_2e2: { room: 'Under the gear rooms, right', where: REVERSE_ATTIC },
};
