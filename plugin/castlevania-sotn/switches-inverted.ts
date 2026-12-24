import { zoneSwitches, type SotnSwitchSpec } from './switch-spec.js';

/*
 * The second castle's switches, lifts, gates and breakable walls (SOTN-62). Its stages are their
 * own files with their own object lists, so nothing here is worked out from the first castle's.
 * Each row's comment names the file of sotn-decomp's `src/st/<stage>/` its code is in, or the
 * shared one in `src/st/`.
 */

const RNO3_SWITCHES = zoneSwitches('reverse-entrance', 'RNO3', [
    {
        id: 'reverse-entrance-rock-right',
        label: 'Breakable rock',
        context: 'Its right side breaks after a few hits: there’s food inside.',
        kind: 'hiddenWay',
        /* `e_jewel_sword_puzzle.h`: the first castle’s left side, turned over */
        entityId: 0x41,
        code: 'EntityMermanRockLeftSide',
        doneBy: { flag: 'JEWEL_ROOM_STEPS', bit: 0 },
        reveal: { found: { flag: 'JEWEL_ROOM_STEPS', bit: 0 } },
    },
    {
        id: 'reverse-entrance-rock-left',
        label: 'Breakable rock',
        context: 'Its left side breaks after a few hits.',
        kind: 'hiddenWay',
        /* `e_jewel_sword_puzzle.h`: the first castle’s right side, turned over */
        entityId: 0x42,
        code: 'EntityMermanRockRightSide',
        doneBy: { flag: 'JEWEL_ROOM_STEPS', bit: 1 },
        reveal: { found: { flag: 'JEWEL_ROOM_STEPS', bit: 1 } },
    },
    {
        id: 'reverse-entrance-hidden-room',
        label: 'Hidden passage',
        context: 'Opened by breaking both sides of the rock below, then touching its right side as a wolf and its left side as a bat.',
        kind: 'hiddenWay',
        /* `e_jewel_sword_puzzle.h` */
        entityId: 0x43,
        code: 'EntityJewelSwordDoor',
        doneBy: { flag: 'JEWEL_ROOM_OPEN' },
        reveal: { found: { flag: 'JEWEL_ROOM_OPEN' } },
    },
    {
        id: 'reverse-entrance-loose-stair',
        label: 'Breakable step',
        context: 'Hit it until it breaks: there’s an item inside.',
        kind: 'hiddenWay',
        /* `e_stairway.h` */
        entityId: 0x45,
        code: 'EntityStairwayPiece',
        doneBy: { flag: 'INV_DEATH_STAIRWAY_BROKEN' },
        reveal: { found: { flag: 'INV_DEATH_STAIRWAY_BROKEN' } },
    },
]);

const RNZ0_SWITCHES = zoneSwitches('necromancy-laboratory', 'RNZ0', [
    {
        id: 'necromancy-breakable-wall',
        label: 'Breakable wall',
        context: 'Three hits break it.',
        kind: 'hiddenWay',
        /* `e_left_secret_room_wall.c` */
        entityId: 0x17,
        code: 'EntityLeftSecretRoomWall',
        doneBy: { flag: 'RNZ0_SECRET_WALL_OPEN' },
        reveal: { found: { flag: 'RNZ0_SECRET_WALL_OPEN' } },
    },
    {
        id: 'necromancy-breakable-ceiling',
        label: 'Breakable ceiling',
        context: 'Three hits break it.',
        kind: 'hiddenWay',
        /* `e_left_secret_room_wall.c`: named for the first castle’s floor */
        entityId: 0x18,
        code: 'EntityBottomSecretRoomFloor',
        doneBy: { flag: 'RNZ0_SECRET_CEILING_OPEN' },
        reveal: { found: { flag: 'RNZ0_SECRET_CEILING_OPEN' } },
    },
]);

const RNO0_SWITCHES = zoneSwitches('black-marble-gallery', 'RNO0', [
    {
        id: 'black-marble-clock-statues',
        label: 'Clock statues',
        context: 'They block a way out on each side. One slides open while the minutes of your play time are even; the other while a Stopwatch runs.',
        kind: 'gate',
        /* `e_clock_room.c`: makes both statues, each to one side of it; no castle flag */
        entityId: 0x19,
        code: 'EntityClockRoomController',
        reveal: 'seen',
    },
    {
        id: 'black-marble-clock-lift',
        label: 'Lift',
        context: 'Above the clock room, whose ceiling opens when you hold all five Vlad relics. Stand in the middle and press Up.',
        kind: 'elevator',
        /* `e_elevator.c` */
        entityId: 0x47,
        code: 'EntityElevator',
        reveal: { found: { flag: 'RCEN_OPEN' } },
    },
]);

