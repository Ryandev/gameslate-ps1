/*! Derived from theMagicalKarp/open-spyro (CC0-1.0) */
/*
 * The enemies, by the game's number for the kind of thing each is (`actor_type.h`). What hurts each and what it does is the game's own
 * code; the game gives them no names, so the words are ours.
 */
export type Spyro1Hit = 'flame' | 'charge' | 'either' | 'other';
export interface Spyro1Foe {
    readonly name: string;
    /** Which hit beats it at any time, or `other` where neither does without something else. */
    readonly hit: Spyro1Hit;
    readonly tip: string;
}
const ARMOURED = 'He is all metal, so flames do nothing. Charge him.';
const TOO_BIG = 'He is too big to charge. Flame him.';
const EITHER = 'Flame or charge him.';
const SHEPHERD: Spyro1Foe = { name: 'Shepherd', hit: 'either', tip: `${EITHER} Do it before he swings his crook.` };
const SOLDIER: Spyro1Foe = { name: 'Gnorc soldier', hit: 'either', tip: `${EITHER} If he hides in his tent, flame the tent. If he is at a cannon, go round it. Once he is beaten, a flame at its back fires it: that breaks metal chests and the marked rock.` };
const SNOWBALLS: Spyro1Foe = { name: 'Snowball thrower', hit: 'either', tip: `${EITHER} A charge breaks his snowballs too.` };

