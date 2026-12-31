import { ALL, ARRANGE, been, PLAIN, took, undid, type Re1Chapter } from './shape.js';

/* The garden and the guardhouse, up to the key that opens the rest of the mansion. */

export const COURTYARD_CHAPTERS: readonly Re1Chapter[] = [
    {
        id: 'chapter_garden',
        title: 'Out through the garden',
        steps: [
            {
                id: 'step_pool', title: 'Let the water out of the pool', place: '1F, the pool in the garden', area: 'courtyard', room: '301', stories: ALL, done: [been('302')],
                text: 'Go in by the garden’s north gate. The crank fits the square hole. Climb down, cross the bottom, and don’t stop under the trees on the way to the lift.',
            },
            {
                id: 'step_guardhouse', title: 'Go on to the guardhouse', place: '1F, the way in', area: 'guardhouse', room: '400', stories: ALL, done: [been('400')],
                text: 'It is through the west gate beside the falls. Once inside, cover the hole in the floor with the statue.',
            },
        ],
    },
    {
        id: 'chapter_guardhouse',
        title: 'Rooms with numbers',
        steps: [
            {
                id: 'step_blank_book', title: 'Search room 001', place: '1F, room 001', area: 'guardhouse', room: '401', stories: PLAIN, done: [took(99)],
                text: 'It is the first door on the north side. The red book on the bed has nothing in it, and still you want it.',
            },
            {
                id: 'step_blank_book_bar', title: 'Search the room with the pool table', place: '1F, the room with the pool table', area: 'guardhouse', room: '404', stories: ARRANGE, done: [took(99)],
                text: 'It is the way in’s east door. Look at the ceiling first. The red book has nothing in it, and still you want it.',
            },
            {
                id: 'step_control_room_key', title: 'Pull the plug in room 001', place: '1F, the bathroom of room 001', area: 'guardhouse', room: '402', stories: PLAIN, done: [took(156)],
                text: 'The key is at the bottom of the bath.',
            },
            {
                id: 'step_002_key', title: 'Snatch the key from under the hive', place: '1F, the passage with the hive', area: 'guardhouse', room: '408', stories: ALL, done: [took(72)],
                text: 'It is the south-east door of the long passage. Run to the end, take the key and run out again: they never stop coming.',
            },
            {
                id: 'step_room_002', title: 'Unlock room 002', place: '1F, the long passage', area: 'guardhouse', room: '405', door: 41, stories: ALL, done: [undid(41)],
                text: 'It is the door in the east. There is a report to read on the bed.',
            },
            {
                id: 'step_003_key_sink', title: 'Search the bathroom of room 002', place: '1F, the bathroom of room 002', area: 'guardhouse', room: '407', stories: ARRANGE, done: [took(114)],
                text: 'Room 002 is the long passage’s east door, and the way to this one is through it. The key is in here.',
            },
            {
                id: 'step_hidden_door', title: 'Put the red book on the shelf', place: '1F, room 003', area: 'guardhouse', room: '40a', stories: ARRANGE, done: [been('40c')],
                text: 'Its door is by the hive. Take the report off the shelf, read it, and put the book in the gap. Save before you go through.',
            },
            {
                id: 'step_control_room_key_hearth', title: 'Look in the fireplace', place: '1F, the room behind the shelves', area: 'guardhouse', room: '40c', stories: ARRANGE, done: [took(156)],
                text: 'It is there once the fight is over. Shoot at the middle, and keep out from under what falls.',
            },
            {
                id: 'step_crates', title: 'Bridge the water under room 002', place: 'B1, the flooded passage', area: 'guardhouse', room: '40d', stories: ALL, done: [been('40e')],
                text: 'Slide the shelves in room 002 aside for the ladder. All three crates go into the water, side by side. Pull the last one round by the passage you came from.',
            },
            {
                id: 'step_control_room', title: 'Let the water out of the big tank', place: 'B1, the control room', area: 'guardhouse', room: '40e', door: 43, stories: ALL, done: [undid(43)],
                text: 'Don’t stop on the way: go right, and round to the two doors side by side. The left one is yours. The lever inside empties the tank, and the button near the door frees the door beside this one.',
            },
            {
                id: 'step_003_key', title: 'Search the weapon store', place: 'B1, the weapon store', area: 'guardhouse', room: '410', stories: PLAIN, done: [took(114)],
                text: 'It is the door beside the control room’s, once the button there is pressed. A key is on the shelf with the bullets.',
            },
            {
                id: 'step_red_book', title: 'Put the red book on the shelf', place: '1F, room 003', area: 'guardhouse', room: '40a', stories: PLAIN, done: [been('40c')],
                text: 'Its door is by the hive. Take the report off the shelf, read it, and put the book in the gap. Save before you go through.',
            },
            {
                id: 'step_helmet_key', title: 'Look in the fireplace', place: '1F, the room behind the shelves', area: 'guardhouse', room: '40c', stories: PLAIN, done: [took(88)],
                text: 'It is there once the fight is over. Shoot at the middle, and keep out from under what falls. The key is for doors back in the mansion.',
            },
            {
                id: 'step_helmet_key_store', title: 'Search the weapon store', place: 'B1, the weapon store', area: 'guardhouse', room: '410', stories: ARRANGE, done: [took(88)],
                text: 'It is the door beside the control room’s, once the button there is pressed. The key among the bullets is for doors back in the mansion.',
            },
        ],
    },
];