const RNO1_SWITCHES = zoneSwitches('reverse-outer-wall', 'RNO1', [
    {
        id: 'reverse-outer-wall-breakable-wall',
        label: 'Breakable wall',
        context: 'Break its two halves: there’s food inside.',
        kind: 'hiddenWay',
        /* `e_secrets.c` */
        entityId: 0x26,
        code: 'EntitySecretElevatorWall',
        doneBy: { flag: 'RNO1_SECRET_WALL_BROKEN' },
        reveal: { found: { flag: 'RNO1_SECRET_WALL_BROKEN' } },
    },
]);

const RLIB_SWITCHES = zoneSwitches('forbidden-library', 'RLIB', [
    {
        id: 'forbidden-library-turning-bookcase',
        label: 'Turning bookcase',
        context: 'Keep walking into it and it swings round to let you past.',
        kind: 'hiddenWay',
        /* `e_thick_bookcase.c`: the same flag as the Long Library’s, so turning either loosens both */
        entityId: 0x1a,
        code: 'EntityThickBookcase',
        params: 0,
        doneBy: { flag: 'LIB_BOOKSHELF_SECRET' },
        reveal: { found: { flag: 'LIB_BOOKSHELF_SECRET' }, andSeen: true },
    },
]);

const RNO2_SWITCHES = zoneSwitches('death-wings-lair', 'RNO2', [
    {
        id: 'death-wing-breakable-wall',
        label: 'Breakable wall',
        context: 'Hit it until it breaks.',
        kind: 'hiddenWay',
        /* `e_secrets.c`: bit 1 only says its pieces have settled */
        entityId: 0x22,
        code: 'EntityBreakableWall',
        doneBy: { flag: 'RNO2_SECRET_WALL_OPEN', bit: 0 },
        reveal: { found: { flag: 'RNO2_SECRET_WALL_OPEN', bit: 0 } },
    },
    {
        id: 'death-wing-breakable-floor',
        label: 'Breakable floor',
        context: 'Hit it until it breaks.',
        kind: 'hiddenWay',
        /* `e_secrets.c` */
        entityId: 0x23,
        code: 'EntityStoneBridgeSecret',
        doneBy: { flag: 'RNO2_SECRET_FLOOR_OPEN' },
        reveal: { found: { flag: 'RNO2_SECRET_FLOOR_OPEN' } },
    },
]);

const RARE_SWITCHES = zoneSwitches('reverse-colosseum', 'RARE', [
    {
        id: 'reverse-colosseum-breakable-floor',
        label: 'Breakable floor',
        context: 'Three hits break it.',
        kind: 'hiddenWay',
        /* `e_secrets.c` */
        entityId: 0x22,
        code: 'EntityBreakableFloorSecret',
        doneBy: { flag: 'RARE_SECRET_FLOOR_OPEN' },
        reveal: { found: { flag: 'RARE_SECRET_FLOOR_OPEN' } },
    },
]);

const RTOP_SWITCHES = zoneSwitches('reverse-keep', 'RTOP', [
    {
        id: 'reverse-keep-breakable-wall-lower',
        label: 'Breakable wall',
        context: 'Three hits break it: there’s an item inside.',
        kind: 'hiddenWay',
        /* `e_breakable_wall.c` */
        entityId: 0x1b,
        code: 'EntityBreakableWall',
        params: 0,
        doneBy: { flag: 'RTOP_SECRET_WALL_1_BROKEN' },
        reveal: { found: { flag: 'RTOP_SECRET_WALL_1_BROKEN' } },
    },
    {
        id: 'reverse-keep-breakable-wall-upper',
        label: 'Breakable wall',
        context: 'Three hits break it: there’s an item inside.',
        kind: 'hiddenWay',
        /* `e_breakable_wall.c` */
        entityId: 0x1b,
        code: 'EntityBreakableWall',
        params: 1,
        doneBy: { flag: 'RTOP_SECRET_WALL_2_BROKEN' },
        reveal: { found: { flag: 'RTOP_SECRET_WALL_2_BROKEN' } },
    },
    {
        id: 'reverse-keep-small-lift',
        label: 'Lift',
        context: 'Goes up and down by itself.',
        kind: 'elevator',
        /* `e_elevator.c`: two side by side */
        entityId: 0x1d,
        code: 'EntityTriangleElevator',
        places: 2,
        reveal: 'seen',
    },
]);

