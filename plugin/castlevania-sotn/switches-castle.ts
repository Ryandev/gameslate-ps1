import { zoneSwitches, type SotnSwitchSpec } from './switch-spec.js';

/*
 * The first castle's switches, lifts, gates and breakable walls, a zone at a time (SOTN-55, SOTN-59).
 * Each row's comment names the file of sotn-decomp's `src/st/<stage>/` its code is in, or the
 * shared one in `src/st/`.
 */

const NP3_SWITCHES = zoneSwitches('castle-entrance', 'NP3', [
    {
        id: 'entrance-caverns-lever',
        label: 'Lever: opens the gate beside it',
        context: 'Jump onto the end of its arm and ride it down. The gate between here and the Underground Caverns stays open.',
        kind: 'switch',
        /* `e_cavern_door.h`: weight on its arm turns it, and level it sets the flag */
        entityId: 0x1d,
        code: 'EntityCavernDoorLever',
        doneBy: { flag: 'NO4_TO_NP3_SHORTCUT' },
        reveal: 'seen',
    },
    {
        id: 'entrance-weights-switch',
        label: 'Floor switch: moves the hanging weights',
        context: 'Stand on it: the weights that block the way shift, and stay there.',
        kind: 'switch',
        /* `entrance_weights.h` */
        entityId: 0x20,
        code: 'EntityWeightsSwitch',
        doneBy: { flag: 'NO0_TO_NP3_SHORTCUT' },
        reveal: 'seen',
    },
    {
        id: 'entrance-gold-door-switch',
        label: 'Floor switch: opens the gold door',
        context: 'Stand on it: the door beside it sinks into the floor for good.',
        kind: 'switch',
        /* `e_heartroom.h` */
        entityId: 0x2a,
        code: 'EntityHeartRoomSwitch',
        doneBy: { flag: 'WRP_TO_NP3_SHORTCUT' },
        reveal: 'seen',
    },
    {
        id: 'entrance-rock-left',
        label: 'Breakable rock',
        context: 'Its left side breaks after a few hits: there’s food inside.',
        kind: 'hiddenWay',
        /* `e_jewel_sword_puzzle.h`: bit 0 broken, bit 2 passed as a wolf */
        entityId: 0x24,
        code: 'EntityMermanRockLeftSide',
        doneBy: { flag: 'JEWEL_SWORD_ROOM_STEPS', bit: 0 },
        reveal: { found: { flag: 'JEWEL_SWORD_ROOM_STEPS', bit: 0 } },
    },
    {
        id: 'entrance-rock-right',
        label: 'Breakable rock',
        context: 'Its right side breaks after a few hits.',
        kind: 'hiddenWay',
        /* `e_jewel_sword_puzzle.h`: bit 1 broken, bit 3 passed as a bat */
        entityId: 0x25,
        code: 'EntityMermanRockRightSide',
        doneBy: { flag: 'JEWEL_SWORD_ROOM_STEPS', bit: 1 },
        reveal: { found: { flag: 'JEWEL_SWORD_ROOM_STEPS', bit: 1 } },
    },
    {
        id: 'entrance-jewel-room',
        label: 'Hidden passage',
        context: 'Opened by breaking both sides of the rock above, then touching its left side as a wolf and its right side as a bat.',
        kind: 'hiddenWay',
        /* `e_jewel_sword_puzzle.h` */
        entityId: 0x26,
        code: 'EntityJewelSwordDoor',
        doneBy: { flag: 'JEWEL_SWORD_ROOM_OPEN' },
        reveal: { found: { flag: 'JEWEL_SWORD_ROOM_OPEN' } },
    },
    {
        id: 'entrance-loose-stair',
        label: 'Breakable step',
        context: 'Hit it until it breaks: there’s food inside.',
        kind: 'hiddenWay',
        /* `e_stairway.h` */
        entityId: 0x4b,
        code: 'EntityStairwayPiece',
        doneBy: { flag: 'DEATH_STAIRWAY_BROKEN' },
        reveal: { found: { flag: 'DEATH_STAIRWAY_BROKEN' } },
    },
]);

