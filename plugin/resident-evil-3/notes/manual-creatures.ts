import type { Re3Creature } from './manual-shape.js';

/* What is met, once it has been. */

export const RE3_CREATURES: readonly Re3Creature[] = [
    {
        id: 'zombies',
        title: 'Zombies',
        summary: 'Quicker on their feet than you may remember.',
        notes: [
            'One you can walk round needn’t be shot. Several want the Shotgun, or a barrel, once they stand together.',
            'Some that lie still will get up as you go by. Aim low and see whether your weapon finds them.',
            'What they spit from above or below can’t be dodged, so don’t stand at the foot of stairs.',
        ],
        kinds: [0x10, 0x11, 0x12, 0x13, 0x14, 0x15, 0x16, 0x17, 0x18, 0x19, 0x1a, 0x1b, 0x1c, 0x1d, 0x1e, 0x1f],
        metIn: [],
    },
    { id: 'dogs', title: 'Zombie Dogs', summary: 'Fast, and they jump.', notes: ['A hand gun is enough: each bullet knocks one over. Shoot again as it gets up, before it leaps.', 'In a passage they come one behind the other. In the open they come from two sides, so run on if the door is near.'], kinds: [0x20], metIn: ['109', '200', '201'] },
    { id: 'crows', title: 'Crows', summary: 'More noise than harm.', notes: ['Any weapon brings one down with a single shot. Run on and leave them be.'], kinds: [0x21], metIn: ['207', '303'] },
    {
        id: 'climbers',
        title: 'Drain Deimos and Brain Suckers',
        summary: 'They climb walls, and hold on to you.',
        notes: ['The Shotgun from near by is best for both. When one has hold of you, press everything at once.', 'Brain Suckers spit poison from a distance as well. Stay close to one, or don’t run straight.', 'Blue Herbs lying about mean that something poisonous is near.'],
        kinds: [0x23, 0x28],
        metIn: ['203', '10B'],
    },
    { id: 'worms', title: 'Sliding Worms', summary: 'There is no end of them.', notes: ['Don’t fight them. Run past, and if one clings to you, press everything at once to shake it off.'], kinds: [0x32], metIn: ['410', '504'] },
    { id: 'spiders', title: 'Giant Spiders', summary: 'They are over your head as often as not.', notes: ['Don’t stand under one: that is when it drops poison.', 'Small ones come out of one that bursts. Run over them, or leave the room.'], kinds: [0x25], metIn: ['30A', '308'] },
    { id: 'hunters', title: 'Hunters', summary: 'The more hurt you are, the more dangerous they get.', notes: ['Heal before you are in Caution for long: their leap can take off your head.', 'Keep firing at one so that it can’t come near, and use the charges on the walls. Two at once are too many: go back through the door.'], kinds: [0x22], metIn: ['402', '405', '409'] },
    { id: 'frogs', title: 'Hunter Gamma', summary: 'It lives by water, and can swallow you whole.', notes: ['It takes less than the others do: close up a few shots are enough, and there is nearly always room to run.'], kinds: [0x24], metIn: ['40B', '40E'] },
    {
        id: 'pursuer',
        title: 'The one who follows you',
        summary: 'You needn’t beat him. He comes back all the same.',
        notes: [
            'He runs, and he goes through doors after you. He doesn’t come into the rooms with a typewriter and an item box, but he may be waiting outside.',
            'If you fight, do it where there is room to run round him, and load by hand: he uses the moment when the weapon does it.',
            'In Hard Mode he drops something each time he is beaten. In Easy Mode he has nothing.',
        ],
        kinds: [0x34],
        metIn: ['110'],
    },
];
