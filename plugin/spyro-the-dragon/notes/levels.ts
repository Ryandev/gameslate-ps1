/*
 * What helps in each level, in our own words: how it is got through, and what beats who is in it. Which hit works on whom is what the
 * game's own code asks of a hit (open-spyro). Where things lie was read from the disc's own list of them.
 */
export interface Spyro1LevelNote {
    /** What to look out for on the way, first of all what shuts the way to its portal: after the place, which every step opens with. */
    readonly way: string;
    /** Who is in it, by what beats them: for the chat's questions. Reference has each enemy on a card of its own (`foes.ts`). */
    readonly flame?: string;
    readonly charge?: string;
    readonly either?: string;
    readonly other?: string;
}

export const SPYRO1_LEVEL_NOTES: Readonly<Record<string, Spyro1LevelNote>> = {
    artisans: { way: '', either: 'All of them. The big one takes a few hits' },
    stone_hill: {
        way: 'Take the tunnels out of the first field. A dragon stands at the bottom of the well, and one on top of the tower. The key lies outside the wall, below the whirlwind home, and its chest is down the well. The egg thief runs about on top of the walls: glide there from the tower.',
        either: 'Shepherds and rams. Hit a ram before it runs at you',
    },
    dark_hollow: {
        way: 'The key lies in the low cave with the water, beside a dragon. Its chest stands near the start.',
        flame: 'The big guards. One in a narrow way is safe from the front: wait until he turns round',
        charge: 'The small guards while they hide behind their metal shields',
    },
    town_square: {
        way: 'Glide from ledge to ledge. The egg thief is on a ledge of his own past the big fountain: glide round the corner from the stairs. One dragon stands above the whirlwind home.',
        either: 'The bulls. A charge only stuns one, so hit it again',
    },
    toasty: { way: 'Its gate opens when two things are done: the dragon in front of it is free, and you have come home by the whirlwind from Stone Hill, Dark Hollow or Town Square.', flame: 'Shepherds, and the dogs, which take more than one flame' },
    sunny_flight: { way: 'On a first visit a wall hides it. Stand once on each of the five stones by the waterfall. Don’t come back to one that is lit: that puts them all out.' },
    peace_keepers: {
        way: '',
        flame: 'The tents the soldiers hide in',
        either: 'The soldiers. Those at a cannon turn it with you, so run round it',
        other: 'A flame at the back of a cannon fires it, once its soldier is beaten. It breaks the metal chests and the marked rock',
    },
    dry_canyon: {
        way: 'Many ledges are reached only by a glide from higher up. The key is on one round the corner of the rock. The locked chest stands alone at the far end: glide to it from the roof with the fireworks.',
        flame: 'The big ones who swing a bird',
        either: 'The birds, and the gunmen. A charge is safer, as their shield stops a flame and a charge stops their shots',
    },
    cliff_town: {
        way: 'Climb the houses, then glide over the river from the top: jump, and glide at the top of the jump. Some gems wait on roofs you can only come down to.',
        flame: 'The big cooks. Flame their pots too: a gem jumps out',
        charge: 'The small ones in metal',
        either: 'The birds',
    },
    ice_cavern: {
        way: 'The key lies on a small ledge below the main path, not far from the locked chest. A charge brings down the poles with gems on top, and the bats fall to a flame or a charge.',
        flame: 'The big ones by the way',
        charge: 'The big ones all in metal: push them off the edge. The poles with gems on top as well',
        either: 'The snowball throwers, and the bats',
    },
    doctor_shemp: {
        way: 'Two whirlwinds lead up. The key is on a small ledge you glide to from one of them, and its chest stands past the whirlwind home.',
        flame: 'The big ones',
        charge: 'The small ones in metal. Step aside and they run over the edge',
    },
    night_flight: { way: 'A marked rock is in the way. At the cannon near the portal to Doctor Shemp, beat its soldier first: it takes no flame from you while he is up. Then push it round until it points at the rock, and flame its back. Then go past where the rock was, and to the right.' },
    magic_crafters: {
        way: '',
        charge: 'The ones in armour with a staff',
        either: 'The green wizards. Those who lift the ground under them are out of reach once it is up, so be quick',
    },
    alpine_ridge: {
        way: 'Wizards raise and lower walls and ground: go as they come down, or beat the wizard. The egg thief runs round in the cave in the middle: glide down into it.',
        flame: 'The big beasts, and the blue wizards. Their stars can’t be charged',
        charge: 'The ones in armour with a staff',
        either: 'The green wizards',
    },
    high_caves: {
        way: 'Two egg thieves are here. A fairy at the foot of the long gap carries you back up when you fall. The long ramp lets you run fast enough to break metal and to jump the gap.',
        flame: 'The big ones who send whirlwinds',
        either: 'The green wizards',
        other: 'The metal spiders fall only to a charge at full speed down a ramp, or to the flame a fairy’s kiss gives you',
    },
    wizard_peak: {
        way: 'From the top of the ramps you run faster and faster. One jump off the end of the second leads right, one off the third leads to an egg thief: jump at the very edge.',
        flame: 'The big blue wizards, and the snow giants they raise',
        charge: 'The ones in armour',
        either: 'The green wizards',
    },
    blowhard: { way: 'It is one long way up with three stops.', either: 'The green wizards' },
    crystal_flight: { way: 'A dragon stands in front of it, inside the building.' },
    beast_makers: { way: '', flame: 'The boars. A charge at one hurts you', other: 'The metal floors hurt while they glow' },
    terrace_village: { way: 'The green water kills at once, and the metal floors hurt while they glow. After the whirlwind, look back over the ledges you came past.', flame: 'The big ones with a rod', charge: 'The small ones in metal' },
    misty_bog: {
        way: 'Look behind you at the start, and down the hole by the pier. The wall beside the whirlwind home leads to a last row of piers.',
        flame: 'The trees that rush at you with open mouths',
        charge: 'The small ones in metal',
        either: 'The frogs. Mind their tongues',
    },
    tree_tops: {
        way: 'The ramps lead into one another. Keep charging from one onto the next, and you fly far enough for the ledges nothing else reaches. One dragon stands on such a ledge, and a thief with treasure. The key lies outside the window near the start.',
        flame: 'The big ones on their hands',
        either: 'The small ones who throw',
    },
    metalhead: { way: 'Go through his tower room by room. The key is in a cave off the moat, and its chest is behind the waterfall inside.', flame: 'The big ones who kick', charge: 'The small ones of metal, and the green poles' },
    wild_flight: { way: 'It is down the well, beside the dragon near the portal to Misty Bog. A whirlwind there takes you up again.' },
    dream_weavers: { way: '', flame: 'The tall ones, big or small', charge: 'The ones in metal while they are small. The tall ones too, then', other: 'What the cannon hits grows or shrinks' },
    dark_passage: {
        way: 'The lanterns are carried by fools. Flame a fool and the light comes on: in the light what guards the way is small.',
        flame: 'The ones who shoot, and the big dogs of the dark',
        charge: 'The ones with a shell, while the light is on',
        either: 'The small dogs, while the light is on',
    },
    lofty_castle: { way: 'Flame the cages to let the fairies out. When three of a place are free they make a whirlwind, which is the way on. The key and the ramp are at the top of the second castle. The guards on foot fall to a flame or a charge.', flame: 'The ones who shoot, and the balloons the big ones hold', either: 'The guards on foot' },
    haunted_towers: {
        way: 'The heaps of metal get up as knights when a wizard calls them. A fairy’s kiss gives a flame that beats knights and metal doors, for a while: use it at once. The big room of doors has a hole to its last part.',
        either: 'The wizards, and the ones who throw rocks',
        other: 'Knights fall only to the flame of a fairy’s kiss. Beat their wizard first and they stay down',
    },
    jacques: { way: 'Flame a fool and a piece of ground moves for a while. The key is in a cave above: two fools close together lift the way there.', flame: 'The ones without metal', charge: 'The ones in metal' },
    icy_flight: { way: 'It is on the high ground. Two big ones in metal fill a doorway: shrink them with the cannon and charge them. Up the steps, flame the two fools. Each lifts a piece of ground for a while: jump on from there, and glide.' },
    gnorc_gnexus: { way: '' },
    gnorc_cove: { way: 'Only its whirlwind home opens the next gate, not leaving from the pause menu. A flame sets off the red barrels, and those open the metal chests.', flame: 'The throwers, once their hands are empty', other: 'Charge a metal barrel into the big ones. A flame sets off the red barrels, and those open the metal chests' },
    twilight_harbor: { way: 'Here too only the whirlwind home opens the next gate. Run down the ramp to break the metal chest, then flame the second handle at the bridge. Run down again and the raised bridge throws you into the room above it.', flame: 'The big gunners', either: 'The small gunners. Jump over their shots, as a charge doesn’t stop them' },
    gnasty_gnorc: { way: 'Have some lives ready: a fall begins the fight again.', either: 'The two thieves with the keys' },
    gnastys_loot: { way: 'Here you can fly: jump, and press Cross again. You start low, and get higher with each thing you open. Catch the thieves with the keys, one after another, for the doors.' },
};
