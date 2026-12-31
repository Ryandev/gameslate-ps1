import type { Re1Puzzle } from './manual-shape.js';

/* What has to be worked out, once its room has been in: first a nudge, then how it is done. */

export const RE1_PUZZLES: readonly Re1Puzzle[] = [
    { id: 'first_statue', title: 'The statue with the pot', summary: 'You aren’t tall enough.', notes: ['Slide the steps up against it, and climb.'], rooms: ['107'] },
    { id: 'emblem', title: 'The wall that shuts behind you', summary: 'It misses the weight you took.', notes: ['Hang the plain emblem where the gold one was. The gold one goes over the dining room’s fireplace.'], rooms: ['10f'] },
    { id: 'balcony', title: 'The grey statue on the balcony', summary: 'Look for the gap in the rail.', notes: ['Slide it round the balcony to the gap, and over. What was in it lies on the floor of the dining room below.'], rooms: ['202'] },
    { id: 'trap', title: 'The room with the low ceiling', summary: 'It comes down when the hooks next door are bare.', notes: ['Put a gun of the same weight on the hooks. The broken one does.', 'If the ceiling has begun to fall, go back and hang the good one up again.'], rooms: ['116'] },
    { id: 'pictures', title: 'The pictures with switches', summary: 'They tell one life.', notes: ['By age: newborn, infant, boy, young man, tired man, old man. Then the big one at the end.', 'After a wrong one, leave the room, come back and start over.'], rooms: ['117'] },
    { id: 'armor', title: 'Two holes and a button', summary: 'The button lets something in by two holes in the floor.', notes: ['Slide a statue over each hole, and only then step on the button.'], rooms: ['205'] },
    { id: 'tank', title: 'The tank before the shelves', summary: 'It is in the way, and too heavy as it is.', notes: ['The button in the insect case lets the water out. Slide the tank off, then the shelves.'], rooms: ['20a'] },
    { id: 'keypad', title: 'The door with lights and numbers', summary: 'All the lights have to be on.', notes: ['Each number turns some lights on and others off. The balls on the table in the room by the way in are the numbers to press.'], rooms: ['408'] },
    {
        id: 'bottles', title: 'The bottles and the numbers on the wall', summary: 'The numbers are to be added up.',
        notes: ['Water counts as 1. Water and UMB No. 2 make 3.', 'UMB No. 2 and No. 4 make 6. UMB No. 4 and the 3 make 7.', 'The 6 and the 7 make 13. Another 3 with that is V-Jolt.', 'It goes on the roots, down in the drained part.'],
        rooms: ['409'],
    },
    { id: 'crates', title: 'The crates and the water', summary: 'Three crates, and the gap is three wide.', notes: ['Slide all of them in, side by side. If one is stuck in a corner, go out and come back: they are where they were.'], rooms: ['40d'] },
    { id: 'deer', title: 'The deer’s eye', summary: 'It is too bright in here.', notes: ['Push the steps under the head, turn off the light by the door, and climb.'], rooms: ['215'] },
    { id: 'spotlight', title: 'The statue and the spot of light', summary: 'It has to stand in the light.', notes: ['Use the button on the west wall, then push the statue on to the bright square in the north-west corner. The shelves move.'], rooms: ['217'] },
    { id: 'boulders', title: 'The boulders', summary: 'Each guards what is behind it.', notes: ['Come close until it moves, then turn and run.', 'From the first you get away by the door. For the second there is a gap in the wall.'], rooms: ['30b', '30f'] },
    { id: 'chamber', title: 'The chamber that turns', summary: 'The wall is stronger than you.', notes: ['Put the statue in the path of the wall, go out, and use the crank with six sides so that the wall slides it.', 'Then you can push it on to the plate.'], rooms: ['306'] },
    { id: 'portrait', title: 'The picture and the odd letter', summary: 'Another light shows more.', notes: ['Slide the shelves by the desk, and use the switch behind them. The signs on the picture are the signs of the letter.', 'The word is MOLE.'], rooms: ['50a'] },
    { id: 'computer', title: 'What to type', summary: 'All of it is in the letter from the room with the picture.', notes: ['The name is JOHN and the word is ADA. The door on B2 asks for MOLE.'], rooms: ['506'] },
    { id: 'shaft', title: 'The two vents', summary: 'Don’t let anything through before you press the button.', notes: ['A crate over each vent. Then the steps go under the open shaft.'], rooms: ['507'] },
];
