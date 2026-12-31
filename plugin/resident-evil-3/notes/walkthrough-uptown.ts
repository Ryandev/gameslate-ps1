import { been, took, undone, type Re3Chapter } from './shape.js';

/* From the warehouse to the police station and out of it. What the game asks the player to choose is never told here, nor who is met. */
export const RE3_UPTOWN: readonly Re3Chapter[] = [
    {
        id: 'chapter_warehouse',
        title: 'Out of the warehouse',
        steps: [
            { id: 'step_warehouse_key', title: 'Take the key from the office', place: 'The warehouse office', text: 'The Warehouse Key hangs on the wall beside the door.', room: '100', done: [[took(2, 'warehouse-key')]] },
            { id: 'step_back_door', title: 'Leave by the back door', place: 'The warehouse', text: 'Unlock the door downstairs that leads out to the alley.', room: '101', door: 6, done: [[undone(6)]] },
        ],
    },
    {
        id: 'chapter_streets',
        title: 'The streets of Uptown',
        steps: [
            { id: 'step_lighter_oil', title: 'Look in the shed for oil', place: 'The shed off the back street', text: 'The Lighter Oil is on the bench at the foot of the stairs.', room: '104', done: [[took(59, 'lighter-oil')]] },
            { id: 'step_lighter', title: 'Look for a light in the bar', place: 'Bar Jack', text: 'Go in from the yard behind it, down the steps. The Empty Lighter lies near the pay phone. Join the oil to it on the status screen.', room: '107', done: [[took(12, 'empty-lighter')]] },
            { id: 'step_rope', title: 'Burn the rope on the gate', place: 'The passage past the yard', text: 'The rope that holds the gate shut is soaked in oil. Use the filled Lighter on it.', room: '108', done: [[undone(3)]] },
            { id: 'step_station', title: 'Go to the police station', place: 'The police station', text: 'From the street past the gate, follow the one with the bookshop to the station’s front yard, and go in.', room: '110', done: [[been('111')]] },
        ],
    },
    {
        id: 'chapter_station',
        title: 'Inside the police station',
        steps: [
            { id: 'step_stars_card', title: 'Get an officer’s card', place: '1F, the operations room', text: 'One of the desks has a S.T.A.R.S. Card on it. If you carry a Card Case, look into it on the status screen: it holds one too.', room: '116', done: [[took(20, 'stars-card'), took(69, 'card-case'), undone(1)]] },
            { id: 'step_locker', title: 'Open the locker with the number lock', place: '1F, the evidence room', text: 'Use the card at the terminal in the main hall first: it gives you four numbers. Then set them on the locker and take the Emblem Key.', room: '113', done: [[took(8, 'emblem-key')]] },
            { id: 'step_stars_office', title: 'Unlock the office upstairs', place: '2F, the corridor', text: 'The Emblem Key opens the S.T.A.R.S. office.', room: '119', door: 7, done: [[undone(7)]] },
            { id: 'step_lockpick', title: 'Search the desks', place: '2F, the S.T.A.R.S. office', text: 'The Lockpick is on a desk. It opens every simple lock from here on.', room: '11A', done: [[took(5, 'lockpick')]] },
            { id: 'step_blue_gem', title: 'Open the small locker', place: '1F, the evidence room', text: 'The Lockpick opens it. Take the Blue Gem out before you leave the station: a gate further on wants it.', room: '113', done: [[took(72, 'blue-gem')]] },
            { id: 'step_alley_door', title: 'Unlock the door past the bookshop', place: 'The street with the bookshop', text: 'Outside the station again, the Lockpick opens the door at the far corner of the street. It is the way out of these streets.', room: '10A', door: 2, waitsFor: ['step_blue_gem'], done: [[undone(2)]] },
        ],
    },
];