const NZ0_SWITCHES = zoneSwitches('alchemy-laboratory', 'NZ0', [
    {
        id: 'alchemy-cannon-lever',
        label: 'Lever: fires the cannon',
        context: 'Hit it from the right: the cannon blows open the wall on the left for good.',
        kind: 'switch',
        /* `e_cannon.c`: the lever fires it, and its shot sets the flag at the wall */
        entityId: 0x1c,
        code: 'EntityCannonLever',
        doneBy: { flag: 'NZ0_CANNON_WALL_SHORTCUT' },
        setBy: 'EntityCannonShot',
        reveal: 'seen',
    },
    {
        id: 'alchemy-breakable-wall',
        label: 'Breakable wall',
        context: 'Three hits break it.',
        kind: 'hiddenWay',
        /* `e_left_secret_room_wall.c` */
        entityId: 0x17,
        code: 'EntityLeftSecretRoomWall',
        doneBy: { flag: 'NZ0_SECRET_WALL_OPEN' },
        reveal: { found: { flag: 'NZ0_SECRET_WALL_OPEN' } },
    },
    {
        id: 'alchemy-breakable-floor',
        label: 'Breakable floor',
        context: 'Three hits break it.',
        kind: 'hiddenWay',
        /* `e_left_secret_room_wall.c` */
        entityId: 0x18,
        code: 'EntityBottomSecretRoomFloor',
        doneBy: { flag: 'NZ0_SECRET_FLOOR_OPEN' },
        reveal: { found: { flag: 'NZ0_SECRET_FLOOR_OPEN' } },
    },
    {
        id: 'alchemy-spike-button',
        label: 'Floor button: moves the spikes',
        context: 'Step on it to lower the spikes beside it. Stepping on it again raises them.',
        kind: 'switch',
        /* `e_nz0_room2.c`: each press flips the spikes next to it; no castle flag */
        entityId: 0x24,
        code: 'EntityFloorButton',
        places: 2,
        reveal: 'seen',
    },
    {
        id: 'alchemy-box-button',
        label: 'Floor button: moves one set of spikes',
        context: 'Each of the two buttons raises or lowers its own spikes. The box between them can be pushed across.',
        kind: 'switch',
        /* `e_puzzle.c`: each press flips its own spikes; no castle flag */
        entityId: 0x19,
        code: 'BoxPuzzleFloorButton',
        places: 2,
        reveal: 'seen',
    },
    {
        id: 'alchemy-lift-button',
        label: 'Button: raises the lift',
        context: 'The lift goes up only while something stands on it: the skeleton that paces here will do.',
        kind: 'switch',
        /* `e_elevator2.c`: held down by its blood skeleton; no castle flag */
        entityId: 0x20,
        code: 'EntityBloodSkeleElevButton',
        reveal: 'seen',
    },
    {
        id: 'alchemy-skeleton-lift',
        label: 'Lift',
        context: 'Rises while the button below it is held down, and sinks when it’s let go.',
        kind: 'elevator',
        /* `e_elevator2.c` */
        entityId: 0x21,
        code: 'EntityElevator2',
        reveal: 'seen',
        seenWith: ['alchemy-lift-button'],
    },
    {
        id: 'alchemy-elevator',
        label: 'Elevator',
        context: 'Stand on it and press Up or Down. If it isn’t here, press the button beside the shaft to call it.',
        kind: 'elevator',
        /* `e_elevator.c`: one place at each of its three stops, `func_801B6DE4` the buttons */
        entityId: 0x47,
        code: 'EntityElevator',
        places: 3,
        reveal: 'seen',
    },
]);

