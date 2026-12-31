import type { SrGateLevel, SrPower } from './marks.js';

/*
 * The upgrades that stay with him: each by the number its own disc gives it, the level it lies in, what it takes to reach it, and where to
 * look, in our own words from several public guides (README, "Where it's from"). `places.disc.test.ts` holds that every one is there.
 */
export interface SrUpgrade {
    readonly kind: 'health' | 'glyph';
    readonly number: number;
    readonly level: string;
    readonly needs: readonly SrPower[];
    /** The nearest warp gate a guide starts from. */
    readonly from: SrGateLevel;
    readonly where: string;
}

export const SR_UPGRADES: readonly SrUpgrade[] = [
    { kind: 'health', number: 859, level: 'out4', needs: ['phase'], from: 'out10', where: 'At the bottom of the lake by the lair, behind bars. Go down on the spectral side, where water doesn’t hold you.' },
    { kind: 'health', number: 1605, level: 'huba4', needs: ['phase'], from: 'huba8', where: 'Behind bars high on the wall of the hall with the stairs. Shove the block under them first.' },
    { kind: 'health', number: 2973, level: 'pillars8', needs: ['phase'], from: 'clfpil3', where: 'Just inside the Sanctuary, past the bars to the right of its great door.' },
    { kind: 'health', number: 3923, level: 'train9', needs: ['phase'], from: 'clfpil3', where: 'Down in the water of the room where you met your first vampires, behind bars.' },
    { kind: 'health', number: 6022, level: 'cathy48', needs: ['phase', 'reaver'], from: 'cathy62', where: 'Under a glass dome. The block puzzle behind the bars beside it opens the glass.' },
    { kind: 'health', number: 994, level: 'out5', needs: ['climb'], from: 'out10', where: 'Up a wall you can climb, at the side of the lake by the lair. Look left from the second stone.' },
    { kind: 'health', number: 3170, level: 'train7', needs: ['climb'], from: 'under3', where: 'Up the climbing wall in the round room of columns, the first with a portal.' },
    { kind: 'health', number: 917, level: 'stone1', needs: ['climb', 'force'], from: 'stone15', where: 'On top of the cliff across from the burning torch. Shoot the block there and it becomes a step.' },
    { kind: 'health', number: 1492, level: 'cathy1', needs: ['climb', 'swim'], from: 'cathy58', where: 'On a ledge over the cathedral’s moat. Swim left into the cave, then climb.' },
    { kind: 'health', number: 789, level: 'city2', needs: ['climb'], from: 'city6', where: 'Behind the thin waterfall, up a wall to climb. The warp gate’s stairs end in the same yard.' },
    { kind: 'health', number: 4552, level: 'city15', needs: ['phase'], from: 'city6', where: 'At the end of the canal, once a valve has drained it. Pile up the blocks there to reach the bars.' },
    { kind: 'health', number: 6263, level: 'mrlock8', needs: ['climb', 'swim'], from: 'city6', where: 'Up the wall across the water from the statue that keeps the water glyph.' },
    { kind: 'health', number: 5868, level: 'nightb11', needs: ['constrict'], from: 'hubb4', where: 'Off the passage from the fallen obelisk to the open air. A statue bars the way: go round it twice.' },
    { kind: 'health', number: 4817, level: 'aluka30', needs: ['constrict'], from: 'aluka43', where: 'In the pool under the great screw. Circle the screw to drain it, then pull out the blocks in its wall.' },
    { kind: 'health', number: 4194, level: 'huba18', needs: ['constrict'], from: 'huba8', where: 'Off the top of the tower with the drawbridge. Turn the stone in its middle until the bridge points here.' },
    { kind: 'glyph', number: 2334, level: 'skinnr18', needs: ['reaver'], from: 'out10', where: 'Under a tomb across the lake from the gate. Strike the tomb with the Soul Reaver, then the door below.' },
    { kind: 'glyph', number: 5211, level: 'cathy8', needs: ['climb', 'force'], from: 'cathy58', where: 'In the shaft beside the cathedral’s first great updraft. Climb in at the grating and shoot out the window.' },
    { kind: 'glyph', number: 2598, level: 'aluka40', needs: ['swim'], from: 'aluka43', where: 'High in the water of a flooded hall. Swim left from the ship, through the tunnel.' },
    { kind: 'glyph', number: 2218, level: 'city4', needs: ['climb'], from: 'city6', where: 'Behind a door a switch opens. Glide from arch to arch round the courtyard, then climb.' },
    { kind: 'glyph', number: 4202, level: 'huba5', needs: ['constrict'], from: 'huba8', where: 'Also off the tower with the drawbridge, its other way. Three blocks on top of one another reach it.' },
];
