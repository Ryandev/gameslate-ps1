import type { Re1Paper } from './manual-shape.js';

/* The papers by title and where they lie, and what use each is: never their text. Their room and mark are the disc's. */

export const RE1_PAPER_NOTES: readonly Re1Paper[] = [
    { number: 97, place: 'Mansion 1F, the bedroom off the passage east of the west stairs', room: '10e', taken: 4, use: 'Nothing to act on.' },
    { number: 95, place: 'Mansion 2F, the study with the fish tank', room: '20a', taken: 16, use: 'Nothing to act on.' },
    { number: 110, place: 'Mansion 2F, the small library, across from the armor', room: '206', taken: 247, use: 'What each colour of herb does.' },
    { number: 100, place: 'Guardhouse, room 002', room: '406', taken: 134, use: 'About what grows in the guardhouse.' },
    { number: 105, place: 'Guardhouse, the shelf in room 003', room: '40a', taken: 78, use: 'Has the mix for V-Jolt. The gap it leaves on the shelf matters too.' },
    { number: 98, place: 'Mansion 2F, the room of trophies', room: '215', taken: 116, use: 'Nothing to act on, but it tells you something about your own team.' },
    { number: 102, place: 'Mansion 2F, between the library’s shelves', room: '216', taken: 84, use: 'Nothing to act on.' },
    { number: 103, place: 'Laboratory B2, the room with the projector', room: '504', taken: 136, use: 'Nothing to act on.' },
    { number: 104, place: 'Laboratory B3, the private room with the picture', room: '50a', taken: 81, use: 'Has the names that the computer asks for.' },
    { number: 101, place: 'Laboratory B3, the private room behind the unlocked door', room: '509', taken: 83, use: 'Nothing to act on.' },
];
