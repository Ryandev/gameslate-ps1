import type { Re2Paper } from './manual-shape.js';
import { CLAIRE, LEON, took, tookLate } from './shape.js';

/* The papers there are to read, in about the order they are come to: where each is, and what use it is. */
const FOR_THE_STORY = 'For the story only.';

export const RE2_PAPER_NOTES: readonly Re2Paper[] = [
    { number: 107, place: '1F, the room south of the west office', room: '201', taken: [took(94)], use: 'It ends with the number of the safe in the east office.' },
    { number: 106, place: '1F, the west office', room: '202', taken: [took(111)], use: FOR_THE_STORY },
    { number: 118, place: '1F, the file room', room: '203', taken: [took(153)], use: 'Says what was put away as evidence, which Claire has a use for.' },
    { number: 108, place: '1F, the room behind the briefing room', room: '206', taken: [took(19)], use: FOR_THE_STORY },
    { number: 113, place: '1F, the darkroom', room: '208', taken: [took(25)], use: 'Says which office has the way down, and where its key was left.' },
    { number: 104, place: '2F, the S.T.A.R.S. office', room: '115', taken: [took(20)], use: FOR_THE_STORY },
    { number: 105, place: '2F, the S.T.A.R.S. office', room: '115', taken: [took(43)], stories: CLAIRE, use: FOR_THE_STORY },
    { number: 111, place: '2F, the waiting room', room: '10f', taken: [took(37)], use: 'Has a hint about the busts on this floor.' },
    { number: 112, place: '2F, the collection rooms', room: '10e', taken: [took(105)], use: FOR_THE_STORY },
    { number: 120, place: '2F, the chief’s office', room: '21b', taken: [took(200)], use: FOR_THE_STORY },
    { number: 109, place: '2F, the chief’s office', room: '21b', taken: [took(47)], stories: CLAIRE, use: FOR_THE_STORY },
    { number: 119, place: '1F, the night guard’s room', room: '210', taken: [took(91)], use: FOR_THE_STORY },
    { number: 115, place: '1F, the darkroom', room: '208', taken: [took(125)], use: 'From the first film. For the story only.' },
    { number: 116, place: '1F, the darkroom', room: '208', taken: [took(126)], use: 'From the second film. For the story only.' },
    { number: 117, place: '1F, the darkroom', room: '208', taken: [took(127)], use: 'From the third film. For the story only.' },
    { number: 123, place: '1F, the darkroom', room: '208', taken: [took(160)], use: 'From the fourth film. For the fun of it.' },
    { number: 110, place: 'B1, the cells', room: '301', taken: [took(44)], stories: LEON, use: FOR_THE_STORY },
    { number: 122, place: 'The sewer', room: '401', taken: [took(192), took(132)], use: 'Mentions the big fan, which you will want to stop.' },
    { number: 121, place: 'B1 of the sewer, over the fan', room: '409', taken: [took(183)], use: 'Says what the medals are for.' },
    { number: 126, place: 'B2 of the laboratory', room: '603', taken: [tookLate(63)], use: 'About a gas that weakens what is loose in here, and that some of the plants thrive on.' },
    { number: 114, place: 'B4, the last room on the left of the Map', room: '60a', taken: [tookLate(62)], use: 'The name to sign on with at the computer on B5.' },
    { number: 125, place: 'B4, the last room on the left of the Map', room: '60a', taken: [tookLate(50)], use: 'Tells of the way out for an emergency.' },
    { number: 124, place: 'B5 of the laboratory', room: '614', taken: [tookLate(33)], stories: CLAIRE, use: 'Which machine to use first, and which after it.' },
];
