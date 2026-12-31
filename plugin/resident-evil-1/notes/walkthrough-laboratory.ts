import { ALL, ARRANGE, been, PLAIN, told, took, type Re1Chapter } from './shape.js';

/* The last part, and the way out. */

export const LABORATORY_CHAPTERS: readonly Re1Chapter[] = [
    {
        id: 'chapter_laboratory',
        title: 'Below the fountain',
        steps: [
            {
                id: 'step_desk_disk', title: 'Search the desk on the stairs’ floor', place: 'B2, the room with the stairs', area: 'laboratory', room: '503', stories: PLAIN, done: [took(176)],
                text: 'Down the ladder, past an item box, and through the south door. The last of the three disks is on the desk in the north-west corner.',
            },
            {
                id: 'step_desk_slides', title: 'Search the desk on the stairs’ floor', place: 'B2, the room with the stairs', area: 'laboratory', room: '503', stories: ARRANGE, done: [took(179)],
                text: 'Down the ladder, past an item box, and through the south door. What is on the desk is for a projector on this floor.',
            },
            {
                id: 'step_letter', title: 'Read the letter in the room with the picture', place: 'B3, the private room with the picture', area: 'laboratory', room: '50a', stories: ALL, done: [took(81)],
                text: 'From the foot of the stairs take the round passage’s west door, to a small lobby. The room is off it, in the south-east. The letter has the names that the computer asks for. The rest is on the picture, in the right light: push the shelves by the desk.',
            },
            {
                id: 'step_computer', title: 'Unlock two doors at the computer', place: 'B3, the small laboratory', area: 'laboratory', room: '506', stories: ALL, done: [been('504')],
                text: 'It is the round passage’s north-east door. Sign on with the two names from the letter, then unlock both floors. The door on B2 wants the word from the picture. Go up through that one.',
            },
            {
                id: 'step_small_lab_disk', title: 'Look round the small laboratory', place: 'B3, the small laboratory', area: 'laboratory', room: '506', stories: ARRANGE, done: [took(251)],
                text: 'One of the three disks is in here with the computer.',
            },
            {
                id: 'step_power_room_key', title: 'Find what the projector room hides', place: 'B2, the room with the projector', area: 'laboratory', room: '504', stories: PLAIN, done: [took(137)],
                text: 'There is a panel in the wall, with a button behind it. What it opens is by the pillar.',
            },
            {
                id: 'step_projector_disk', title: 'Find what the projector room hides', place: 'B2, the room with the projector', area: 'laboratory', room: '504', stories: ARRANGE, done: [took(176)],
                text: 'There is a panel in the wall, with a button behind it. What it opens is by the pillar.',
            },
            {
                id: 'step_first_code', title: 'Get the first code', place: 'B3, the private room behind the unlocked door', area: 'laboratory', room: '509', stories: ALL, done: [took(82)], orDone: [been('50d')],
                text: 'It is the north door of the small lobby. Stay by the door until the room is quiet. One disk goes into the machine.',
            },
            {
                id: 'step_second_code', title: 'Get the second code', place: 'B3, the room beside the lift', area: 'laboratory', room: '507', stories: ALL, done: [took(98)], orDone: [been('50d')],
                text: 'It is west of the lift, through the south-east door of the round passage. Cover both vents with crates before you use the button, then climb through the shaft. The machine is on the other side.',
            },
            {
                id: 'step_third_code', title: 'Get the third code', place: 'B3, the second maze', area: 'laboratory', room: '510', stories: ALL, done: [took(90)], orDone: [been('50d')],
                text: 'The mazes are south of the lift. Switch on the panel in the first one’s south-west corner to open the way. The machine is in the south-east corner of the second. Watch the ceilings.',
            },
            {
                id: 'step_lift_power', title: 'Switch on the power for the lift', place: 'B3, the power room', area: 'laboratory', room: '511', stories: ALL, waitsFor: ['step_first_code', 'step_second_code', 'step_third_code'], done: [told(45)], orDone: [been('513')],
                text: 'It is the south door of the second maze. Use the machine at the east end.',
            },
        ],
    },
    {
        id: 'chapter_way_out',
        title: 'The last stretch',
        steps: [
            {
                id: 'step_lowest_floor', title: 'Take the lift to the lowest floor', place: 'B3, the lift', area: 'laboratory', room: '50c', stories: ALL, done: [been('513')],
                text: 'It needs its power on, from the power room south of the second maze. Save next door first, and bring your strongest weapon and something to heal with. The door with three codes, off the small lobby, can be opened before you go or after.',
            },
            {
                id: 'step_cell', title: 'Open the cell', place: 'B3, the cell behind the three codes', area: 'laboratory', room: '512', stories: ALL, done: [been('512')], orDone: [been('50d')],
                text: 'Give the door in the small lobby its three codes. The cell’s own lock is off once you have been to the lowest floor, or a key found there opens it. The passages have others in them now: run.',
            },
            {
                id: 'step_emergency_way', title: 'Find the way out for an emergency', place: 'B1, the first room under the fountain', area: 'laboratory', room: '501', stories: ALL, done: [been('501')],
                text: 'The locked door by the ladder is open now. Take everything you have to heal with from the item box, and leave a slot free.',
            },
            {
                id: 'step_last_battery', title: 'Give the last lift its battery', place: 'B1, the end of the passage', area: 'laboratory', room: '501', stories: PLAIN, done: [took(69)],
                text: 'It lies at the passage’s far end, near the lift that wants it.',
            },
            {
                id: 'step_last_battery_power', title: 'Fetch the last battery', place: 'B3, the power room', area: 'laboratory', room: '511', stories: ARRANGE, done: [took(69)],
                text: 'It is where you switched on the lift. The last lift, at the end of the emergency passage on B1, won’t move without it.',
            },
            {
                id: 'step_flare', title: 'Show the helicopter where you are', place: 'The heliport', area: 'heliport', room: '303', stories: ALL, done: [took(73)],
                text: 'The crate beside the lift has something to do it with. Use it in the middle.',
            },
            {
                id: 'step_last_fight', title: 'Hold out until you are thrown something', place: 'The heliport', area: 'heliport', room: '303', stories: ALL, done: [], untracked: 'the game ends with it, and nothing is saved',
                text: 'Run in wide circles and keep off the edges. Once it lands, get to it and equip it. Then take your time to aim.',
            },
        ],
    },
];
