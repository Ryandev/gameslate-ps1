import { ALL, ARRANGE, JILL, PLAIN, took, type Re1Chapter } from './shape.js';

/* What the stories go on without: weapons, the maps and the lighter. */

const LIGHTER = {
    title: 'Look in the bedroom upstairs', place: '2F, the bedroom beyond the deer', area: 'mansion', room: '209', done: [took(37)],
    text: 'It is in the west of the room, on the shelf. Light the fireplace by the east stairs with it for the map of 2F, and the candles in the small dining room.',
} as const;
export const DETOURS: readonly Re1Chapter[] = [
    {
        id: 'chapter_detours',
        title: 'If you have the time',
        optional: true,
        steps: [
            {
                id: 'step_first_map', title: 'Climb up to the statue’s pot', place: '1F, the statues’ gallery', area: 'mansion', room: '107', stories: ALL, after: 'step_first_shot', done: [took(145)],
                text: 'It is the hall’s east door. Push the steps up to the statue in the middle: the map of 1F is in what it holds.',
            },
            {
                id: 'step_terrace', title: 'Look out on the terrace', place: '2F, the terrace', area: 'mansion', room: '212', stories: JILL, after: 'step_lockpick', done: [took(6)],
                text: 'Take the south-east door of the hall’s upper floor, then the door to the outside. There is a strong weapon to be had. Leave the birds alone.',
            },
            {
                id: 'step_broken_shotgun', title: 'Take the gun that doesn’t work', place: '1F, the small room by the west stairs', area: 'mansion', room: '102', stories: PLAIN, after: 'step_armor_key', done: [took(48)],
                text: 'The key with armor on it opens the room. Something as heavy as a good shotgun is just what you need.',
            },
            {
                id: 'step_broken_shotgun_store', title: 'Take the gun that doesn’t work', place: '1F, the store under the east stairs', area: 'mansion', room: '118', stories: ARRANGE, after: 'step_first_shot', done: [took(48)],
                text: 'It lies in the corner. Something as heavy as a good shotgun is just what you need.',
            },
            {
                id: 'step_shotgun', title: 'Swap the guns on the wall', place: '1F, the living room in the east', area: 'mansion', room: '116', stories: PLAIN, after: 'step_armor_key', done: [took(0)],
                text: 'The good one is yours for the broken one: put that in its place before you leave. With the wall bare, the ceiling next door comes down on you.',
            },
            {
                id: 'step_shotgun_early', sharesPin: 'step_shotgun', title: 'Swap the guns on the wall', place: '1F, the living room in the east', area: 'mansion', room: '116', stories: ARRANGE, after: 'step_first_shot', done: [took(0)],
                text: 'The good one is yours for the broken one: put that in its place before you leave. With the wall bare, the ceiling next door comes down on you.',
            },
            { ...LIGHTER, id: 'step_lighter', stories: PLAIN, after: 'step_armor_key' },
            { ...LIGHTER, id: 'step_lighter_early', sharesPin: 'step_lighter', stories: ARRANGE, after: 'step_armor_key_terrace' },
            {
                id: 'step_colt_early', title: 'Unlock the small room by the west stairs', place: '1F, the small room by the west stairs', area: 'mansion', room: '102', stories: ARRANGE, after: 'step_armor_key_terrace', done: [took(175)],
                text: 'The key with armor on it opens the room. There is a strong gun in it, with few rounds to be had: save them.',
            },
            {
                id: 'step_deer_head', title: 'Turn off the light among the trophies', place: '2F, the room of trophies by the west stairs', area: 'mansion', room: '215', stories: ALL, after: 'step_piano_upstairs', done: [took(30)],
                text: 'Its door has a helmet on it. In the dark an eye shines over the steps. Push them under it first.',
            },
            {
                id: 'step_red_eye', title: 'Give the tiger its red eye', place: '1F, the room with the tiger’s head', area: 'mansion', room: '10d', stories: PLAIN, after: 'step_piano_upstairs', done: [took(175)],
                text: 'The jewel from the room of trophies fits the empty eye. The head turns the other way, to a strong gun.',
            },
        ],
    },
];
