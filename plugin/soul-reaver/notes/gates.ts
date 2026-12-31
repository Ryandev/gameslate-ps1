import type { SrGateLevel } from '../marks.js';

/** Where each warp gate is within its place, in our own words from the public guides the README names. */
export const SR_GATE_WHERE: Readonly<Record<SrGateLevel, string>> = {
    under3: 'On the way up from where a saved game starts. Nobody can miss it.',
    clfpil3: 'South of the chasm. Its door has a mark like a sun, as every gate’s has.',
    huba8: 'Behind a door off the first courtyard, down a few stairs.',
    out10: 'At the foot of the winding stairs.',
    city6: 'Up the stairs from the yard with the waterfall.',
    cathy58: 'In the second cave across from the cathedral. Two hunters stand on the way.',
    cathy62: 'Up the draught from the three pipes, then right where the way splits.',
    stone15: 'Up a wall to climb, behind a door in the cliff.',
    add6: 'Up the cliff on the left as you face the tomb.',
    aluka43: 'Past the ship, once it has tilted up to the ledges.',
    fill3: 'Under water, up the first tunnel to the right.',
    hubb4: 'In a cave on the right of the open ground, near the tall pillar.',
    oracle1: 'Up the slope on the right, where the way first splits.',
    chrono17: 'Behind a door on the left, near the end of the long passage.',
};
