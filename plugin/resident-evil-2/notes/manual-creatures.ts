import type { Re2AtStep, Re2Creature } from './manual-shape.js';
import { CLAIRE, FIRST, LEON, SECOND } from './shape.js';

/* What is met, once it has been, and the fights by where they are: who it is with is told only in the entry itself, and nobody is named. */

export const RE2_CREATURES: readonly Re2Creature[] = [
    {
        id: 'zombies',
        title: 'Zombies',
        summary: 'Slow, and never alone for long.',
        notes: [
            'One you can walk round needn’t be shot. Lead it to one side of the room and go by on the other.',
            'With several, back off to the end of a corridor and let them line up.',
            'They are heard before they are seen: a moan with nobody in view means one is just out of it.',
        ],
        kinds: [0x10, 0x12, 0x13, 0x1f],
        metIn: [],
    },
    { id: 'dogs', title: 'Dogs', summary: 'Fast, and they jump.', notes: ['Running from them seldom works. Put your back to a wall, wait for one to land, and shoot as it does.', 'Few bullets stop them. A weapon that spreads is best.'], kinds: [0x20], metIn: ['20f', '211', '21a'] },
    { id: 'crows', title: 'Crows', summary: 'They sit still until you stir them up.', notes: ['Each does little harm. Run straight to the door and leave them be.'], kinds: [0x21], metIn: ['109'] },
    {
        id: 'skinless',
        title: 'Lickers',
        summary: 'They can’t see, and they hear very well.',
        notes: [
            'Walk, don’t run, and one that hasn’t noticed you may stay where it is.',
            'Look for them on ceilings. Their tongue reaches far, and their leap takes a great deal off you.',
            'When you must fight, use the strongest thing you can spare. Acid Rounds and shotgun shells do well.',
            'In the laboratory there is a darker kind, and it takes more.',
        ],
        kinds: [0x22, 0x24],
        metIn: ['201', '204', '10a', '10b', '110'],
    },
    { id: 'spiders', title: 'Spiders', summary: 'Large, and poisonous.', notes: ['These big sewer spiders climb walls and ceilings, and they can poison you, which a Blue Herb cures. Killing them gets you nothing, so leave them if you can.'], kinds: [0x25], metIn: ['302', '405', '407'] },
    { id: 'plants', title: 'Walking plants', summary: 'They whip at you, and spit.', notes: ['They burn: flames finish one in a moment. Without any, keep away from the arms and run round it.', 'What they spit from a way off is poison, so close in or keep right out of its reach.'], kinds: [0x2e, 0x39], metIn: ['60b', '60e', '610'] },
    {
        id: 'pursuer',
        title: 'The big man in the coat',
        summary: 'He follows you, and won’t stay down.',
        notes: ['You needn’t fight him. In most rooms you can run round him as his arm goes back, and out by the door.', 'If you do knock him over, search him: he carries bullets.'],
        kinds: [0x2a],
        metIn: ['109', '10c', '10d', '20c', '20d'],
        stories: SECOND,
    },
];