const RNZ1_SWITCHES = zoneSwitches('reverse-clock-tower', 'RNZ1', [
    {
        id: 'reverse-tower-breakable-wall-right',
        label: 'Breakable wall',
        context: 'Three hits break it.',
        kind: 'hiddenWay',
        /* `e_secrets.c`: the flag keeps the first castle’s name for it */
        entityId: 0x1e,
        code: 'EntityBreakableWall',
        params: 0,
        doneBy: { flag: 'RNZ1_LOWER_WALL_OPEN' },
        reveal: { found: { flag: 'RNZ1_LOWER_WALL_OPEN' } },
    },
    {
        id: 'reverse-tower-breakable-wall-left',
        label: 'Breakable wall',
        context: 'Three hits break it.',
        kind: 'hiddenWay',
        /* `e_secrets.c`: the flag keeps the first castle’s name for it */
        entityId: 0x1e,
        code: 'EntityBreakableWall',
        params: 1,
        doneBy: { flag: 'RNZ1_UPPER_WALL_OPEN' },
        reveal: { found: { flag: 'RNZ1_UPPER_WALL_OPEN' } },
    },
    {
        id: 'reverse-tower-wall-item-0',
        label: 'Breakable wall',
        context: 'One hit breaks it: there’s an item inside.',
        kind: 'hiddenWay',
        /* `e_secrets.c`: its params name its bit */
        entityId: 0x21,
        code: 'EntityBreakableWallPartial',
        params: 0,
        doneBy: { flag: 'RNZ1_STATUE_ROOM_BREAKABLE_WALLS', bit: 0 },
        reveal: { found: { flag: 'RNZ1_STATUE_ROOM_BREAKABLE_WALLS', bit: 0 } },
    },
    {
        id: 'reverse-tower-wall-item-1',
        label: 'Breakable wall',
        context: 'One hit breaks it: there’s an item inside.',
        kind: 'hiddenWay',
        /* `e_secrets.c`: its params name its bit */
        entityId: 0x21,
        code: 'EntityBreakableWallPartial',
        params: 1,
        doneBy: { flag: 'RNZ1_STATUE_ROOM_BREAKABLE_WALLS', bit: 1 },
        reveal: { found: { flag: 'RNZ1_STATUE_ROOM_BREAKABLE_WALLS', bit: 1 } },
    },
    {
        id: 'reverse-tower-wall-item-2',
        label: 'Breakable wall',
        context: 'One hit breaks it: there’s an item inside.',
        kind: 'hiddenWay',
        /* `e_secrets.c`: its params name its bit */
        entityId: 0x21,
        code: 'EntityBreakableWallPartial',
        params: 2,
        doneBy: { flag: 'RNZ1_STATUE_ROOM_BREAKABLE_WALLS', bit: 2 },
        reveal: { found: { flag: 'RNZ1_STATUE_ROOM_BREAKABLE_WALLS', bit: 2 } },
    },
    {
        id: 'reverse-tower-wall-item-3',
        label: 'Breakable wall',
        context: 'One hit breaks it: there’s an item inside.',
        kind: 'hiddenWay',
        /* `e_secrets.c`: its params name its bit */
        entityId: 0x21,
        code: 'EntityBreakableWallPartial',
        params: 3,
        doneBy: { flag: 'RNZ1_STATUE_ROOM_BREAKABLE_WALLS', bit: 3 },
        reveal: { found: { flag: 'RNZ1_STATUE_ROOM_BREAKABLE_WALLS', bit: 3 } },
    },
    {
        id: 'reverse-tower-wall-gear',
        label: 'Gear in the wall',
        context: 'Hit it and it turns a notch: it clicks when it’s set right and clangs when it isn’t. There are four, two in each of these shafts.',
        kind: 'switch',
        /* `e_gear_puzzle.c`: no castle flag */
        entityId: 0x1d,
        code: 'EntityWallGear',
        places: 4,
        reveal: 'seen',
    },
    {
        id: 'reverse-tower-gear-door',
        label: 'Hidden door',
        context: 'Slides open once all four gears in the walls of these shafts have clicked into place.',
        kind: 'hiddenWay',
        /* `e_gear_puzzle.c`: no castle flag, so the room behind it says it was found */
        entityId: 0x22,
        code: 'EntitySecretAreaDoor',
        reveal: { beyond: 'right' },
    },
]);

const RNO4_SWITCHES = zoneSwitches('reverse-caverns', 'RNO4', [
    {
        id: 'reverse-caverns-breakable-ceiling',
        label: 'Breakable ceiling',
        context: 'Three hits break it.',
        kind: 'hiddenWay',
        /* `e_secrets.c`: named for the first castle’s floor */
        entityId: 0x50,
        code: 'EntityBreakableCrystalFloor',
        doneBy: { flag: 'RNO4_SECRET_CEILING_OPEN' },
        reveal: { found: { flag: 'RNO4_SECRET_CEILING_OPEN' } },
    },
    {
        id: 'reverse-caverns-breakable-wall',
        label: 'Breakable wall',
        context: 'Three hits break it.',
        kind: 'hiddenWay',
        /* `e_secrets.c` */
        entityId: 0x51,
        code: 'EntityBreakableWall',
        doneBy: { flag: 'RNO4_SECRET_WALL_OPEN' },
        reveal: { found: { flag: 'RNO4_SECRET_WALL_OPEN' } },
    },
]);

