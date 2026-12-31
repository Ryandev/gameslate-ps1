import { guardNotNull } from '@mabelguide/sdk';

/* The game's own names for who can be in the party and for what can be held, by its numbers (names.disc.test.ts). */

/** Somebody who comes back is another number, and so is who the story has made of him. */
export const FFIV_PEOPLE = [
    '', 'Cecil', 'Kain', 'Rydia', 'Tellah', 'Edward', 'Rosa', 'Yang', 'Palom', 'Porom', 'Tellah', 'Cecil', 'Tellah', 'Yang', 'Cid', 'Kain', 'Rosa', 'Rydia', 'Edge', 'FuSoYa', 'Kain', 'Golbez', 'Anna',
] as const;

export type FfivKindId = 'story' | 'items' | 'swords' | 'spears' | 'claws' | 'rods' | 'bows' | 'shields' | 'heads' | 'bodies' | 'arms';
interface Run {
    readonly from: number;
    readonly kind: FfivKindId;
    /** What tells it from a thing of another sort with the same name. */
    readonly sort: string;
    readonly names: string;
}
const run = (from: number, kind: FfivKindId, sort: string, names: string): Run => ({ from, kind, sort, names });

/* The game's list from first to last. What is missing between two runs is a number with no thing. */
const RUNS: readonly Run[] = [
    run(1, 'claws', 'claw', 'FireClaw|IceClaw|BoltClaw|Fairy|HellClaw|CatClaw'),
    run(7, 'rods', 'rod', 'Rod|IceRod|FlameRod|Thunder|Change|FairyRod|Stardust|Lilith'),
    run(15, 'rods', 'staff', 'Staff|Cure|Mythril|Power|Lunar|Sage|Silence'),
    run(22, 'swords', 'sword', 'Shadow|Dark|Death|Legend|Light|Excalbur|Flame|IceBrand|Defense|BloodSwd|Ancient|Sleep|Gorgon'),
    run(35, 'spears', 'spear', 'Spear|WindSpr|FireSpr|IceSpear|Dragon|HolyLnce|BloodSpr|Gungnir'),
    run(43, 'swords', 'ninja blade', 'Kunai|Ashura|Kotetsu|Kikuichi|Murasame|Masamune'),
    run(49, 'swords', 'knife', 'Assassin|MageMash'),
    run(51, 'claws', 'whip', 'Whip|Chain|Blitz|FireLash|Serpent'),
    run(56, 'spears', 'axe', 'HandAxe|Dwarf|Ogre'),
    run(59, 'swords', 'knife', 'Mythril|Dancing'),
    run(61, 'swords', 'sword', 'Mythril'),
    run(62, 'swords', 'knife', 'Knife'),
    run(63, 'swords', 'sword', 'Ragnarok'),
    run(64, 'claws', 'star', 'Shuriken|Fuma'),
    run(66, 'claws', 'boomerang', 'Boomrang|FullMoon'),
    run(68, 'rods', 'harp', 'Dreamer|Lamia'),
    run(71, 'spears', 'axe', 'VenomAxe|Rune Axe'),
    run(73, 'spears', 'hammer', 'Mythril|Gaia|Wooden'),
    run(76, 'swords', 'sword', 'Avenger'),
    run(77, 'bows', 'bow', 'ShortBow|Crossbow|GreatBow|Archer|ElvenBow|Yoichi|Artemis'),
    run(84, 'bows', 'arrows', 'Brass|Holy|Fire|Ice|Bolt|Darkness|Poison|Mute|Angel|Yoichi|Medusa|Artemis'),
    run(97, 'shields', 'shield', 'Iron|Shadow|Demon|Paladin|Mythril|Flame|IceShld|Diamond|Aegis|Genji|Dragon|Crystal'),
    run(109, 'heads', 'helmet', 'Iron|Shadow|Hades|Demon|Paladin|Mythril|Diamond|Genji|Dragon|Crystal|Leather|Feather|Magus|Wizard|Tiara|Ribbon|Headband|Bandanna|Ninja|Glass'),
    run(129, 'bodies', 'armor', 'Iron|Shadow|Hades|Demon|Paladin|Mythril|Flame|IceArmor|Diamond|Genji|Dragon|Crystal|Clothes|Leather|GaiaGear|Wizard|Black|Sorcerer|White|PwrVest|Minerva|Prisoner|Bard|Kenpo|BlkBelt|Adamant|Ninja'),
    run(156, 'arms', 'gauntlet', 'Iron|Shadow|Hades|Demon|Paladin|Mythril|Diamond|Zeus|Genji|Dragon|Crystal'),
    run(167, 'arms', 'ring', 'IronRing|RubyRing|Silver|Strength|Rune|CrysRing|GoldRing|Protect|Cursed'),
    run(176, 'items', 'item', 'Bomb|Big Bomb|Notus|Boreas|ThorRage|ZeusRage|Stardust|Succubus|Vampire|Bacchus|Hermes|HrGlass1|HrGlass2|HrGlass3|Silk.Web|Illusion|Inferno|Blizzard|LitStorm|StarVeil|Kamikaze|MoonVeil|MuteBell|GaiaDrum'),
    run(200, 'story', 'item', 'Crystal'),
    run(201, 'items', 'item', 'Coffin|Grimoire|Bestiary|Alarm|Unihorn|Potion|HiPotion|X-Potion|Ether1|Ether2|Elixir|Life|Soft|MaidKiss|Mallet|DietFood|EchoNote|Eyedrops|Antidote|Cross|Remedy|Alert|Au.Apple|Ag.Apple|SomaDrop|Tent|Cabin|Smut|Exit|EagleEye'),
    run(231, 'items', 'summon', 'Imp|Bomb|Cocatris|Mage'),
    run(235, 'items', 'item', 'Gysahl'),
    run(236, 'story', 'item', 'Pass|Whistle|BombRing|BaronKey|SandRuby|Earth|Magma|Necklace|TwinHarp|Dark|Rat.Tail|Adamant|Pan|PinkTail|TowerKey|DkMatter'),
];

export interface FfivThing {
    readonly item: number;
    readonly kind: FfivKindId;
    /** As the game writes it, without the little picture before it. */
    readonly written: string;
    readonly label: string;
}
const WRITTEN = RUNS.flatMap(({ from, kind, sort, names }) => names.split('|').map((written, i) => ({ item: from + i, kind, sort, written })));
const TIMES = new Map<string, number>();
for (const { written } of WRITTEN) TIMES.set(written, (TIMES.get(written) ?? 0) + 1);

export const FFIV_THINGS: readonly FfivThing[] = WRITTEN.map(({ sort, ...thing }) => ({ ...thing, label: TIMES.get(thing.written) === 1 ? thing.written : `${thing.written} (${sort})` }));
const OF_ITEM: ReadonlyMap<number, FfivThing> = new Map(FFIV_THINGS.map(thing => [thing.item, thing]));
export const findFfivThing = (item: number): FfivThing | undefined => OF_ITEM.get(item);
export function getFfivThing(item: number): FfivThing {
    const thing = findFfivThing(item);
    guardNotNull(thing, () => `the game has no thing ${item}`);
    return thing;
}
