import type { Re1Creature, Re1Fight } from './manual-shape.js';
import { ALL, been, CHRIS, JILL, took } from './shape.js';

/* What is met, each once a room it is always in has been entered, and the fights by where they are. Nobody is named. */

export const RE1_CREATURES: readonly Re1Creature[] = [
    {
        id: 'zombies', title: 'Zombies', summary: 'Slow, and easily led aside.',
        notes: [
            'Let one come close to the shotgun and one shot can be enough. The Beretta wants five or six.',
            'One lying down may still bite your foot. Shoot low before you walk by.',
        ],
        kinds: [0x00, 0x01, 0x11], metIn: ['104', '101', '107', '111'],
    },
    { id: 'dogs', title: 'Dogs', summary: 'Fast, and seldom alone.', notes: ['Wait for the leap, and shoot as it lands. The shotgun often hits two at once.', 'In the garden, keep running: they can’t follow you through a gate.'], kinds: [0x02], metIn: ['108', '114', '11a', '300'] },
    { id: 'crows', title: 'Crows', summary: 'They sit still until something stirs them up.', notes: ['Don’t shoot near them. If they fly at you, leave by the door and come back.'], kinds: [0x05], metIn: ['117', '212'] },
    { id: 'snakes', title: 'Snakes', summary: 'Small, and poisonous.', notes: ['They drop from the trees. Keep walking and don’t fight them.', 'A blue herb ends the poison, and some grow close by.'], kinds: [0x0a], metIn: ['301', '30d'] },
    { id: 'wasps', title: 'Wasps', summary: 'They never stop coming.', notes: ['Shooting is a waste. Be in and out of their passage before they gather.', 'Their sting is poison too.'], kinds: [0x07], metIn: ['408'] },
    { id: 'spiders', title: 'Big spiders', summary: 'On the ceiling first, then at your feet.', notes: ['Small ones run out of one that dies. Leave the room and they are gone.', 'What they spit is poison. Stay to the side of them.'], kinds: [0x03], metIn: ['404'] },
    {
        id: 'clawed', title: 'Hunters', summary: 'Quick, and they leap for the neck.',
        notes: [
            'When you are weak, one leap is the end of you. Heal before you go through a door.',
            'Aim the shotgun up as it jumps, and step back between shots. Jill’s bazooka is better still.',
            'In a long corridor it is often best to run.',
        ],
        kinds: [0x06], metIn: ['308', '309', '30a', '30b'], passedBy: ['119'],
    },
    { id: 'ceiling', title: 'The ones on the ceiling', summary: 'Look for their shadows on the floor.', notes: ['They reach down for you as you pass beneath, so go round the shadow.', 'They are hard to hit up there. Run, or use your strongest weapon.'], kinds: [0x09], metIn: ['50f', '510'] },
];

export const RE1_FIGHTS: readonly Re1Fight[] = [
    { id: 'attic', title: 'Up under the roof', summary: 'You needn’t win this one.', notes: ['Draw it away from the hole in the far wall, run round its tail, take what you came for, and leave.', 'With enough shots it goes away by itself.', 'If you are poisoned, no herb helps. The cure is in the room under the west stairs of 1F.'], room: '210', from: [been('210')], stories: ALL, kinds: [0x0d] },
    { id: 'greenhouse', title: 'Beside the indoor fountain', summary: 'It isn’t one for bullets.', notes: ['The herbicide goes into the pump beside the door, and what is in the way withers.'], room: '10c', from: [been('10c')], stories: ALL, kinds: [0x0f] },
    { id: 'tank', title: 'The flooded rooms', summary: 'Nothing you have will hurt it.', notes: ['Keep to the wall, run for the control room, and let the water out. Then it can’t follow.'], room: '40e', from: [been('40e')], stories: ALL, kinds: [0x0b] },
    {
        id: 'roots', title: 'Behind the shelves, for Jill', summary: 'It can be made much weaker first.',
        notes: ['Mix V-Jolt in the room with the bottles and pour it on the roots, under the room, before you go in. Puzzles has the mix.', 'Without it, shoot at the middle, and move whenever something white streaks over you.', 'What you came for is in the fireplace.'],
        room: '40c', from: [been('40c')], stories: JILL, kinds: [0x08, 0x0e],
    },
    {
        id: 'roots_chris', title: 'Behind the shelves, for Chris', summary: 'You may get help.',
        notes: ['Shoot at the middle, and move whenever something white streaks over you.', 'If the game has you play someone else for a while, go and mix V-Jolt in the room with the bottles. Puzzles has the mix.', 'What you came for is in the fireplace.'],
        room: '40c', from: [been('40c')], stories: CHRIS, kinds: [0x08, 0x0e],
    },
    { id: 'piano', title: 'The room with the piano', summary: 'This time you have to win.', notes: ['Move off from the fireplace, keep circling it, and shoot when its head turns to you.', 'Bring the shotgun with plenty of shells, or something stronger.'], room: '20c', from: [been('20c')], stories: ALL, kinds: [0x0c, 0x12] },
    { id: 'webs', title: 'The room of webs', summary: 'Go round it, and aim for the body.', notes: ['Fire does well here, and so do Flame Rounds.', 'The webs over the door are cut with the knife from the corner, or burnt.'], room: '30c', from: [been('30c')], stories: ALL, kinds: [0x04, 0x13] },
    { id: 'lowest', title: 'At the very bottom', summary: 'It is slow until it runs.', notes: ['Back away along the room’s long side, shoot, and move before it charges.', 'Keep your strongest rounds for it.'], room: '513', from: [been('513')], stories: ALL, kinds: [0x0c] },
    { id: 'heliport', title: 'The heliport', summary: 'Your own weapons won’t finish it.', notes: ['Run wide circles, and turn the other way after a charge. Heal before the next blow, not after.', 'In time you are thrown a weapon. Only that one does it.'], room: '303', from: [took(73)], stories: ALL, kinds: [0x10] },
];