const NO0_SWITCHES = zoneSwitches('marble-gallery', 'NO0', [
    {
        id: 'marble-floor-switch',
        label: 'Floor switch: opens the hatches down',
        context: 'Stand on it: two hatches in the floors nearby open for good.',
        kind: 'switch',
        /* `42A34.c` */
        entityId: 0x2c,
        code: 'func_us_801C2CD8',
        doneBy: { flag: 'NO4_OPEN' },
        reveal: 'seen',
        seenWith: ['marble-floor-hatch'],
    },
    {
        id: 'marble-floor-hatch',
        label: 'Hatch in the floor',
        context: 'Opens with a floor switch in the room behind the blue door.',
        kind: 'gate',
        /* `42A34.c`: reads the flag the switch sets */
        entityId: 0x2d,
        code: 'func_us_801C2E7C',
        places: 2,
        doneBy: { flag: 'NO4_OPEN' },
        setBy: 'func_us_801C2CD8',
        reveal: 'seen',
    },
    {
        id: 'marble-clock-statues',
        label: 'Clock statues',
        context: 'They block a way out on each side, high up. One slides open while the minutes of your play time are even; the other while a Stopwatch runs.',
        kind: 'gate',
        /* `clock_room.c`: makes both statues, each to one side of it; no castle flag */
        entityId: 0x19,
        code: 'EntityClockRoomController',
        reveal: 'seen',
    },
    {
        id: 'marble-clock-lift',
        label: 'Lift',
        context: 'Under the clock room, whose floor opens when you wear the gold and silver rings. Stand in the middle and press Down.',
        kind: 'elevator',
        /* `e_elevator.c` */
        entityId: 0x28,
        code: 'func_us_801C2184',
        reveal: { found: { flag: 'CEN_OPEN' } },
    },
]);

const NO1_SWITCHES = zoneSwitches('outer-wall', 'NO1', [
    {
        id: 'outer-wall-lever',
        label: 'Lever: starts the elevator',
        context: 'Above the elevator’s highest stop and to its left, high among the gears of the tall room. Hit it until it clicks over.',
        kind: 'switch',
        /* `unk_39184.c`: each hit turns it, and past upright it sets the flag */
        entityId: 0x33,
        code: 'func_us_801B9BE4',
        doneBy: { flag: 'NO1_ELEVATOR_ACTIVATED' },
        reveal: 'seen',
        seenWith: ['outer-wall-elevator'],
    },
    {
        id: 'outer-wall-elevator',
        label: 'Elevator',
        context: 'Stands still until the lever at the top of this tall room is hit. Then wait at its door for it, step in and press Up or Down.',
        kind: 'elevator',
        /* `unk_3B5E0.c`: the door at each stop, which calls the lift once the lever’s flag is set */
        entityId: 0x2b,
        code: 'func_us_801BB984',
        places: 3,
        reveal: 'seen',
    },
    {
        id: 'outer-wall-breakable-wall',
        label: 'Breakable wall',
        context: 'Hit it until it gives way: there’s food inside, and the floor behind it is a lift.',
        kind: 'hiddenWay',
        /* `e_secrets.c` */
        entityId: 0x24,
        code: 'func_us_801BE880',
        doneBy: { flag: 'NO1_SECRET_WALL_BROKEN' },
        reveal: { found: { flag: 'NO1_SECRET_WALL_BROKEN' } },
    },
    {
        id: 'outer-wall-hidden-lift',
        label: 'Hidden lift',
        context: 'Stand still on the floor inside the broken wall, in your own form, for about twenty seconds: it goes down.',
        kind: 'hiddenWay',
        /* `e_secrets.c`: params 0 is its upper end, which waits 0x400 frames; 1 the room below’s */
        entityId: 0x35,
        code: 'func_us_801BF3F4',
        params: 0,
        reveal: { found: { flag: 'NO1_SECRET_WALL_BROKEN' } },
    },
]);

const LIB_SWITCHES = zoneSwitches('long-library', 'LIB', [
    {
        id: 'library-turning-bookcase',
        label: 'Turning bookcase',
        context: 'Keep walking into it and it swings round to let you past.',
        kind: 'hiddenWay',
        /* `first_c_file.c`: four layers, params 0 the front one, which leaning on it sets the flag */
        entityId: 0x1a,
        code: 'func_us_801AE8E8',
        params: 0,
        doneBy: { flag: 'LIB_BOOKSHELF_SECRET' },
        reveal: { found: { flag: 'LIB_BOOKSHELF_SECRET' } },
    },
]);

