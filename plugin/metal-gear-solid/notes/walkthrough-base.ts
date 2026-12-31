import type { MgsChapter } from './shape.js';

/* The second disc. */
export const BASE_CHAPTERS: readonly MgsChapter[] = [
    {
        id: 'chapter_below',
        title: 'Down through the works',
        steps: [
            {
                id: 'step_furnace',
                title: 'Edge past the furnace',
                text: 'Press your back to the west wall and sidle along the ledge. Duck when the arm of the crane comes by: it knocks you into the metal. The way on is down the stairs, through the door in the north-east.',
                at: 'blast_furnace',
            },
            {
                id: 'step_cargo',
                title: 'Start the first cargo lift',
                text: 'Guards jump on as it moves. Throw them over the side.',
                at: 'cargo_lift',
            },
            {
                id: 'step_second_lift',
                title: 'Ride the second cargo lift to the bottom',
                text: 'Between the two lifts there is a gun camera, and mines on the south side. Collect Nikita ammo and C4 at the bottom before you open the door.',
                at: 'cargo_lift',
            },
            {
                id: 'step_raven',
                title: 'Win the fight in the cold store',
                text: 'Never stand in front of him. Your Rations freeze in here after a while, so eat early.',
                at: 'warehouse',
                fight: {
                    name: 'Vulcan Raven',
                    tip: 'He sees far to the front and not at all behind. Steer Nikita missiles round the crates into his back, or leave a Claymore or C4 where he is about to walk. The radar tells you which way that is.',
                },
            },
            {
                id: 'step_north',
                title: 'Get through the hall behind the cold store',
                text: 'Two parts of the floor drop away, so run. Then throw a Chaff grenade: there are gun cameras all along the bridge.',
                at: 'warehouse_north',
            },
            {
                id: 'step_climb',
                title: 'Climb to the control room',
                text: 'Ladders on the east side go up beside the machine. From the topmost walk, go round by the north to the stairs on the west.',
                at: 'underground_base',
            },
        ],
    },
    {
        id: 'chapter_keys',
        title: 'One key, three times',
        steps: [
            {
                id: 'step_key',
                title: 'Get the PAL key back',
                text: 'Lose the guards, then go down to the water on the lowest floor. Thermal goggles show what lies in it. The water hurts, so don’t linger, and throw a Time bomb away if you pick one up. If a rat has the key, leave a Claymore or C4 on its round.',
                at: 'underground_base',
                spot: 'the lowest floor',
            },
            {
                id: 'step_key_plain',
                title: 'Use the key as it is',
                text: 'Hold it in your hand at the left terminal. Its color has to be the terminal’s. A Chaff grenade keeps the gun cameras still.',
                at: 'underground_base',
                spot: 'the control room',
            },
            { id: 'step_key_chill', title: 'Take the key somewhere cold', text: 'The metal changes shape, and color, with the cold. Wait there until it’s blue.', at: 'warehouse' },
            { id: 'step_key_cold', title: 'Use the cold key', text: 'The middle terminal takes it, while it’s still blue.', at: 'underground_base', spot: 'the control room' },
            { id: 'step_key_heat', title: 'Take the key somewhere hot', text: 'Ride both cargo lifts up again and wait in the Blast Furnace until it’s red.', at: 'blast_furnace' },
            { id: 'step_key_hot', title: 'Use the hot key', text: 'The right terminal is the last.', at: 'underground_base', spot: 'the control room' },
            {
                id: 'step_gas',
                title: 'Get out of the control room',
                text: 'Put on the Gas mask, then call Otacon on the Codec. He needs a little while for the door.',
                at: 'underground_base',
                spot: 'the control room',
            },
        ],
    },
    {
        id: 'chapter_end',
        title: 'To the end',
        steps: [
            { id: 'step_follow', title: 'Go after him', text: 'Fill up on Rations and Stinger missiles on the way down to the machine. There is no way back.', at: 'underground_base' },
            {
                id: 'step_rex',
                title: 'Destroy the machine',
                text: 'Only the Stinger does anything to it. You fight it twice, without a rest between.',
                at: 'supply_route',
                fight: {
                    name: 'Metal Gear REX',
                    tip: 'First aim for the round radar on its left shoulder. Chaff grenades spoil its missiles. When it stands over you, run between its legs and shoot again from behind, but never stay near its feet. In the second half the cockpit is open, and that is the target.',
                },
            },
            {
                id: 'step_liquid',
                title: 'Win the fight with bare hands',
                text: 'You have about three minutes. Keep away from the edge.',
                fight: {
                    name: 'Liquid Snake',
                    tip: 'Two punches, then step back before the kick, or he catches you. When he is nearly beaten he lowers his head and charges: step aside and hit him as he stops. The last blow has to be one that sends him over the edge.',
                },
            },
            {
                id: 'step_escape',
                title: 'Drive out',
                text: 'Get to the car, and blow up the barrels to clear guards and gates out of the way. On the road, hold Square to fire at whoever follows.',
                at: 'escape_route',
            },
        ],
    },
];
