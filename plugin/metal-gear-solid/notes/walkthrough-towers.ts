import type { MgsChapter } from './shape.js';

/* The cell, the two towers and the snow behind them, where the first disc ends. */
export const TOWER_CHAPTERS: readonly MgsChapter[] = [
    {
        id: 'chapter_cell',
        title: 'Held in the Medical Room',
        steps: [
            {
                id: 'step_torture',
                title: 'Hold out, or give in',
                text: 'Tap Circle as fast as you can to keep your Life up, or press Select to give in. The choice decides how the story ends. If your Life runs out there is no Continue, only your last save.',
                at: 'medical_room',
            },
            {
                id: 'step_cell',
                title: 'Trick the guard into opening the cell',
                text: 'He has a bad stomach, and when he runs off a friend comes by with a few things. Before the guard is back, lie down and use the Ketchup, or crawl under the bed. He opens the door to look, and you can slip out.',
                at: 'medical_room',
            },
            {
                id: 'step_gear',
                title: 'Take your things back',
                text: 'They are in the red box in the next room, by the table. The gun camera outside the door to the cells is new, so have a Chaff grenade ready.',
                at: 'medical_room',
            },
            {
                id: 'step_bomb',
                title: 'Look through what you were given back',
                text: 'There is a Time bomb among your items, and it’s counting down. Choose it with L2 held and press Circle to throw it away.',
                at: 'medical_room',
            },
            {
                id: 'step_return',
                title: 'Go back to the Underground Passage',
                text: 'Level 6 rooms open to you now, and two on the way are worth it, both in the west of the Storage Building: Body armor on B2, and Medicine on B1 if you have caught a cold.',
                at: 'underground_passage',
            },
        ],
    },
    {
        id: 'chapter_towers',
        title: 'The two towers',
        steps: [
            {
                id: 'step_rope',
                title: 'Take the Rope from the foot of the tower',
                text: 'The alarm goes off as you come in, and nothing stops it. The Rope lies in the first room, before the stairs.',
                at: 'tower_a',
                spot: 'the foot of the tower',
            },
            {
                id: 'step_stairs',
                title: 'Run up the stairs to the roof',
                text: 'Guards follow all the way, and more keep coming, so don’t stand and fight. A Stun grenade behind you wins time. The door halfway up won’t open. At the top is a ladder.',
                at: 'tower_a',
            },
            { id: 'step_dish', title: 'Cross the roof to the dish', text: 'Go out by the door and up to the big dish. The other tower is beyond it.', at: 'tower_a_roof' },
            {
                id: 'step_wall_down',
                title: 'Climb down the outside of the tower',
                text: 'Put the Rope in your hand and walk to the railing. Cross pushes you off the wall, and Down with it lowers you. Swing to the side of the steam, and don’t hang still for long.',
                at: 'tower_a_roof',
            },
            {
                id: 'step_stinger',
                title: 'Cross to the room with the Stinger',
                text: 'Three guards wait at the far end. Shoot them from where you are with the PSG1 or the Nikita before you set out. The room is behind the first door on the other side.',
                at: 'walkway',
            },
            {
                id: 'step_second_roof',
                title: 'Get to the roof of the second tower',
                text: 'Try the lift first. It’s out of order, so take the stairs that go up. A gun camera covers each stretch: throw a Chaff grenade, then climb. There are Stinger missiles at the top.',
                at: 'tower_b',
            },
            {
                id: 'step_hind',
                title: 'Bring the Hind down',
                text: 'The water tank in the middle is your shelter. Keep it between you and the guns.',
                at: 'tower_b_roof',
                fight: {
                    name: 'Liquid Snake, in the Hind',
                    tip: 'The radar shows which side it is on. Aim the Stinger that way and wait for the lock before you fire, even when it hides below the edge. When its missiles come, run to the north side the first time, and behind the tank the second.',
                },
            },
            {
                id: 'step_lift',
                title: 'Ride the lift down',
                text: 'It has been mended. Hold the FA-MAS and put on Thermal goggles before you press the button.',
                at: 'tower_b',
                fight: {
                    name: 'Guards who can’t be seen',
                    tip: 'Four of them are in the lift with you. Thermal goggles show them. Keep your back to a wall, and throw whoever comes near, or use the FA-MAS.',
                },
            },
        ],
    },
    {
        id: 'chapter_snow',
        title: 'Out in the snow',
        steps: [
            {
                id: 'step_out',
                title: 'Go out into the snow',
                text: 'Take the PSG1 ammo from the rooms round the lift first. Two of them have gun cameras.',
                at: 'tower_b',
                spot: 'the foot of the tower',
            },
            {
                id: 'step_wolf_again',
                title: 'Win the duel in the snow',
                text: 'Get behind the rise on the east side before you do anything else.',
                at: 'snowfield',
                fight: {
                    name: 'Sniper Wolf, once more',
                    tip: 'She moves from tree to tree. With the PSG1, wait at the tree she ran behind. Or stay in cover and steer a Nikita missile round the left side, where no slope is in its way. The Stinger hurts her too.',
                },
            },
            {
                id: 'step_furnace_door',
                title: 'Leave by the north-west door',
                text: 'The sheds round the field open to your card and have ammo of every kind. Below the door the game asks for its second disc.',
                at: 'snowfield',
            },
        ],
    },
];