const NO2_SWITCHES = zoneSwitches('olroxs-quarters', 'NO2', [
    {
        id: 'olrox-breakable-wall',
        label: 'Breakable wall',
        context: 'Three hits break it.',
        kind: 'hiddenWay',
        /* `e_secrets_no2.h`: bit 0 broken, bit 1 its rubble settled */
        entityId: 0x24,
        code: 'EntitySecretWall',
        doneBy: { flag: 'NO2_SECRET_WALL_OPEN', bit: 0 },
        reveal: { found: { flag: 'NO2_SECRET_WALL_OPEN', bit: 0 } },
    },
    {
        id: 'olrox-breakable-ceiling',
        label: 'Breakable ceiling',
        context: 'Hit it until it gives way.',
        kind: 'hiddenWay',
        /* `e_secrets_no2.h` */
        entityId: 0x25,
        code: 'EntitySecretCeiling',
        doneBy: { flag: 'NO2_SECRET_CEILING_OPEN' },
        reveal: { found: { flag: 'NO2_SECRET_CEILING_OPEN' } },
    },
]);

const DAI_SWITCHES = zoneSwitches('royal-chapel', 'DAI', [
    {
        id: 'chapel-statue',
        label: 'Statue on a block: closes the way',
        context: 'Break the statue from its right side: the block under it slides aside for good.',
        kind: 'gate',
        /* `e_dai_no2_shortcut.h`: the statue can’t be hit by a player on the left of it */
        entityId: 0x19,
        code: 'EntityBlock',
        doneBy: { flag: 'NO2_TO_DAI_SHORTCUT' },
        reveal: 'seen',
    },
]);

const ARE_SWITCHES = zoneSwitches('colosseum', 'ARE', [
    {
        id: 'colosseum-gate-switch',
        label: 'Floor switch: opens the gate beside it',
        context: 'Stand on it: the gate stays open.',
        kind: 'switch',
        /* `e_cavern_door.c` */
        entityId: 0x18,
        code: 'EntityCavernDoorSwitch',
        doneBy: { flag: 'ARE_TO_DAI_SHORTCUT' },
        reveal: 'seen',
    },
    {
        id: 'colosseum-elevator-switch',
        label: 'Floor switch: starts the elevator',
        context: 'Beside the elevator’s top stop. Stand on it: the bars open and the elevator runs.',
        kind: 'switch',
        /* `e_elevator.c` */
        entityId: 0x1b,
        code: 'EntityElevatorSwitch',
        doneBy: { flag: 'ARE_ELEVATOR_ACTIVATED' },
        reveal: 'seen',
        seenWith: ['colosseum-elevator'],
    },
    {
        id: 'colosseum-elevator',
        label: 'Elevator',
        context: 'Stands still until the floor switch beside its top stop is pressed. Then step on and press Up or Down, or wait beside it and it comes.',
        kind: 'elevator',
        /* `e_elevator.c`: one place at each of its three stops */
        entityId: 0x1a,
        code: 'EntityElevator',
        places: 3,
        reveal: 'seen',
    },
    {
        id: 'colosseum-breakable-ceiling',
        label: 'Breakable ceiling',
        context: 'Three hits break it.',
        kind: 'hiddenWay',
        /* `e_secrets.c` */
        entityId: 0x1e,
        code: 'EntityBreakableCeilingSecret',
        doneBy: { flag: 'ARE_SECRET_CEILING_OPEN' },
        reveal: { found: { flag: 'ARE_SECRET_CEILING_OPEN' } },
    },
]);

