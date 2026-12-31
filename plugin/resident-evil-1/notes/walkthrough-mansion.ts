import { ALL, ARRANGE, been, CHRIS, JILL, PLAIN, told, took, undid, type Re1Chapter } from './shape.js';

/* The mansion, before the garden. Its Arrange game has the same rooms and doors, with most of the things in other places. */

/** The doors marked with a sword: none of them opens for Jill before she has been given something for locks. */
const OPENED_WITH_IT = [undid(6), undid(9), undid(11)];

export const MANSION_CHAPTERS: readonly Re1Chapter[] = [
    {
        id: 'chapter_mansion',
        title: 'The locked mansion',
        steps: [
            {
                id: 'step_first_shot', title: 'See where the shot came from', place: '1F, the corridor north of the dining room', area: 'mansion', room: '104', stories: ALL, done: [been('104')],
                text: 'It came from beyond the dining room’s other door. Look at the west end of the corridor, then turn straight back.',
            },
            {
                id: 'step_lockpick', title: 'Report what you saw', place: '1F, the main hall', area: 'mansion', room: '106', stories: JILL, done: [told(124)], orDone: OPENED_WITH_IT,
                text: 'Say what you found in the dining room, then look round behind the hall’s stairs and come back. You’re given something for locks.',
            },
            {
                id: 'step_beretta', title: 'Go back to the hall', place: '1F, the main hall', area: 'mansion', room: '106', stories: CHRIS, done: [took(26)],
                text: 'You have only a knife, so don’t fight yet. Someone has left a gun on the hall’s floor.',
            },
            {
                id: 'step_blue_jewel', title: 'Push the statue off the balcony', place: '1F, the dining room', area: 'mansion', room: '105', stories: PLAIN, done: [took(44)],
                text: 'The balcony is over this room, through the west door of the hall’s upper floor. Slide the grey statue along to the gap in the rail and over the edge, then come down for what was in it.',
            },
            {
                id: 'step_sword_key', title: 'Find the room under the west stairs', place: '1F, the room under the west stairs', area: 'mansion', room: '100', stories: ['chris'], done: [took(22)],
                text: 'From the balcony over the dining room go on north, down the stairs and in at the door beneath them. Look on the bed. You can save here too, and leave what you don’t need.',
            },
            {
                id: 'step_armor_key_terrace', title: 'Look out on the terrace', place: '2F, the terrace', area: 'mansion', room: '212', stories: ARRANGE, done: [took(27)],
                text: 'Take the south-east door of the hall’s upper floor, then the door to the outside. A key lies out here. Leave the birds alone and be quick.',
            },
            {
                id: 'step_emblem_suits', title: 'Search the room with the suits of armor', place: '2F, the room of armor', area: 'mansion', room: '205', stories: ARRANGE, done: [took(253)],
                text: 'It is off the passage north-east of the hall’s upper floor. Push a statue over each of the two vents before you touch the button in the floor.',
            },
            {
                id: 'step_sword_key_upstairs', title: 'Search the small dining room', place: '2F, the small dining room in the south-east', area: 'mansion', room: '20f', stories: ['chris-arrange'], done: [took(22)],
                text: 'The way is by the passage with the pillars, where the attic’s door is as well. The key you find here is for the doors marked with a sword.',
            },
            {
                id: 'step_music_notes', title: 'Move the shelf behind the piano', place: '1F, the bar', area: 'mansion', room: '10f', stories: ALL, done: [took(7)],
                text: 'The bar is last in the corridor beyond the dining room, to the east, behind a door marked with a sword. What the shelf hides is for the piano. If you can’t play it, leave it with someone who will practise, and come back later.',
            },
            {
                id: 'step_gold_emblem', title: 'Play the piano, and go in with the plain emblem', place: '1F, the bar', area: 'mansion', room: '10f', stories: PLAIN, done: [took(21)],
                text: 'The plain emblem hangs over the dining room’s fireplace. Take it with you: once the gold one is off the wall the room shuts, and the plain one in its place opens it again.',
            },
            {
                id: 'step_gold_emblem_arrange', sharesPin: 'step_gold_emblem', title: 'Play the piano, and go in with the plain emblem', place: '1F, the bar', area: 'mansion', room: '10f', stories: ARRANGE, done: [took(21)],
                text: 'Bring the emblem from the room of armor. Once the gold one is off the wall the room shuts, and the plain one in its place opens it again.',
            },
            {
                id: 'step_shield_key', title: 'Hang the gold emblem over the fireplace', place: '1F, the dining room', area: 'mansion', room: '105', stories: PLAIN, waitsFor: ['step_blue_jewel'], done: [took(33)],
                text: 'The big clock moves aside. The key behind it is for the attic, so leave it in the item box until you go there.',
            },
            {
                id: 'step_blue_jewel_clock', title: 'Hang the gold emblem over the fireplace', place: '1F, the dining room', area: 'mansion', room: '105', stories: ARRANGE, done: [took(44)],
                text: 'The big clock moves aside. What is behind it is an eye for the tiger’s head.',
            },
            {
                id: 'step_shield_key_tiger', title: 'Give the tiger its blue eye', place: '1F, the room with the tiger’s head', area: 'mansion', room: '10d', stories: ARRANGE, done: [took(33)],
                text: 'It is the middle door of the passage east of the west stairs. The head turns, and what it hid opens the attic.',
            },
        ],
    },
    {
        id: 'chapter_crests',
        title: 'Four hollows in a door',
        steps: [
            {
                id: 'step_star_crest', title: 'Press the pictures in the right order', place: '1F, the gallery with the birds', area: 'mansion', room: '117', stories: PLAIN, done: [took(31)],
                text: 'It is the south-west door of the passage in the north-east of 1F. Go by age, from the cradle up, and end at the big picture. A wrong one stirs the birds: go out, and start again.',
            },
            {
                id: 'step_herbicide', title: 'Look in the store under the east stairs', place: '1F, the store under the east stairs', area: 'mansion', room: '118', stories: PLAIN, done: [took(13)],
                text: 'The bag in the corner is for the greenhouse. An item box is here as well.',
            },
            {
                id: 'step_wind_crest', title: 'Give the tiger its blue eye', place: '1F, the room with the tiger’s head', area: 'mansion', room: '10d', stories: PLAIN, done: [took(174)],
                text: 'It is the middle door of the passage east of the west stairs. The jewel from the broken statue fits, and the head turns. Remember the other eye.',
            },
            {
                id: 'step_armor_key', title: 'Deal with the plant in the greenhouse', place: '1F, the greenhouse', area: 'mansion', room: '10c', stories: PLAIN, done: [took(27)],
                text: 'It is the east door of the passage east of the west stairs. Put the bag from the store into the pump beside the door before you go near the fountain. The key is behind the plant.',
            },
            {
                id: 'step_sun_crest', title: 'Search the room with the suits of armor', place: '2F, the room of armor', area: 'mansion', room: '205', stories: PLAIN, done: [took(36)],
                text: 'It is off the passage north-east of the hall’s upper floor. Push a statue over each of the two vents before you touch the button in the floor.',
            },
            {
                id: 'step_moon_crest', title: 'Go up to the attic', place: '2F, the attic', area: 'mansion', room: '210', stories: PLAIN, done: [took(129)],
                text: 'The way is by the passage with the pillars. Go in healthy and with your best weapon. What you want is in the hole in the far wall, and you may run for it without a fight. If you are bitten, the room under the west stairs has the cure.',
            },
            {
                id: 'step_star_crest_statue', title: 'Push the statue off the balcony', place: '1F, the dining room', area: 'mansion', room: '105', stories: ARRANGE, done: [took(31)],
                text: 'The balcony is over this room, through the west door of the hall’s upper floor. Slide the grey statue along to the gap in the rail and over the edge, then come down for what was in it.',
            },
            {
                id: 'step_wind_crest_pictures', title: 'Press the pictures in the right order', place: '1F, the gallery with the birds', area: 'mansion', room: '117', stories: ARRANGE, done: [took(174)],
                text: 'It is the south-west door of the passage in the north-east of 1F. Go by age, from the cradle up, and end at the big picture. A wrong one stirs the birds: go out, and start again.',
            },
            {
                id: 'step_herbicide_boilers', title: 'Look behind the boilers', place: '1F, the yard with the boilers', area: 'mansion', room: '114', stories: ARRANGE, done: [took(13)],
                text: 'The way there is east through the passages beyond the statues’ gallery, by a door for the key with armor on it. The bag is for the greenhouse.',
            },
            {
                id: 'step_sun_crest_greenhouse', title: 'Deal with the plant in the greenhouse', place: '1F, the greenhouse', area: 'mansion', room: '10c', stories: ARRANGE, done: [took(36)],
                text: 'It is the east door of the passage east of the west stairs. Put the bag into the pump beside the door before you go near the fountain. A crest is behind the plant.',
            },
            {
                id: 'step_crest_half_study', title: 'Move the shelves in the upstairs study', place: '2F, the study with the fish tank', area: 'mansion', room: '20a', stories: ARRANGE, done: [took(15)],
                text: 'It is beyond the room with the deer, by the east stairs. The button in the case of insects drains the tank. Then the tank slides, and after it the shelves. Half a crest is behind them.',
            },
            {
                id: 'step_crest_half_attic', sharesPin: 'step_moon_crest', title: 'Go up to the attic', place: '2F, the attic', area: 'mansion', room: '210', stories: ARRANGE, done: [took(129)],
                text: 'The way is by the passage with the pillars. Go in healthy and with your best weapon. The other half is in the hole in the far wall. If you are bitten, the room under the west stairs has the cure. Join the halves on the status screen.',
            },
            {
                id: 'step_crests', title: 'Put the four crests beside the door', place: '1F, the covered way in the north', area: 'mansion', room: '11a', door: 23, stories: ALL, done: [undid(23)],
                text: 'Each has its own hollow. They can go in one at a time, so bring any you have when you pass by.',
            },
            {
                id: 'step_square_crank', title: 'Climb for the crank', place: '1F, the store room by the garden', area: 'mansion', room: '11b', stories: ALL, done: [took(35)],
                text: 'It is on top of the shelves. Push the steps against them.',
            },
        ],
    },
];
