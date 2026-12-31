import type { Re3Paper } from './manual-shape.js';

/* The papers there are to read, in about the order they are come to: where each is, and what use it is. */
const FOR_THE_STORY = 'For the story only.';

export const RE3_PAPER_NOTES: readonly Re3Paper[] = [
    { number: 160, place: 'Bar Jack, Uptown', room: '107', taken: 70, use: FOR_THE_STORY },
    { number: 155, place: 'The passage behind the bar, Uptown', room: '108', taken: 48, use: FOR_THE_STORY },
    { number: 137, place: '1F of the police station, the west office', room: '112', taken: 3, use: FOR_THE_STORY },
    { number: 138, place: '1F of the police station, the darkroom', room: '117', taken: 112, use: FOR_THE_STORY },
    { number: 150, place: '2F of the police station, the S.T.A.R.S. office', room: '11A', taken: 39, use: FOR_THE_STORY },
    { number: 135, place: 'The alley past the bookshop, Uptown', room: '21A', taken: 104, use: FOR_THE_STORY },
    { number: 139, place: 'The restaurant, Downtown', room: '211', taken: 122, use: FOR_THE_STORY },
    { number: 156, place: 'The press office’s hall, Downtown', room: '210', taken: 63, use: FOR_THE_STORY },
    { number: 140, place: 'The press office, Downtown', room: '20F', taken: 106, use: FOR_THE_STORY },
    { number: 157, place: 'The press office, Downtown', room: '20F', taken: 58, use: FOR_THE_STORY },
    { number: 149, place: 'The cable car, Downtown', room: '20C', taken: 107, use: 'Says what the cable car lacks.' },
    { number: 134, place: 'The trailer in the warehouse, Uptown', room: '101', taken: 45, use: FOR_THE_STORY },
    { number: 151, place: 'The sales office, Uptown', room: '11B', taken: 40, use: 'Says how the password for the storeroom is chosen.' },
    { number: 136, place: 'The sales office, Uptown', room: '11B', taken: 49, use: FOR_THE_STORY },
    { number: 141, place: '1F of the Clock Tower, the main hall', room: '304', taken: 56, use: 'Says what the bell is for.' },
    { number: 143, place: '1F of the Clock Tower, the small library', room: '307', taken: 5, use: 'Shows the three clocks.' },
    { number: 142, place: '1F of the Clock Tower, the clock room', room: '309', taken: 7, use: FOR_THE_STORY },
    { number: 146, place: '1F of the Hospital, the doctors’ lounge', room: '404', taken: 58, use: FOR_THE_STORY },
    { number: 159, place: '4F of the Hospital, the data room', room: '408', taken: 6, use: FOR_THE_STORY },
    { number: 152, place: 'B3 of the Hospital, the laboratory', room: '40B', taken: 30, use: 'Says how to work the machine beside it.' },
    { number: 158, place: 'The park’s office', room: '401', taken: 2, use: FOR_THE_STORY },
    { number: 145, place: 'The path through the trees, in the park', room: '40F', taken: 87, use: FOR_THE_STORY },
    { number: 153, place: 'The room behind the fireplace, in the park', room: '414', taken: 13, use: FOR_THE_STORY },
    { number: 144, place: 'The room behind the fireplace, in the park', room: '414', taken: 94, use: FOR_THE_STORY },
    { number: 147, place: '2F of the Dead Factory, the resting room', room: '501', taken: 83, use: FOR_THE_STORY },
    { number: 148, place: '1F of the Dead Factory, the monitoring room', room: '505', taken: 0, use: 'Says which doors stay shut until the water has passed its check.' },
    { number: 154, place: '1F of the Dead Factory, the tunnel', room: '50B', taken: 1, use: 'Says how to give the big machine its power.' },
    { number: 162, place: '1F of the Dead Factory, the yard', room: '50C', taken: 59, use: FOR_THE_STORY },
];