export const RE2_FIGHTS: readonly Re2AtStep[] = [
    {
        id: 'plug_door_a',
        title: 'Fight: at the plug door',
        summary: 'There is room to go round it.',
        from: ['step_last_plug'],
        stories: ['leon-a'],
        notes: ['Something large and slow that keeps coughing up small ones. Leave the small ones, stay at the far end from the large one and fire the strongest thing you have.', 'When it comes too near, run round it to the other end and begin again.'],
    },
    {
        id: 'plug_door_b',
        title: 'Fight: at the plug door',
        summary: 'There is room to go round it.',
        from: ['step_last_plug'],
        stories: ['leon-b'],
        notes: ['A big man with a pipe through one arm. His swing covers only the side the pipe is on, so stay on the other.', 'He gets up from what looks like the end. Go on until he leaves.'],
    },
    {
        id: 'platform_a',
        title: 'Fight: under the chief’s office',
        summary: 'Mind the edge.',
        from: ['step_below_chief'],
        stories: ['claire-a'],
        notes: ['Something large and slow that keeps coughing up small ones. Acid Rounds are best for it. Leave the small ones, and don’t let them pen you in at the edge.'],
    },
    {
        id: 'platform_b',
        title: 'Fight: under the chief’s office',
        summary: 'Mind the edge.',
        from: ['step_below_chief'],
        stories: ['claire-b'],
        notes: ['A big man with a pipe through one arm. His swing covers only the side the pipe is on, so stay on the other.', 'He gets up from what looks like the end. Go on until he leaves.'],
    },
    {
        id: 'dump',
        title: 'Fight: the long tunnel to the dump',
        summary: 'Keep your bullets for later.',
        from: ['step_dump'],
        notes: ['An animal that fills the whole tunnel. Don’t shoot it. Back away to the canister on the wall, knock it loose, and fire at it once it is in the creature’s mouth.'],
    },
    {
        id: 'big_lift',
        title: 'Fight: on the big lift',
        summary: 'Keep your distance.',
        from: ['step_ride'],
        notes: ['One with a claw for an arm. Keep the length of the platform between you. When the claw goes up, don’t stand and shoot: step back out of its reach.', 'Outside there is room to go round it, and in the cabin there is none.'],
    },
    { id: 'last_a', title: 'Fight: the last lift of story A', summary: 'It comes in two halves.', from: ['step_escape'], stories: FIRST, notes: ['It changes half-way: first it walks, with four arms, and then it leaps about on all fours. Use what is strong while it is slow, and what is quick to aim after that.'] },
    { id: 'power_room_b', title: 'Fight: the power room by the train', summary: 'Be ready to run.', from: ['step_train_power'], stories: SECOND, notes: ['You can’t win with what you carry, so don’t try to: keep running, and turn just before it reaches you.', 'After a while somebody throws you a better weapon. Pick it up, get well away, and fire when it stands still.'] },
    { id: 'last_b', title: 'Fight: on the train', summary: 'Bring the strongest thing you have.', from: ['step_last'], stories: SECOND, notes: ['It fills the carriage and comes slowly on. Shoot from the far end, and go for the mouth when it opens.'] },
];

export const RE2_PUZZLES: readonly Re2AtStep[] = [
    { id: 'safe', title: 'The safe in the east office', summary: 'Four numbers. It has bullets in it, and the station’s map.', from: ['step_valve_a', 'step_valve_b'], notes: ['A notice in the room south of the west office ends with the number.', 'It is 2236.'] },
    { id: 'busts', title: 'The two busts on 2F', summary: 'They stand on marked squares.', from: ['step_statues'], notes: ['What matters is which way they look, and it is the red stone they should look at.', 'Push each round to the square on its own side of the middle figure.'] },
    { id: 'burners', title: 'The three numbered burners', summary: 'Light them out of order and they all go out.', from: ['step_cogwheel'], notes: ['Light the middle one below the picture first. The three others each have a number, and the picture’s name tells which cards the numbers are.', 'Queen, King, Jack: 12, then 13, then 11.'] },
    { id: 'pit', title: 'The crates and the pit', summary: 'You need a way across at the height of the edge.', from: ['step_club_key'], notes: ['Crates float. It is before the water comes in that they have to be in their places.', 'Push all three into the lower part, in one line from edge to edge, and then use the switch.'] },
    { id: 'plugs', title: 'The door with four sockets', summary: 'Which plug goes where.', from: ['step_three_plugs'], stories: LEON, notes: ['Each socket is marked with its own chess piece, and the wrong one won’t go in.'] },
    { id: 'picture', title: 'The picture in the chief’s office', summary: 'Three empty places behind it.', from: ['step_stones'], stories: CLAIRE, notes: ['Each place has its own animal, so a stone fits only one. The blue one has to be whole first.'] },
    { id: 'print', title: 'The door that wants two people', summary: 'A room of weapons in the laboratory, for the second story.', from: ['step_fuse_case'], notes: ['It opens for two fingerprints, and one person has only one kind.', 'So it takes both stories. In each, sign on at the computer in the room behind the culture machine’s, on B5. The name is GUEST, and there is no password.'] },
];