const TOP_SWITCHES = zoneSwitches('castle-keep', 'TOP', [
    {
        id: 'keep-breakable-wall-upper',
        label: 'Breakable wall',
        context: 'Three hits break it: there’s an item inside.',
        kind: 'hiddenWay',
        /* `e_breakable_wall.c` */
        entityId: 0x1b,
        code: 'EntityBreakableWall',
        params: 0,
        doneBy: { flag: 'TOP_SECRET_WALL_1_BROKEN' },
        reveal: { found: { flag: 'TOP_SECRET_WALL_1_BROKEN' } },
    },
    {
        id: 'keep-breakable-wall-lower',
        label: 'Breakable wall',
        context: 'Three hits break it: there’s an item inside.',
        kind: 'hiddenWay',
        /* `e_breakable_wall.c` */
        entityId: 0x1b,
        code: 'EntityBreakableWall',
        params: 1,
        doneBy: { flag: 'TOP_SECRET_WALL_2_BROKEN' },
        reveal: { found: { flag: 'TOP_SECRET_WALL_2_BROKEN' } },
    },
    {
        id: 'keep-stair-switch',
        label: 'Switch in the wall: lowers the stairs',
        context: 'Hit it once to bare it, and again to press it.',
        kind: 'hiddenWay',
        /* `e_secret_stairs.c`: set in a wall that looks whole */
        entityId: 0x17,
        code: 'EntityStairSwitch',
        doneBy: { flag: 'TOP_SECRET_STAIRS' },
        reveal: { found: { flag: 'TOP_SECRET_STAIRS' } },
    },
    {
        id: 'keep-lift',
        label: 'Lift',
        context: 'Stand on it and it carries you up or down the shaft.',
        kind: 'elevator',
        /* `e_elevator.c` */
        entityId: 0x20,
        code: 'func_us_801AABA4',
        placedByCode: true,
        reveal: 'seen',
    },
    {
        id: 'keep-small-lift',
        label: 'Lift',
        context: 'Goes up and down by itself.',
        kind: 'elevator',
        /* `e_elevator.c`: two side by side */
        entityId: 0x1c,
        code: 'EntityTriangleElevator',
        places: 2,
        reveal: 'seen',
    },
]);

const NZ1_SWITCHES = zoneSwitches('clock-tower', 'NZ1', [
    {
        id: 'tower-breakable-wall-lower',
        label: 'Breakable wall',
        context: 'Three hits break it.',
        kind: 'hiddenWay',
        /* `e_secrets.c` */
        entityId: 0x22,
        code: 'EntityBreakableWall',
        params: 0,
        doneBy: { flag: 'NZ1_LOWER_WALL_OPEN' },
        reveal: { found: { flag: 'NZ1_LOWER_WALL_OPEN' } },
    },
    {
        id: 'tower-breakable-wall-upper',
        label: 'Breakable wall',
        context: 'Three hits break it.',
        kind: 'hiddenWay',
        /* `e_secrets.c` */
        entityId: 0x22,
        code: 'EntityBreakableWall',
        params: 1,
        doneBy: { flag: 'NZ1_UPPER_WALL_OPEN' },
        reveal: { found: { flag: 'NZ1_UPPER_WALL_OPEN' } },
    },
    {
        id: 'tower-wall-item-0',
        label: 'Breakable wall',
        context: 'One hit breaks it: there’s an item inside.',
        kind: 'hiddenWay',
        /* `e_secrets.c`: its params name its bit */
        entityId: 0x25,
        code: 'EntityBreakableWallPartial',
        params: 0,
        doneBy: { flag: 'NZ1_STATUE_ROOM_BREAKABLE_WALLS', bit: 0 },
        reveal: { found: { flag: 'NZ1_STATUE_ROOM_BREAKABLE_WALLS', bit: 0 } },
    },
    {
        id: 'tower-wall-item-1',
        label: 'Breakable wall',
        context: 'One hit breaks it: there’s an item inside.',
        kind: 'hiddenWay',
        /* `e_secrets.c`: its params name its bit */
        entityId: 0x25,
        code: 'EntityBreakableWallPartial',
        params: 1,
        doneBy: { flag: 'NZ1_STATUE_ROOM_BREAKABLE_WALLS', bit: 1 },
        reveal: { found: { flag: 'NZ1_STATUE_ROOM_BREAKABLE_WALLS', bit: 1 } },
    },
    {
        id: 'tower-wall-item-2',
        label: 'Breakable wall',
        context: 'One hit breaks it: there’s an item inside.',
        kind: 'hiddenWay',
        /* `e_secrets.c`: its params name its bit */
        entityId: 0x25,
        code: 'EntityBreakableWallPartial',
        params: 2,
        doneBy: { flag: 'NZ1_STATUE_ROOM_BREAKABLE_WALLS', bit: 2 },
        reveal: { found: { flag: 'NZ1_STATUE_ROOM_BREAKABLE_WALLS', bit: 2 } },
    },
    {
        id: 'tower-wall-item-3',
        label: 'Breakable wall',
        context: 'One hit breaks it: there’s an item inside.',
        kind: 'hiddenWay',
        /* `e_secrets.c`: its params name its bit */
        entityId: 0x25,
        code: 'EntityBreakableWallPartial',
        params: 3,
        doneBy: { flag: 'NZ1_STATUE_ROOM_BREAKABLE_WALLS', bit: 3 },
        reveal: { found: { flag: 'NZ1_STATUE_ROOM_BREAKABLE_WALLS', bit: 3 } },
    },
    {
        id: 'tower-wall-gear',
        label: 'Gear in the wall',
        context: 'Hit it and it turns a notch: it clicks when it’s set right and clangs when it isn’t. There are four, two in each of these shafts.',
        kind: 'switch',
        /* `e_gear_puzzle.c`: no castle flag */
        entityId: 0x1e,
        code: 'EntityWallGear',
        places: 4,
        reveal: 'seen',
    },
    {
        id: 'tower-gear-door',
        label: 'Hidden door',
        context: 'Slides open once all four gears in the walls of these shafts have clicked into place.',
        kind: 'hiddenWay',
        /* `e_gear_puzzle.c`: no castle flag, so the room behind it says it was found */
        entityId: 0x26,
        code: 'EntitySecretAreaDoor',
        reveal: { beyond: 'left' },
    },
]);

