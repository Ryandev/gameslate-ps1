import type { SPYRO1_RAM } from '../addresses.js';
import type { ReferenceRow } from '@mabelguide/sdk';

/* The tale and who is in it, in our own words. A part that tells of a place or a fight names it, and waits until he has been there or won. */
export interface Spyro1Told {
    readonly id: string;
    readonly title: string;
    readonly lines: readonly string[];
    /** The level it waits for. */
    readonly been?: string;
    /** The level that has to be over first. */
    readonly over?: string;
}

export const SPYRO1_BEFORE: readonly Spyro1Told[] = [
    {
        id: 'spell',
        title: 'Before you start',
        lines: [
            'Five families of dragons live in peace, each in a world of its own. Gnasty, a gnorc, was sent away, to a world of his own.',
            'He hears an old dragon make fun of him, and strikes back: his spell turns the dragons to crystal and their gems into soldiers.',
            'It misses one, the smallest. Spyro sets out with Sparx to free the others.',
        ],
    },
];

export const SPYRO1_SO_FAR: readonly Spyro1Told[] = [
    { id: 'artisans', title: 'The Artisans', been: 'artisans', lines: ['The first family makes music, statues and paintings among green hills. Spyro begins with them, and each dragon he frees has advice for him.'] },
    { id: 'peace_keepers', title: 'The Peace Keepers', been: 'peace_keepers', lines: ['The strongest dragons keep order from the desert and the ice caves. Gnasty’s soldiers have set up tents and cannons in their home.'] },
    { id: 'magic_crafters', title: 'The Magic Crafters', been: 'magic_crafters', lines: ['Shy dragons make magic things high up among cliffs and ice. Now Gnasty’s wizards raise and lower the ground there.'] },
    { id: 'beast_makers', title: 'The Beast Makers', been: 'beast_makers', lines: ['The dragons who bring new animals into the world live in a swamp. Gnasty’s people have laid metal floors through it and run lightning over them.'] },
    { id: 'dream_weavers', title: 'The Dream Weavers', been: 'dream_weavers', lines: ['The last family keeps bad dreams away, from islands in the clouds. Now it is the dreams that are bad, and a cannon makes their creatures grow and shrink.'] },
    { id: 'gnorc_gnexus', title: 'Gnasty’s own world', been: 'gnorc_gnexus', lines: ['All five worlds are behind him. Some dragons he had freed went ahead to fight Gnasty themselves, and are crystal once more.'] },
    { id: 'after', title: 'After the last fight', over: 'gnasty_gnorc', lines: ['Gnasty is beaten and the dragons are safe. What he hoarded lies behind one more gate, for whoever brings home everything else first.'] },
];

export const SPYRO1_WHO: readonly Spyro1Told[] = [
    { id: 'spyro', title: 'Spyro', lines: ['A small purple dragon, too small for the spell to hit. He flames, charges and glides, but can’t truly fly in most levels.'] },
    { id: 'sparx', title: 'Sparx', lines: ['The dragonfly at his side. He takes the hits for Spyro and picks up gems nearby. His colour says how many he can still take.'] },
    { id: 'dragons', title: 'The dragons', lines: ['Eighty statues of crystal. Each one freed has something to say, and leaves a place to save the game.'] },
    { id: 'gnasty', title: 'Gnasty', lines: ['He cast the spell. He waits in a world of his own, the last one.'] },
    { id: 'gnorcs', title: 'The gnorcs', lines: ['His soldiers, made from the dragons’ gems. That is why each one leaves a gem when he is beaten.'] },
    { id: 'thieves', title: 'The egg thieves', lines: ['They run as soon as they see you, each with one of the twelve dragon eggs. Cut the corner, or charge until you catch up.'], been: 'stone_hill' },
    { id: 'balloonists', title: 'The balloonists', lines: ['One in each home but the last asks for something before he flies you on. After that he takes you to any world you have been to.'] },
    { id: 'fairies', title: 'The fairies', lines: ['They help here and there: one carries you back up when you fall, another’s kiss makes your flame stronger for a while.'], been: 'high_caves' },
    { id: 'toasty', title: 'Toasty the scarecrow', lines: ['He carries a scythe and keeps dogs.'], been: 'toasty' },
    { id: 'toasty_after', title: 'What was under the robe', lines: ['There was only a sheep on stilts under the robe.'], over: 'toasty' },
    { id: 'doctor_shemp', title: 'Shemp the witch doctor', lines: ['He has a big stick, and armour on his front alone.'], been: 'doctor_shemp' },
    { id: 'blowhard', title: 'Blowhard the whirlwind', lines: ['Alive, bad-tempered, and full of lightning.'], been: 'blowhard' },
    { id: 'metalhead', title: 'Metalhead the machine', lines: ['A giant that lives off the poles around it.'], been: 'metalhead' },
    { id: 'jacques', title: 'Jacques in his box', lines: ['A jack-in-the-box from a bad dream. He throws boxes.'], been: 'jacques' },
];

/** What the game puts on its own screen, and when (open-spyro's `UpdateHudCounters`). */
/** A row and the number of the game's it tells of, as the routine that draws the counts reads it (`disc.test.ts`). */
export interface Spyro1ScreenRow extends ReferenceRow {
    readonly of?: keyof typeof SPYRO1_RAM | 'lights';
}
export const SPYRO1_SCREEN: readonly { readonly id: string; readonly title: string; readonly rows?: readonly Spyro1ScreenRow[]; readonly lines?: readonly string[] }[] = [
    {
        id: 'counts',
        title: 'The counts',
        rows: [
            { of: 'treasureIn', label: 'Gem', detail: 'Treasure found in this level. It rolls in as you pick something up' },
            { of: 'dragons', label: 'Dragon', detail: 'Dragons freed in the whole game' },
            { of: 'eggs', label: 'Egg', detail: 'Eggs won back in the whole game' },
            { of: 'lives', label: 'Spyro’s head', detail: 'Lives you have left' },
            { of: 'lights', label: 'Lights round the head', detail: 'What enemies leave when their gem is yours already. 20 make a life' },
            { of: 'key', label: 'Key', detail: 'You hold this level’s key' },
        ],
        lines: ['They go away by themselves. Select brings them back.'],
    },
    {
        id: 'sparx_colour',
        title: 'Sparx',
        rows: [
            { label: 'Gold', detail: 'Three more hits' },
            { label: 'Blue', detail: 'Two' },
            { label: 'Green', detail: 'One' },
            { label: 'Not there', detail: 'The next hit costs a life' },
        ],
    },
    { id: 'flight', title: 'In a flight', lines: ['The clock runs down, and each target gives it a little more.', 'Beside it are the four kinds of target and how many of the eight you have.'] },
];
