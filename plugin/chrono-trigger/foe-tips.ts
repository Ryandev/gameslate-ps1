/*
 * How to beat the bosses (CT-30), in our own words: only what both guides say, BradyGames' for the
 * PlayStation and the Nintendo Player's Guide. A card is open during its fight at every spoiler level, so a tip
 * names nobody and nothing still ahead. The name is the disc's, which `enemies.disc.test.ts` holds it to.
 */
export interface CtEnemyTip {
    readonly name: string;
    readonly tip: string;
}

const SPAWN_TIP = 'Aim only for the head. Hitting the shell brings an answer that can finish the whole party.';
const IRON_BALL = 'His iron ball halves a hero’s health at a stroke, so keep one hero free to heal';

export const CT_ENEMY_TIPS: ReadonlyMap<number, CtEnemyTip> = new Map([
    [0x90, { name: 'Yakra', tip: 'There is no trick to this one: wait for the gauges, then use the strongest Techs you have.' }],
    [0x93, { name: 'Dragon Tank', tip: 'Break the head first, because it repairs the rest. Then the wheel, and the body last.' }],
    [0xd4, { name: 'Guardian', tip: 'Bring down both Bits before you touch the middle, and again each time new ones come.' }],
    [0xa9, { name: 'Heckran', tip: 'Weapons do next to nothing here. Magic is what hurts it, so spend your MP and keep healing.' }],
    [0xb3, { name: 'Zombor', tip: 'Finish the top half first, with ice. This card is the lower half’s: fire or lightning brings that down.' }],
    [0x99, { name: 'Masamune', tip: 'When it starts to gather a whirlwind, have Crono use Slash at once: that breaks it up.' }],
    [0x9b, { name: 'Nizbel', tip: 'Its hide is too tough until lightning strikes it. Shock it, hit hard, and shock it again when it hardens.' }],
    [0x9e, { name: 'Slash', tip: 'Sword Techs shared by two heroes, such as X Strike, do the most here.' }],
    [0x9f, { name: 'Flea', tip: 'Spells are wasted here. Use Techs that strike with a weapon, and heal after each burst of magic.' }],
    [0xa7, { name: 'Ozzie', tip: 'Nothing gets through his ice. Leave him be and strike the chains and winches around him.' }],
    [0xf9, { name: 'Magus', tip: 'His barrier lets one kind of magic through, and the message bar says which. Cast that, and let the Masamune wear his guard down.' }],
    [0x9a, { name: 'Azala', tip: 'Put all you have into Azala first, magic above all: the beast behind can wait.' }],
    [0xbc, { name: 'BlackTyrano', tip: 'Its count to zero ends in a blast of fire. Be healed up in time for it.' }],
    [0x7f, { name: 'Red Beast', tip: 'Take this one down first, then its blue partner. The Imp gives up once both are gone.' }],
    [0x7e, { name: 'Blue Beast', tip: 'Leave it until its red partner is down. The Imp gives up once both are gone.' }],
    [0xd1, { name: 'Giga Gaia', tip: 'Don’t start with the head. Put a hand out of action first, then turn everything on it.' }],
    [0xa1, { name: 'Dalton', tip: `${IRON_BALL}. Your strongest magic and shared Techs end it soonest.` }],
    [0xf3, { name: 'Golem Boss', tip: 'It is scared of heights and never strikes. It leaves by itself, so be quick if you want what it’s worth.' }],
    [0xa2, { name: 'Dalton Plus', tip: `${IRON_BALL}. He answers what you throw at him, too.` }],
    [0xd7, { name: 'Lavos Spawn', tip: SPAWN_TIP }],
    [0x6f, { name: 'Lavos Spawn', tip: SPAWN_TIP }],
    [0x3a, { name: 'Retinite', tip: 'Water does it no harm but softens it for your weapons. Strike, and soak it again when they stop biting.' }],
    [0xf6, { name: 'Son of Sun', tip: 'Only one of the flames around it can be hurt. Find it with weapons, not magic, and look again when they change places.' }],
    [0xbe, { name: 'MotherBrain', tip: 'Smash two of the three Displays, which heal her, and leave the last one standing. Then go for her.' }],
    [0x35, { name: 'Giga Mutant', tip: 'Weapons barely mark it. Give both halves your strongest magic.' }],
    [0x37, { name: 'TerraMutant', tip: 'Work on the upper half only: when that goes, the lower half goes with it.' }],
    [0xb0, { name: 'Zeal', tip: 'Leave the hands alone and keep everything on the face. The hands fall with it.' }],
]);