const NO4_SWITCHES = zoneSwitches('underground-caverns', 'NO4', [
    {
        id: 'caverns-crate',
        label: 'Crate: push it over the spring',
        context: 'Water trickles in at the left. Shove the crate over the spot to stop it, and this cave floods.',
        kind: 'switch',
        /* `cavern_bg_effects.h`: pushed onto the spring it sets the flag */
        entityId: 0x36,
        code: 'EntityWaterBox',
        placedByCode: true,
        doneBy: { flag: 'NO4_WATER_BLOCKED' },
        reveal: 'seen',
    },
    {
        id: 'caverns-wall-switch',
        label: 'Switch in the left wall',
        context: 'Walk into it and keep pushing left until it clicks. That brings out the ape whose barrel can break the bridge.',
        kind: 'switch',
        /* `first_c_file.c`: pushed in, it sets the flag */
        entityId: 0x5d,
        code: 'func_us_801C5628',
        placedByCode: true,
        doneBy: { flag: 'NO4_SKELETON_APE_AND_BRIDGE' },
        reveal: 'seen',
    },
    {
        id: 'caverns-ferry-gate',
        label: 'Water gate',
        context: 'Rises when the ferryman rows you up to it, and stays open.',
        kind: 'gate',
        /* `e_ferryman.c`: the boat sets the flag as it nears */
        entityId: 0x4e,
        code: 'EntityFerrymanGateController',
        doneBy: { flag: 'FERRYMAN_GATE_OPEN' },
        setBy: 'EntityFerrymanController',
        reveal: 'seen',
    },
    {
        id: 'caverns-breakable-floor',
        label: 'Breakable floor',
        context: 'Three hits break it.',
        kind: 'hiddenWay',
        /* `e_secrets.c` */
        entityId: 0x49,
        code: 'EntityBreakableCrystalFloor',
        doneBy: { flag: 'NO4_SECRET_FLOOR_OPEN' },
        reveal: { found: { flag: 'NO4_SECRET_FLOOR_OPEN' } },
    },
    {
        id: 'caverns-breakable-wall',
        label: 'Breakable wall',
        context: 'Three hits break it.',
        kind: 'hiddenWay',
        /* `e_secrets.c` */
        entityId: 0x51,
        code: 'EntityBreakableWall',
        doneBy: { flag: 'NO4_SECRET_WALL_OPEN' },
        reveal: { found: { flag: 'NO4_SECRET_WALL_OPEN' } },
    },
]);

