/*! Derived from TheMobyCollective/spyro-2 (CC0-1.0) and Uroogla/S2AP (MIT) */
/*
 * How each level is reached and got through, in our own words. What shuts a way (a price, a move, a number of orbs) is what the
 * game's own code asks (spyro-2) or its open logic says (S2AP); the way through is from darkspyro.net's walkthrough, read for facts.
 */
export interface Spyro2LevelNote {
    /** Where its portal is, first of all what shuts the way to it. */
    readonly way: string;
    /** What to look out for in it on the way to its end. */
    readonly through?: string;
    /** What some of it waits for, that he can be in it without: a move he learns later, or so many orbs. */
    readonly later?: readonly Spyro2Need[];
}
export type Spyro2Need = 'move_swim' | 'move_climb' | 'move_headbash' | number;

export const SPYRO2_LEVEL_NOTES: Readonly<Record<string, Spyro2LevelNote>> = {
    summer_forest: { way: '', later: ['move_swim', 'move_climb'] },
    glimmer: { way: '', through: 'Moneybags’ bridge costs 100 gems, and there are plenty before it.', later: ['move_climb'] },
    idol_springs: { way: 'Over the broken bridge and into the open: its portal is there.', through: 'Free each workman from the idol that is after him, and he opens the next door.', later: ['move_swim'] },
    colossus: { way: 'Its portal is in the open too, not far from the one to Idol Springs.', through: 'Talk to each of the brothers you meet: they open the way.' },
    hurricos: { way: 'Swim under water first. Dive in the pool where you first came in, follow the tunnel, and flame the buttons that open the doors. Its portal is past the hall behind them.', through: 'Carry the glowing stones to the electric gates to open them.' },
    sunny_beach: { way: 'Its portal is close to the one to Hurricos.', through: 'Push the big turtles onto the buttons with a flame or a charge, and the small ones follow you through.', later: ['move_climb'] },
    aquaria_towers: { way: 'A wall is in the way. Moneybags lowers it for 400 gems.', through: 'Flame the button in each room to fill it with water, and swim out at the top. Metal sharks guard the last tunnel: his submarine takes you past them for 100 gems.' },
    ocean_speedway: { way: 'Its portal opens once you have 3 orbs.' },
    crushs_dungeon: { way: 'The gate opens once you have all six talismans of this world.' },
    autumn_plains: { way: '', later: ['move_climb', 8] },
    skelos_badlands: { way: 'Its portal is right ahead of where you come in.', through: 'Lava lizards that burn don’t mind a flame: charge them. Go round the open lava to the far side.' },
    crystal_glacier: { way: 'Its portal is in the first part, close to where you come in.', through: 'Beat the ones who freeze people first, then melt the people: they build your way on. Moneybags’ bridge costs 200 gems.' },
    breeze_harbor: { way: 'Its portal is in the first part as well.', through: 'Light every fire you find: it sets the boats, and the wind that lifts you, going.' },
    zephyr: { way: 'Moneybags opens its portal for 400 gems.', through: 'Use each cannon you come to: it shoots the doors open.', later: ['move_climb'] },
    metro_speedway: { way: 'A whirlwind lifts you to its portal. It starts once you have 6 orbs.' },
    scorch: { way: 'Learn to climb first. Its portal is at the top of the ladder.', through: 'Each door has a button to flame, not always near it. Look for the next one before you walk on.' },
    fracture_hills: { way: 'Go down the steps from the portal to Scorch.', through: 'Six satyrs are held in stone. Flame each to free him, and the temple opens.', later: ['move_headbash'] },
    magma_cone: { way: 'A door is in the way. It opens once you have 8 orbs.', through: 'Climb to the top of the volcano, and glide round and into it. The lift there costs 200 gems.' },
    shady_oasis: { way: 'It is behind the door for 8 orbs as well, and Moneybags wants 400 gems to open it.', through: 'Get the berries out of the trees for the hippo. Each one he eats, he breaks a door down.', later: ['move_headbash'] },
    icy_speedway: { way: 'It is behind the door for 8 orbs, at the far end. Moneybags opens its portal for 100 gems.' },
    gulps_overlook: { way: 'It is behind the door for 8 orbs. The gate opens once you have all fourteen talismans.' },
    winter_tundra: { way: '', later: ['move_headbash', 40] },
    mystic_marsh: { way: 'Its portal is close to where you come in.', through: 'The small tusked ones grow big: charge them small, flame them big. Swim up through the tunnel by the waterfall.' },
    cloud_temples: { way: 'Its portal opens once you have 15 orbs. It is in the cave to the right.', through: 'Beat each warlock who holds the way shut, and the wizard with you opens it.', later: ['move_headbash'] },
    robotica_farms: { way: 'Learn the headbash first, and smash the rock in the doorway behind Moneybags. Its portal is past it, on the left.', through: 'Charge a beetle over onto its back, then headbash it. Run up a seesaw quickly to reach what is over it.' },
    metropolis: { way: 'It is across from the portal to Robotica Farms, and opens once you have 25 orbs.', through: 'Headbash each lift to make it go down.' },
    canyon_speedway: { way: 'It is in the cave with the river, below where you come in. Moneybags opens it for 200 gems.' },
    riptos_arena: { way: 'It is behind the rock in the doorway too, up the steps. The gate opens once you have 40 orbs.' },
    dragon_shores: { way: 'The portal opens once the last boss is beaten.', through: 'Its gate wants 8,000 gems and 55 orbs. One door inside wants all there is: 10,000 gems and 64 orbs.' },
};
