/*! Derived from theMagicalKarp/open-spyro (CC0-1.0) */
/*
 * The enemies, by the game's number for the kind of thing each is (`actor_type.h`). What hurts each and what it does is the game's own
 * code; the game gives them no names, so the words are ours.
 */
export interface Spyro1Foe {
    readonly name: string;
    readonly tip: string;
}
const ARMOURED = 'He is all metal, so flames do nothing. Charge him.';
const TOO_BIG = 'He is too big to charge. Flame him.';
const EITHER = 'Flame or charge him.';
const SHEPHERD: Spyro1Foe = { name: 'Shepherd', tip: `${EITHER} Do it before he swings his crook.` };
const SOLDIER: Spyro1Foe = { name: 'Gnorc soldier', tip: `${EITHER} If he hides in his tent, flame the tent. If he is at a cannon, go round it. Once he is beaten, a flame at its back fires it: that breaks metal chests and the marked rock.` };
const SNOWBALLS: Spyro1Foe = { name: 'Snowball thrower', tip: `${EITHER} A charge breaks his snowballs too.` };

export const SPYRO1_FOES: ReadonlyMap<number, Spyro1Foe> = new Map<number, Spyro1Foe>([
    [114, { name: 'Gnorc', tip: `${EITHER} He would sooner run than fight.` }],
    [339, { name: 'Gnorc who drops gems', tip: `${EITHER} He runs off, and a gem falls each time, so hit him again until he has none.` }],
    [113, SHEPHERD],
    [349, SHEPHERD],
    [121, { name: 'Ram', tip: 'Flame it or charge it. It goes round you first, then runs at you.' }],
    [335, { name: 'Dog', tip: 'Flame it, step back as it leaps, and flame it again. A charge does nothing.' }],
    [165, { name: 'Gnorc with a metal shield', tip: 'Charge him. His shield can stop a flame, but not that.' }],
    [115, { name: 'Big gnorc with a wooden shield', tip: `${TOO_BIG} His shield is no help to him.` }],
    [166, { name: 'Big gnorc in the passage', tip: `${TOO_BIG} Wait until he turns his back.` }],
    [23, { name: 'Bull', tip: 'Flame it. A charge leaves it stuck by its horns, and you get its gem that way too.' }],
    [395, { name: 'Bullfighter', tip: EITHER }],
    [214, SOLDIER],
    [216, SOLDIER],
    [184, { name: 'Big gnorc with a vulture', tip: `${TOO_BIG} Keep out of his reach until then.` }],
    [186, { name: 'Gnorc with a gun', tip: `${EITHER} A charge is safer: his shield stops a flame, and a charge breaks his shots.` }],
    [230, { name: 'Vulture', tip: 'Flame it or charge it as it comes down at you.' }],
    [226, { name: 'Charging gnorc in armour', tip: `${ARMOURED} Step aside if he comes first.` }],
    [229, { name: 'Big gnorc in a dress', tip: 'She is too big to charge. Flame her. She sends the armoured ones at you. Flame her pot too: a gem jumps out.' }],
    [198, { name: 'Big purple gnorc', tip: TOO_BIG }],
    [211, SNOWBALLS],
    [212, SNOWBALLS],
    [213, { name: 'Bat', tip: 'Flame it or charge it. It hangs asleep until you are close, then circles round you.' }],
    [231, { name: 'Big gnorc in armour', tip: 'Flames do nothing, and one charge only pushes him. Charge him four times, or over an edge.' }],
    [370, { name: 'Small gnorc in armour', tip: 'Charge him. If you step aside near an edge, he goes over it by himself.' }],
    [372, { name: 'Big gnorc in red', tip: 'She is too big to charge. Flame her, and the small ones first if they are close.' }],
    [270, { name: 'Green wizard who moves the ground', tip: `${EITHER} Be quick, before his ground is up. If you can’t reach him, a spinning chest flamed near him can hit him.` }],
    [271, { name: 'Armoured gnorc with a staff', tip: ARMOURED }],
    [283, { name: 'Green wizard with lightning', tip: `${EITHER} Step out of the way of his lightning.` }],
    [253, { name: 'Big orange beast', tip: 'It is too big to charge. Flame it. It is slow.' }],
    [326, { name: 'Blue wizard', tip: `${TOO_BIG} You can’t charge through what he throws.` }],
    [301, { name: 'Blue wizard with bolts', tip: `${TOO_BIG} Step out of the way of his bolts.` }],
    [302, { name: 'Wizard on moving ground', tip: `${EITHER} Do it as his ground comes within reach.` }],
    [303, { name: 'Whirlwind witch', tip: 'Flame or charge her between two of her whirlwinds.' }],
    [305, { name: 'Metal spider', tip: 'A plain flame or charge does nothing. Run at it from a supercharge ramp, or let the fairy make your flame stronger.' }],
    [66, { name: 'Snow gnorc with a club', tip: `${TOO_BIG} Another calls him up, so beat that one and he stays down.` }],
    [284, { name: 'Gnorc in armour who gives orders', tip: ARMOURED }],
    [285, { name: 'Blue wizard on a ledge', tip: `${TOO_BIG} A supercharge gets him too.` }],
    [137, { name: 'Boar', tip: 'Flame it as it runs at you. If you charge it, you are the one who is hurt.' }],
    [461, { name: 'Gnorc at the electric floor', tip: `${EITHER} His floor hurts while it glows, so cross it when it doesn’t.` }],
    [35, { name: 'Small gnorc in full metal', tip: ARMOURED }],
    [467, { name: 'Big gnorc with an electric rod', tip: `${TOO_BIG} He shoots with the rod when you are close.` }],
    [28, { name: 'Gnorc after a chicken', tip: 'Charge him. Flames do nothing to him.' }],
    [403, { name: 'Attack frog', tip: 'Flame it or charge it before its tongue is out.' }],
    [476, { name: 'Hungry tree', tip: 'Watch for its eyes, and flame it as it comes. A charge does nothing.' }],
    [100, { name: 'Small gnorc who throws', tip: `${EITHER} Step out of the way of what he throws.` }],
    [101, { name: 'Big gnorc on his hands', tip: `${TOO_BIG} He kicks when you are close.` }],
    [102, { name: 'Small gnorc of metal', tip: ARMOURED }],
    [170, { name: 'Big gnorc who kicks', tip: `${TOO_BIG} He sends the small metal ones at you.` }],
    [92, { name: 'Dream gnorc who grows', tip: 'While he is small, flame or charge him. While he is tall, only a flame works. What the cannon hits grows or shrinks.' }],
    [130, { name: 'Armoured dream gnorc who grows', tip: 'While he is big, neither flame nor charge works. Shoot him with the cannon to make him small, then charge him.' }],
    [50, { name: 'Big dark hound', tip: 'It is too big to charge. Flame it, or flame the fool with the lamp and it turns small.' }],
    [51, { name: 'Small dark hound', tip: 'Flame it or charge it while the lamp is lit.' }],
    [53, { name: 'Big armoured turtle', tip: 'Nothing hurts it in the dark. Flame the fool with the lamp and it turns small.' }],
    [54, { name: 'Small armoured turtle', tip: 'Charge it while the lamp is lit. Flames do nothing.' }],
    [52, { name: 'Red devil', tip: 'A charge does nothing. Flame it, and keep moving: it shoots from far off.' }],
    [62, { name: 'Flying beast', tip: 'Flame it or charge it as it comes at you.' }],
    [298, { name: 'Big gnorc on a balloon', tip: 'His armour stops everything. Flame the balloon he holds on to.' }],
    [134, { name: 'Gnorc who throws bombs', tip: `${EITHER} Keep moving, so that what he throws lands behind you.` }],
    [203, { name: 'Metal knight', tip: 'Only the stronger flame a fairy gives breaks him. Beat the wizard who wakes him, and he stays down.' }],
    [204, { name: 'Wizard who wakes the knights', tip: 'Flame or charge him first: he sends the knights at you.' }],
    [45, { name: 'Big armoured ape', tip: 'Flames do nothing. Charge it.' }],
    [46, { name: 'Guard in a gown', tip: 'A charge does nothing. Flame it.' }],
    [199, { name: 'Gnorc with a barrel', tip: `${EITHER} What he holds blows up, and that beats him too.` }],
    [200, { name: 'Big gnorc who rolls barrels', tip: `${TOO_BIG} Or charge a metal barrel into him.` }],
    [201, { name: 'Big gnorc with a barrel in his hands', tip: 'Charge a metal barrel into him to blow up what he holds. After that a flame beats him.' }],
    [145, { name: 'Small gnorc with a gun', tip: `${EITHER} Jump over his shots, as a charge doesn’t stop them.` }],
    [147, { name: 'Big gnorc with a gun', tip: `${TOO_BIG} Jump over his shots.` }],
    [148, { name: 'Big gnorc who shoots high', tip: `${TOO_BIG} Close in: his shots come down where you were.` }],
]);
