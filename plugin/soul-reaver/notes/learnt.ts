import type { SR_GLYPHS, SR_POWERS } from '../marks.js';

/* Where each power and each glyph comes from, and what it is good for, in our own words from public guides and the game's own program. */
type Learnt = (typeof SR_POWERS)[number]['id'] | (typeof SR_GLYPHS)[number]['id'];
export const SR_LEARNT: Readonly<Record<Learnt, { at: string; where: string; gives: string }>> = {
    phase: { at: 'lair', where: 'From the fight at the bottom of the lair.', gives: 'Walk through bars and thin gates, on the spectral side.' },
    reaver: { at: 'sanctuary', where: 'From the first fight with Kain.', gives: 'A blade that is there while your health is full, and always on the spectral side. It opens the round doors.' },
    climb: { at: 'cathedral', where: 'From the fight at the top of the cathedral.', gives: 'Climb rough patches of wall, on the material side.' },
    force: { at: 'tomb', where: 'From the guardian of the tomb.', gives: 'A bolt that breaks windows and shoves blocks from afar.' },
    swim: { at: 'abbey', where: 'From the fight under the bell.', gives: 'Water no longer hurts on the material side, and you can leap out of it.' },
    constrict: { at: 'ruins', where: 'From the fight in the furnace.', gives: 'Run round something to turn it, or round an enemy to bind it.' },
    fire_reaver: { at: 'abbey', where: 'At a forge behind a painted window, under water. Shoot the window, then hold the blade in the flames.', gives: 'The blade burns. Any fire lights it again.' },
    force_glyph: { at: 'necropolis', where: 'Through the second bars at the bottom of the lake by the lair. Push over the three pillars.', gives: 'Throws back everyone round you.' },
    stone_glyph: { at: 'ruined-city', where: 'Past the giant skull, down at the burning torch. Finish the picture on the wall with the blocks.', gives: 'Turns those near you to stone for a while.' },
    sound_glyph: { at: 'shrine', where: 'From the foot of the cathedral’s first updraft, through a window. Bring the hammer along the pillars and ring the bell.', gives: 'Stuns those who hunt by ear.' },
    water_glyph: { at: 'citadel', where: 'Up the pipe under the city’s bridge. Push the block from the brook down into the drain, and the water rises to the statue.', gives: 'A wave that burns vampires.' },
    fire_glyph: { at: 'forge', where: 'In the flooded halls beside the lake’s old halls. Strike the statue with the burning blade.', gives: 'A ring of fire.' },
    sunlight_glyph: { at: 'tunnels', where: 'Across the cathedral’s moat, at the lighthouse. Light its fires and send steam to its pump.', gives: 'A flash of daylight that kills vampires in sight.' },
};
