import { ALL, ARRANGE, been, PLAIN, took, type Re1Chapter } from './shape.js';

/* The mansion again, and the way under the garden. */

export const BELOW_CHAPTERS: readonly Re1Chapter[] = [
    {
        id: 'chapter_return',
        title: 'Doors with a helmet on them',
        steps: [
            {
                id: 'step_study', title: 'Unlock the study by the garden', place: '1F, the study in the north-east', area: 'mansion', room: '119', stories: PLAIN, done: [took(67)],
                text: 'Its door has a helmet on it. Press the button on the desk for light, and look along the shelf for the book. Turn it round on the status screen to open it.',
            },
            {
                id: 'step_study_disk', title: 'Unlock the study by the garden', place: '1F, the study in the north-east', area: 'mansion', room: '119', stories: ARRANGE, done: [took(77)],
                text: 'Its door has a helmet on it. Press the button on the desk for light, and look along the shelf.',
            },
            {
                id: 'step_piano_upstairs', title: 'Go down where the floor gives way', place: '2F, the room with the piano by the east stairs', area: 'mansion', room: '20c', stories: ALL, done: [been('21a')],
                text: 'Save first, and bring your strongest weapon. The piano starts the fight. When it is over, look at the hole, climb down, and press the button on the stone.',
            },
            {
                id: 'step_kitchen_lift', title: 'Take the kitchen’s lift to the top', place: 'B1, the kitchen', area: 'mansion', room: '21c', stories: ALL, done: [been('213')],
                text: 'It is at the west end of the passages below. The lift goes to a part of 2F with no other way in. The stairs at the kitchen’s far door bring you back to the corridor by the dining room.',
            },
            {
                id: 'step_battery', title: 'Search the closet by the lift', place: '2F, the closet south of the lift', area: 'mansion', room: '219', stories: PLAIN, done: [took(57)],
                text: 'What you take from here runs the second lift in the garden.',
            },
            {
                id: 'step_battery_library', title: 'Search the hidden end of the library', place: '2F, the small room behind the library', area: 'mansion', room: '218', stories: ARRANGE, done: [took(57)],
                text: 'The big library’s last shelves, in the north, can be pushed. What you take from here runs the second lift in the garden.',
            },
            {
                id: 'step_spotlight', title: 'Push the statue into the light', place: '2F, the library’s west room', area: 'mansion', room: '217', stories: PLAIN, waitsFor: ['step_study', 'step_battery'], done: [took(77)],
                text: 'The button on the wall lights the spot where it has to stand. You’ll want the disk much later: put it in the item box.',
            },
            {
                id: 'step_spotlight_book', title: 'Push the statue into the light', place: '2F, the library’s west room', area: 'mansion', room: '217', stories: ARRANGE, waitsFor: ['step_study_disk', 'step_battery_library'], done: [took(67)],
                text: 'The button on the wall lights the spot where it has to stand. Turn the book round on the status screen to open it.',
            },
        ],
    },
    {
        id: 'chapter_underground',
        title: 'Under the garden',
        steps: [
            {
                id: 'step_falls', title: 'Stop the falls and go behind them', place: '1F, the falls', area: 'courtyard', room: '302', stories: ALL, done: [been('307')],
                text: 'Put the battery into the idle lift, ride up, and turn the square crank at the pool once more. With the pool full the falls stop, and a ladder shows.',
            },
            {
                id: 'step_hex_crank', title: 'Search beyond the dark passage', place: 'B1, the end of the dark passage', area: 'courtyard', room: '30a', stories: ALL, done: [took(46)],
                text: 'Go east from the ladder, then through the room with the generator. You’re after a crank with six sides. If you took a flamethrower on the way, hang it back up to come out again.',
            },
            {
                id: 'step_first_boulder', title: 'Turn the wall, and wake the boulder', place: 'B1, the first passage with a boulder', area: 'courtyard', room: '30b', stories: ALL, done: [been('30c')],
                text: 'The crank turns the wall west of the ladder. Walk up to the boulder, then run for the door as it moves. The way on is where it stood.',
            },
            {
                id: 'step_webs', title: 'Cut through the webs', place: 'B1, the room of webs', area: 'courtyard', room: '30c', stories: ALL, done: [been('30d')],
                text: 'Use a strong weapon on what lives here. The knife in the corner is enough for the south door, though a flame does as well.',
            },
            {
                id: 'step_second_boulder', title: 'Get past the second boulder', place: 'B1, the second passage with a boulder', area: 'courtyard', room: '30f', stories: PLAIN, done: [took(251)],
                text: 'If the door won’t open, hang a flamethrower beside it. This time step into the gap in the wall as the boulder comes. A disk and a map are where it stood.',
            },
            {
                id: 'step_second_boulder_book', title: 'Get past the second boulder', place: 'B1, the second passage with a boulder', area: 'courtyard', room: '30f', stories: ARRANGE, done: [took(119)],
                text: 'If the door won’t open, hang a flamethrower beside it. This time step into the gap in the wall as the boulder comes. A book is where it stood: turn it round on the status screen to open it.',
            },
            {
                id: 'step_statue_chamber', title: 'Let the wall push the statue', place: 'B1, the chamber with the statue', area: 'courtyard', room: '306', stories: PLAIN, done: [took(119)],
                text: 'Turn the six-sided hole in the passage until the way in lines up. One of the walls inside moves with the crank. Stand the statue before it, and it’s pushed out for you. Then slide it onto the plate. Open the book on the status screen.',
            },
            {
                id: 'step_statue_chamber_key', title: 'Let the wall push the statue', place: 'B1, the chamber with the statue', area: 'courtyard', room: '306', stories: ARRANGE, done: [took(137)],
                text: 'Turn the six-sided hole in the passage until the way in lines up. One of the walls inside moves with the crank. Stand the statue before it, and it’s pushed out for you. Then slide it onto the plate.',
            },
            {
                id: 'step_fountain', title: 'Put both medals on the fountain', place: '1F, the fountain', area: 'courtyard', room: '305', stories: ALL, waitsFor: ['step_second_boulder', 'step_statue_chamber', 'step_second_boulder_book', 'step_statue_chamber_key'], done: [been('500')],
                text: 'The lift at the end of the second passage comes up beside it. One medal was in each of the two books. The water runs off, and there are stairs under it.',
            },
        ],
    },
];