export const SPYRO1_FOES: ReadonlyMap<number, Spyro1Foe> = new Map<number, Spyro1Foe>([
    [114, { name: 'Gnorc', hit: 'either', tip: `${EITHER} He would sooner run than fight.` }],
    [339, { name: 'Gnorc who drops gems', hit: 'either', tip: `${EITHER} He runs off, and a gem falls each time, so hit him again until he has none.` }],
    [113, SHEPHERD],
    [349, SHEPHERD],
    [121, { name: 'Ram', hit: 'either', tip: 'Flame it or charge it. It goes round you first, then runs at you.' }],
    [335, { name: 'Dog', hit: 'flame', tip: 'Flame it, step back as it leaps, and flame it again. A charge does nothing.' }],
    [165, { name: 'Gnorc with a metal shield', hit: 'charge', tip: 'Charge him. His shield can stop a flame, but not that.' }],
    [115, { name: 'Big gnorc with a wooden shield', hit: 'flame', tip: `${TOO_BIG} His shield is no help to him.` }],
    [166, { name: 'Big gnorc in the passage', hit: 'flame', tip: `${TOO_BIG} Wait until he turns his back.` }],
    [23, { name: 'Bull', hit: 'either', tip: 'Flame it. A charge leaves it stuck by its horns, and you get its gem that way too.' }],
    [395, { name: 'Bullfighter', hit: 'either', tip: EITHER }],
    [214, SOLDIER],
    [216, SOLDIER],
    [184, { name: 'Big gnorc with a vulture', hit: 'flame', tip: `${TOO_BIG} Keep out of his reach until then.` }],
    [186, { name: 'Gnorc with a gun', hit: 'either', tip: `${EITHER} A charge is safer: his shield stops a flame, and a charge breaks his shots.` }],
    [230, { name: 'Vulture', hit: 'either', tip: 'Flame it or charge it as it comes down at you.' }],
    [226, { name: 'Charging gnorc in armour', hit: 'charge', tip: `${ARMOURED} Step aside if he comes first.` }],
    [229, { name: 'Big gnorc in a dress', hit: 'flame', tip: 'She is too big to charge. Flame her. She sends the armoured ones at you. Flame her pot too: a gem jumps out.' }],
    [198, { name: 'Big purple gnorc', hit: 'flame', tip: TOO_BIG }],
    [211, SNOWBALLS],
    [212, SNOWBALLS],
    [231, { name: 'Big gnorc in armour', hit: 'charge', tip: 'Flames do nothing, and one charge only pushes him. Charge him four times, or over an edge.' }],
    [370, { name: 'Small gnorc in armour', hit: 'charge', tip: 'Charge him. If you step aside near an edge, he goes over it by himself.' }],
    [372, { name: 'Big gnorc in red', hit: 'flame', tip: 'She is too big to charge. Flame her, and the small ones first if they are close.' }],
    [270, { name: 'Green wizard who moves the ground', hit: 'either', tip: `${EITHER} Be quick, before his ground is up. If you can’t reach him, a spinning chest flamed near him can hit him.` }],
    [271, { name: 'Armoured gnorc with a staff', hit: 'charge', tip: ARMOURED }],
    [283, { name: 'Green wizard with lightning', hit: 'either', tip: `${EITHER} Step out of the way of his lightning.` }],
    [253, { name: 'Big orange beast', hit: 'flame', tip: 'It is too big to charge. Flame it. It is slow.' }],
    [326, { name: 'Blue wizard', hit: 'flame', tip: `${TOO_BIG} You can’t charge through what he throws.` }],
    [301, { name: 'Blue wizard with bolts', hit: 'flame', tip: `${TOO_BIG} Step out of the way of his bolts.` }],
    [302, { name: 'Wizard on moving ground', hit: 'either', tip: `${EITHER} Do it as his ground comes within reach.` }],
    [303, { name: 'Whirlwind witch', hit: 'either', tip: 'Flame or charge her between two of her whirlwinds.' }],
    [305, { name: 'Metal spider', hit: 'other', tip: 'A plain flame or charge does nothing. Run at it from a supercharge ramp, or let the fairy make your flame stronger.' }],
    [66, { name: 'Snow gnorc with a club', hit: 'flame', tip: `${TOO_BIG} Another calls him up, so beat that one and he stays down.` }],
    [284, { name: 'Gnorc in armour who gives orders', hit: 'charge', tip: ARMOURED }],
    [285, { name: 'Blue wizard on a ledge', hit: 'flame', tip: `${TOO_BIG} A supercharge gets him too.` }],
    [137, { name: 'Boar', hit: 'flame', tip: 'Flame it as it runs at you. If you charge it, you are the one who is hurt.' }],
    [461, { name: 'Gnorc at the electric floor', hit: 'either', tip: `${EITHER} His floor hurts while it glows, so cross it when it doesn’t.` }],
    [35, { name: 'Small gnorc in full metal', hit: 'charge', tip: ARMOURED }],
    [467, { name: 'Big gnorc with an electric rod', hit: 'flame', tip: `${TOO_BIG} He shoots with the rod when you are close.` }],
    [28, { name: 'Gnorc after a chicken', hit: 'charge', tip: 'Charge him. Flames do nothing to him.' }],
    [403, { name: 'Attack frog', hit: 'either', tip: 'Flame it or charge it before its tongue is out.' }],
    [476, { name: 'Hungry tree', hit: 'flame', tip: 'Watch for its eyes, and flame it as it comes. A charge does nothing.' }],
    [100, { name: 'Small gnorc who throws', hit: 'either', tip: `${EITHER} Step out of the way of what he throws.` }],
    [101, { name: 'Big gnorc on his hands', hit: 'flame', tip: `${TOO_BIG} He kicks when you are close.` }],
    [102, { name: 'Small gnorc of metal', hit: 'charge', tip: ARMOURED }],
    [170, { name: 'Big gnorc who kicks', hit: 'flame', tip: `${TOO_BIG} He sends the small metal ones at you.` }],
    [92, { name: 'Dream gnorc who grows', hit: 'flame', tip: 'While he is small, flame or charge him. While he is tall, only a flame works. What the cannon hits grows or shrinks.' }],
    [130, { name: 'Armoured dream gnorc who grows', hit: 'other', tip: 'While he is big, neither flame nor charge works. Shoot him with the cannon to make him small, then charge him.' }],
    [50, { name: 'Big dark hound', hit: 'flame', tip: 'It is too big to charge. Flame it, or flame the fool with the lamp and it turns small.' }],
    [51, { name: 'Small dark hound', hit: 'either', tip: 'Flame it or charge it while the lamp is lit.' }],
    [53, { name: 'Big armoured turtle', hit: 'other', tip: 'Nothing hurts it in the dark. Flame the fool with the lamp and it turns small.' }],
    [54, { name: 'Small armoured turtle', hit: 'charge', tip: 'Charge it while the lamp is lit. Flames do nothing.' }],
    [52, { name: 'Red devil', hit: 'flame', tip: 'A charge does nothing. Flame it, and keep moving: it shoots from far off.' }],
    [62, { name: 'Flying beast', hit: 'either', tip: 'Flame it or charge it as it comes at you.' }],
    [298, { name: 'Big gnorc on a balloon', hit: 'other', tip: 'His armour stops everything. Flame the balloon he holds on to.' }],
    [134, { name: 'Gnorc who throws bombs', hit: 'either', tip: `${EITHER} Keep moving, so that what he throws lands behind you.` }],
    [203, { name: 'Metal knight', hit: 'other', tip: 'Only the stronger flame a fairy gives breaks him. Beat the wizard who wakes him, and he stays down.' }],
    [204, { name: 'Wizard who wakes the knights', hit: 'either', tip: 'Flame or charge him first: he sends the knights at you.' }],
    [45, { name: 'Big armoured ape', hit: 'charge', tip: 'Flames do nothing. Charge it.' }],
    [46, { name: 'Guard in a gown', hit: 'flame', tip: 'A charge does nothing. Flame it.' }],
    [199, { name: 'Gnorc with a barrel', hit: 'either', tip: `${EITHER} What he holds blows up, and that beats him too.` }],
    [200, { name: 'Big gnorc who rolls barrels', hit: 'flame', tip: `${TOO_BIG} Or charge a metal barrel into him.` }],
    [201, { name: 'Big gnorc with a barrel in his hands', hit: 'other', tip: 'Charge a metal barrel into him to blow up what he holds. After that a flame beats him.' }],
    [145, { name: 'Small gnorc with a gun', hit: 'either', tip: `${EITHER} Jump over his shots, as a charge doesn’t stop them.` }],
    [147, { name: 'Big gnorc with a gun', hit: 'flame', tip: `${TOO_BIG} Jump over his shots.` }],
    [148, { name: 'Big gnorc who shoots high', hit: 'flame', tip: `${TOO_BIG} Close in: his shots come down where you were.` }],
]);