const CHI_SWITCHES = zoneSwitches('abandoned-mine', 'CHI', [
    {
        id: 'mine-demon-switch',
        label: 'Small switch on the wall',
        context: 'Your own attacks don’t press it: one of the demon familiars does.',
        kind: 'switch',
        /* `en_demon_switch_wall.c`: only the familiar’s hit (7) counts */
        entityId: 0x17,
        code: 'EntityDemonSwitch',
        doneBy: { flag: 'CHI_DEMON_SWITCH' },
        reveal: 'seen',
    },
    {
        id: 'mine-demon-wall',
        label: 'Hidden way',
        context: 'Opened by the small switch above it.',
        kind: 'hiddenWay',
        /* `en_demon_switch_wall.c`: reads the flag the switch sets */
        entityId: 0x16,
        code: 'EntityDemonSwitchWall',
        doneBy: { flag: 'CHI_DEMON_SWITCH' },
        setBy: 'EntityDemonSwitch',
        reveal: { found: { flag: 'CHI_DEMON_SWITCH' } },
    },
    {
        id: 'mine-breakable-wall',
        label: 'Breakable wall',
        context: 'Hit it until it’s gone: there’s an item inside.',
        kind: 'hiddenWay',
        /* `en_breakable_wall.c` */
        entityId: 0x18,
        code: 'EntityBreakableWall',
        doneBy: { flag: 'CHI_SECRET_WALL_OPEN' },
        reveal: { found: { flag: 'CHI_SECRET_WALL_OPEN' } },
    },
]);

const CAT_SWITCHES = zoneSwitches('catacombs', 'CAT', [
    {
        id: 'catacombs-breakable-wall-left',
        label: 'Breakable wall',
        context: 'Break its upper and lower halves.',
        kind: 'hiddenWay',
        /* `e_secrets.c` */
        entityId: 0x24,
        code: 'EntitySecretWallLeft',
        doneBy: { flag: 'CAT_LEFT_SECRET_WALL_OPEN' },
        reveal: { found: { flag: 'CAT_LEFT_SECRET_WALL_OPEN' } },
    },
    {
        id: 'catacombs-breakable-wall-right',
        label: 'Breakable wall',
        context: 'Break its upper and lower halves: there’s an item inside.',
        kind: 'hiddenWay',
        /* `e_secrets.c` */
        entityId: 0x25,
        code: 'EntitySecretWall',
        params: 0,
        doneBy: { flag: 'CAT_RIGHT_SECRET_WALL_OPEN' },
        reveal: { found: { flag: 'CAT_RIGHT_SECRET_WALL_OPEN' } },
    },
    {
        id: 'catacombs-breakable-wall-spikes',
        label: 'Breakable wall',
        context: 'Break its upper and lower halves: there’s an item inside.',
        kind: 'hiddenWay',
        /* `e_secrets.c` */
        entityId: 0x25,
        code: 'EntitySecretWall',
        params: 1,
        doneBy: { flag: 'SPIKE_BREAKER_SECRET' },
        reveal: { found: { flag: 'SPIKE_BREAKER_SECRET' } },
    },
    {
        id: 'catacombs-light-switch',
        label: 'Floor switch: lights the dark spike room',
        context: 'Stand on it for a moment: the room stays lit for good.',
        kind: 'switch',
        /* `e_spike_room_light_switch.c` */
        entityId: 0x1b,
        code: 'EntitySpikeRoomLightSwitch',
        doneBy: { flag: 'CAT_SPIKE_ROOM_LIT' },
        reveal: 'seen',
    },
]);

const CEN_SWITCHES = zoneSwitches('center-cube', 'CEN', [
    {
        id: 'center-lift',
        label: 'Lift',
        context: 'Takes you back up to the clock room: press Up at its centre.',
        kind: 'elevator',
        /* `e_elevator.c` */
        entityId: 0x1a,
        code: 'EntityElevatorStationary',
        reveal: 'seen',
    },
]);

export const SOTN_CASTLE_SWITCHES: readonly SotnSwitchSpec[] = [
    ...NP3_SWITCHES,
    ...NZ0_SWITCHES,
    ...NO0_SWITCHES,
    ...NO1_SWITCHES,
    ...LIB_SWITCHES,
    ...NO2_SWITCHES,
    ...DAI_SWITCHES,
    ...ARE_SWITCHES,
    ...TOP_SWITCHES,
    ...NZ1_SWITCHES,
    ...NO4_SWITCHES,
    ...CHI_SWITCHES,
    ...CAT_SWITCHES,
    ...CEN_SWITCHES,
];