const RCHI_SWITCHES = zoneSwitches('cave', 'RCHI', [
    {
        id: 'cave-demon-switch',
        label: 'Small switch on the wall',
        context: 'Your own attacks don’t press it: one of the demon familiars does.',
        kind: 'switch',
        /* `e_demon_switch_wall.c`: only the familiar’s hit (7) counts */
        entityId: 0x1f,
        code: 'EntityDemonSwitch',
        doneBy: { flag: 'RCHI_DEMON_SWITCH' },
        reveal: 'seen',
    },
    {
        id: 'cave-demon-wall',
        label: 'Hidden way',
        context: 'Opened by the small switch below it.',
        kind: 'hiddenWay',
        /* `e_demon_switch_wall.c`: reads the flag the switch sets */
        entityId: 0x1e,
        code: 'EntityDemonSwitchWall',
        doneBy: { flag: 'RCHI_DEMON_SWITCH' },
        setBy: 'EntityDemonSwitch',
        reveal: { found: { flag: 'RCHI_DEMON_SWITCH' } },
    },
    {
        id: 'cave-breakable-wall',
        label: 'Breakable wall',
        context: 'Hit it until it’s gone: there’s an item inside.',
        kind: 'hiddenWay',
        /* `e_breakable_wall.c` */
        entityId: 0x20,
        code: 'EntityBreakableWall',
        doneBy: { flag: 'RCHI_SECRET_WALL_OPEN' },
        reveal: { found: { flag: 'RCHI_SECRET_WALL_OPEN' } },
    },
]);

const RCAT_SWITCHES = zoneSwitches('floating-catacombs', 'RCAT', [
    {
        id: 'floating-catacombs-breakable-wall-right',
        label: 'Breakable wall',
        context: 'Break its upper and lower halves.',
        kind: 'hiddenWay',
        /* `e_secrets.c` */
        entityId: 0x2d,
        code: 'EntitySecretWallRight',
        doneBy: { flag: 'RCAT_RIGHT_SECRET_WALL_OPEN' },
        reveal: { found: { flag: 'RCAT_RIGHT_SECRET_WALL_OPEN' } },
    },
    {
        id: 'floating-catacombs-breakable-wall',
        label: 'Breakable wall',
        context: 'Break its upper and lower halves: there’s an item inside.',
        kind: 'hiddenWay',
        /* `e_secrets.c` */
        entityId: 0x2e,
        code: 'EntitySecretWall',
        params: 0,
        doneBy: { flag: 'RCAT_SECRET_WALL_BROKEN' },
        reveal: { found: { flag: 'RCAT_SECRET_WALL_BROKEN' } },
    },
    {
        id: 'floating-catacombs-breakable-wall-left',
        label: 'Breakable wall',
        context: 'Break its upper and lower halves: there’s an item inside.',
        kind: 'hiddenWay',
        /* `e_secrets.c` */
        entityId: 0x2e,
        code: 'EntitySecretWall',
        params: 1,
        doneBy: { flag: 'RCAT_LEFT_SECRET_WALL_OPEN' },
        reveal: { found: { flag: 'RCAT_LEFT_SECRET_WALL_OPEN' } },
    },
]);

const RCEN_SWITCHES = zoneSwitches('reverse-center', 'RCEN', [
    {
        id: 'reverse-center-lift',
        label: 'Lift',
        context: 'Takes you back to the clock room: press Down at its centre.',
        kind: 'elevator',
        /* `e_elevator.c` */
        entityId: 0x24,
        code: 'EntityElevatorStationary',
        reveal: 'seen',
    },
]);

export const SOTN_INVERTED_SWITCHES: readonly SotnSwitchSpec[] = [
    ...RNO3_SWITCHES,
    ...RNZ0_SWITCHES,
    ...RNO0_SWITCHES,
    ...RNO1_SWITCHES,
    ...RLIB_SWITCHES,
    ...RNO2_SWITCHES,
    ...RARE_SWITCHES,
    ...RTOP_SWITCHES,
    ...RNZ1_SWITCHES,
    ...RNO4_SWITCHES,
    ...RCHI_SWITCHES,
    ...RCAT_SWITCHES,
    ...RCEN_SWITCHES,
];
