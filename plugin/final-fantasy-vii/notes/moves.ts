/*
 * What one can do in a fight, in our own words: each spell by the materia that teaches it, each command, and
 * everyone's limit breaks. The names are the game's; `manual.disc.test.ts` holds them to the player's disc.
 */
type Move = readonly [name: string, does: string];

export interface MoveGroup {
    readonly id: string;
    readonly title: string;
    readonly text?: string;
    readonly moves: readonly Move[];
    /** Whose they are, by the friend's number. */
    readonly who?: number;
}

export const MAGIC: readonly MoveGroup[] = [
    { id: 'restore', title: 'Restore', moves: [['Cure', 'Gives some HP back.'], ['Cure2', 'Gives a good deal of HP back.'], ['Regen', 'HP comes back a little at a time as the fight goes on.'], ['Cure3', 'Gives a great deal of HP back.']] },
    { id: 'heal', title: 'Heal', moves: [['Poisona', 'Cures poison.'], ['Esuna', 'Cures nearly every bad state.'], ['Resist', 'Keeps new states off, good and bad alike.']] },
    { id: 'revive', title: 'Revive', moves: [['Life', 'Brings someone back with some of their HP.'], ['Life2', 'Brings someone back with all of it.']] },
    { id: 'fire', title: 'Fire', moves: [['Fire', 'A small burn.'], ['Fire2', 'A bigger one.'], ['Fire3', 'The biggest.']] },
    { id: 'ice', title: 'Ice', moves: [['Ice', 'A small chill.'], ['Ice2', 'A bigger one.'], ['Ice3', 'The biggest.']] },
    { id: 'lightning', title: 'Lightning', text: 'Shinra’s machines can’t stand it.', moves: [['Bolt', 'A small shock.'], ['Bolt2', 'A bigger one.'], ['Bolt3', 'The biggest.']] },
    { id: 'earth', title: 'Earth', text: 'Does nothing to what flies.', moves: [['Quake', 'A small tremor.'], ['Quake2', 'A bigger one.'], ['Quake3', 'The biggest.']] },
    { id: 'poison', title: 'Poison', moves: [['Bio', 'Harms a little and often poisons.'], ['Bio2', 'Harms more and often poisons.'], ['Bio3', 'Harms the most and often poisons.']] },
    { id: 'gravity', title: 'Gravity', text: 'Takes a share of the HP that is left, so it is best at the start and never kills. Most bosses aren’t touched by it.', moves: [['Demi', 'A quarter.'], ['Demi2', 'Half.'], ['Demi3', 'Three quarters.']] },
    { id: 'mystify', title: 'Mystify', moves: [['Confu', 'Confuses: they strike anyone, friend or foe.'], ['Berserk', 'Enrages: they only attack, but harder.']] },
    { id: 'transform', title: 'Transform', moves: [['Mini', 'Shrinks. A tiny fighter’s blows do almost nothing. Cast it again to undo it.'], ['Toad', 'Turns someone into a frog, who can do next to nothing. Cast it again to undo it.']] },
    { id: 'seal', title: 'Seal', moves: [['Sleepel', 'Puts to sleep until they are hit.'], ['Silence', 'Stops them casting magic.']] },
    { id: 'time', title: 'Time', moves: [['Haste', 'Turns come round faster.'], ['Slow', 'Turns come round more slowly.'], ['Stop', 'No turns at all for a while.']] },
    { id: 'barrier', title: 'Barrier', text: 'The two thin bars beside a name show how long each still lasts.', moves: [['Barrier', 'Halves the harm of blows.'], ['MBarrier', 'Halves the harm of magic.'], ['Reflect', 'Sends magic back at whoever cast it, a few times. Your own healing bounces off too.'], ['Wall', 'Barrier and MBarrier in one.']] },
    { id: 'destruct', title: 'Destruct', moves: [['DeBarrier', 'Breaks the barriers on a target.'], ['DeSpell', 'Takes most states off a target, good ones too.'], ['Death', 'Kills at once, when it works.']] },
    { id: 'exit', title: 'Exit', moves: [['Escape', 'Gets the whole party out of the fight.'], ['Remove', 'Gets rid of an enemy, with nothing won for it.']] },
    { id: 'comet', title: 'Comet', moves: [['Comet', 'A rock from the sky on one enemy.'], ['Comet2', 'Four of them, each on an enemy picked by chance.']] },
    { id: 'contain', title: 'Contain', text: 'Four strong spells, and three of them can end a fight by themselves.', moves: [['Freeze', 'Ice, and may stop them.'], ['Break', 'Earth, and may turn them to stone.'], ['Tornado', 'Wind, and may confuse them.'], ['Flare', 'Fire, the hardest hit of the four.']] },
    { id: 'fullcure', title: 'FullCure', moves: [['FullCure', 'All HP back, once the materia has grown a level.']] },
    { id: 'shield', title: 'Shield', moves: [['Shield', 'For a short time no blow hurts, and elements do nothing or heal.']] },
    { id: 'ultima', title: 'Ultima', moves: [['Ultima', 'The strongest spell in the game, on all enemies, whatever they are weak to.']] },
];

export const COMMANDS: readonly MoveGroup[] = [
    {
        id: 'everyone',
        title: 'What everyone can do',
        moves: [
            ['Attack', 'Strike with the weapon in hand.'],
            ['Item', 'Use something from the bag.'],
            ['Magic', 'Cast a spell from the materia worn.'],
            ['Summon', 'Call a summon from the materia worn.'],
            ['Limit', 'Stands in Attack’s place once the limit bar is full.'],
            ['Defend', 'Right, in the command window: halves the harm of blows until your next turn.'],
            ['Change', 'Left, in the command window: move between the front row and the back row. It takes the turn.'],
        ],
    },
    {
        id: 'by-materia',
        title: 'Commands from yellow materia',
        text: 'Each is there while someone wears its materia.',
        moves: [
            ['Steal', 'Take what an enemy carries. It fails often, less so if you are the higher level.'],
            ['Mug', 'Attack and steal in one. Steal becomes this once its materia has grown.'],
            ['Sense', 'See an enemy’s level, HP, MP and what it is weak to. It doesn’t work on some bosses.'],
            ['Throw', 'Throw a weapon that you carry at an enemy. It is gone afterwards.'],
            ['Coin', 'Throw gil: the more, the harder it hits.'],
            ['Manip.', 'Take an enemy over and choose what it does, until it is hit. Some won’t be taken.'],
            ['Mime', 'Do again whatever the last one of the party did, at no cost. That goes for limit breaks and summons.'],
            ['Morph', 'A weak blow. If it kills, the enemy turns into a thing.'],
            ['E.Skill', 'Use what the wearer has learned from enemies.'],
            ['D.blow', 'A blow that is always a critical hit if it lands, and it misses more often.'],
            ['2x-Cut', 'Strike the same enemy twice.'],
            ['4x-Cut', 'Strike four times, at enemies picked by chance.'],
            ['Slash-All', 'Strike all enemies with a plain attack.'],
            ['Flash', 'May kill every enemy at once.'],
            ['W-Magic', 'Two spells in one turn.'],
            ['W-Sum.', 'Two summons in one turn.'],
            ['W-Item', 'Two things from the bag in one turn.'],
        ],
    },
];

export const LIMITS: readonly MoveGroup[] = [
    { id: 'cloud', title: 'Cloud', who: 0, moves: [['Braver', 'A leap and one hard blow.'], ['Cross-slash', 'Three cuts, and the enemy often can’t move after them.'], ['Blade Beam', 'One hit, which then splits and strikes the enemies around it.'], ['Climhazzard', 'A deep thrust and a leap: very hard on one enemy.'], ['Meteorain', 'Six fireballs, each on an enemy picked by chance.'], ['Finishing Touch', 'A whirlwind that carries off every plain enemy. Bosses are only hurt.'], ['Omnislash', 'Fifteen blows, each on an enemy picked by chance.']] },
    { id: 'barret', title: 'Barret', who: 1, moves: [['Big Shot', 'One great shot at one enemy.'], ['Mindblow', 'Takes an enemy’s MP, not its HP.'], ['Grenade Bomb', 'Hits all enemies, more weakly the more there are.'], ['Hammerblow', 'Knocks one enemy out of the fight, unless it is a boss.'], ['Satellite Beam', 'A beam over all enemies, always a critical hit.'], ['Ungarmax', 'Eighteen light shots spread over all enemies.'], ['Catastrophe', 'Ten hard shots spread over all enemies.']] },
    { id: 'tifa', title: 'Tifa', who: 2, text: 'A reel for each move she knows, played one after another. “Yeah” makes a move hit harder, and “Miss” makes it do nothing.', moves: [['Beat Rush', 'A flurry of punches.'], ['Somersault', 'A kick going over backwards.'], ['Waterkick', 'A low sweep.'], ['Meteodrive', 'Lifts the enemy and drops it on its head.'], ['Dolphin Blow', 'An uppercut that often strikes critically.'], ['Meteor Strike', 'A leap with the enemy, thrown down from the top.'], ['Final Heaven', 'A fist full of force. The hardest of the seven.']] },
    { id: 'aeris', title: 'Aeris', who: 3, moves: [['Healing Wind', 'Gives everyone half their HP back.'], ['Seal Evil', 'Stops and silences the enemies.'], ['Breath of the Earth', 'Takes the bad states off everyone.'], ['Fury Brand', 'Fills the limit bars of the other two at once.'], ['Planet Protector', 'Nothing can hurt the party for a short time.'], ['Pulse of Life', 'Everyone’s HP and MP full, and the fallen up again.'], ['Great Gospel', 'All of that, and nothing can hurt the party for a time.']] },
    { id: 'red', title: 'Red XIII', who: 4, moves: [['Sled Fang', 'A running bite at one enemy.'], ['Lunatic High', 'The whole party is faster and dodges more.'], ['Blood Fang', 'A bite that gives him HP and MP.'], ['Stardust Ray', 'Ten small stars, each on an enemy picked by chance.'], ['Howling Moon', 'He is faster, hits harder, and fights by himself.'], ['Earth Rave', 'Five hits, each on an enemy picked by chance.'], ['Cosmo Memory', 'A burst of light over all enemies.']] },
    { id: 'yuffie', title: 'Yuffie', who: 5, moves: [['Greased Lightning', 'A dash through one enemy.'], ['Clear Tranquil', 'Gives the party some HP back.'], ['Landscaper', 'Shakes the ground under all enemies.'], ['Bloodfest', 'Ten cuts, each on an enemy picked by chance.'], ['Gauntlet', 'A blast over all enemies that goes through their armour.'], ['Doom of the Living', 'Fifteen cuts, each on an enemy picked by chance.'], ['All Creation', 'A beam over all enemies.']] },
    { id: 'cait', title: 'Cait Sith', who: 6, moves: [['Dice', 'Two dice, and more as his level rises. The higher the throw, the harder it hits, and pairs count for more.'], ['Slots', 'Three reels. Three alike help you, or call something large. Two sadly unlike the third end badly: the whole party can die of it.']] },
    { id: 'vincent', title: 'Vincent', who: 7, text: 'He changes until the fight is over or he falls, gets his HP back, and fights by himself.', moves: [['Galian Beast', 'Fast, and throws fire.'], ['Death Gigas', 'Slow and strong, with lightning.'], ['Hellmasker', 'A chainsaw, and a gas that puts to sleep, poisons and confuses.'], ['Chaos', 'Hits all enemies, and may kill them at once.']] },
    { id: 'cid', title: 'Cid', who: 8, moves: [['Boost Jump', 'A leap onto one enemy.'], ['Dynamite', 'A stick of it among all enemies.'], ['Hyper Jump', 'A leap that hits all enemies and may kill.'], ['Dragon', 'Takes HP and MP from one enemy for himself.'], ['Dragon Dive', 'Six blows, each on an enemy picked by chance, and each may kill.'], ['Big Brawl', 'Eight blows, each on an enemy picked by chance.'], ['Highwind', 'Eighteen rockets from the airship.']] },
];

/** What each skill learned from an enemy does, by its line in `enemy-skills.ts`. */
export const SKILLS_DO: Readonly<Record<string, string>> = {
    'es-frog-song': 'Puts one enemy to sleep and turns it into a frog.',
    'es-l4-suicide': 'Leaves enemies whose level divides by four almost dead, and tiny.',
    'es-magic-hammer': 'Takes up to 100 MP from one enemy and gives it to you.',
    'es-white-wind': 'Gives the whole party as much HP as the one who casts it has, and cures their states.',
    'es-big-guard': 'Barrier, MBarrier and Haste on the whole party at once.',
    'es-angel-whisper': 'Brings one friend back, or gives them a great deal of HP and cures them.',
    'es-dragon-force': 'Makes one friend harder to hurt, by blows and by magic.',
    'es-death-force': 'Keeps one friend safe from sudden death.',
    'es-flame-thrower': 'Fire on one enemy.',
    'es-laser': 'Takes half of the HP that one enemy has left.',
    'es-matra-magic': 'A volley of rockets on all enemies.',
    'es-bad-breath': 'Six bad states at once on all enemies: poison, sleep and confusion among them.',
    'es-beta': 'Fire on all enemies, the strongest thing you can have for a long while.',
    'es-aqualung': 'Water on all enemies.',
    'es-trine': 'Lightning on all enemies.',
    'es-magic-breath': 'Fire, ice and lightning in one on all enemies.',
    'es-question-marks': 'Harms one enemy by as much HP as you have lost.',
    'es-goblin-punch': 'A blow at one enemy. It costs nothing, and hits far harder if its level is yours.',
    'es-chocobuckle': 'A kick at one enemy, harder the more often you have run away. It takes a special green to learn.',
    'es-l5-death': 'Kills enemies whose level divides by five.',
    'es-death-sentence': 'One enemy dies when a count of sixty runs out.',
    'es-roulette': 'Somebody dies, picked by chance, and it can be one of you.',
    'es-shadow-flare': 'A great deal of harm to one enemy.',
    'es-pandoras-box': 'Harms all enemies, however well armoured.',
};

/** What each summon does, by its line in `collections.ts`. */
export const SUMMONS_DO: Readonly<Record<string, string>> = {
    'summon-choco-mog': 'A charge through all enemies, which may stop them.',
    'summon-shiva': 'Ice on all enemies.',
    'summon-ifrit': 'Fire on all enemies.',
    'summon-ramuh': 'Lightning on all enemies.',
    'summon-titan': 'Earth on all enemies but those that fly.',
    'summon-odin': 'Kills all enemies at once, or throws his spear when one of them can’t be killed so.',
    'summon-leviathan': 'Water on all enemies.',
    'summon-bahamut': 'A blast on all enemies that goes through their armour.',
    'summon-kjata': 'Fire, ice and lightning in one on all enemies.',
    'summon-alexander': 'Holy light on all enemies.',
    'summon-phoenix': 'Fire on all enemies, and everyone who has fallen gets up.',
    'summon-neo-bahamut': 'A stronger blast than Bahamut’s, that goes through armour too.',
    'summon-hades': 'Harms all enemies and may put many bad states on them.',
    'summon-typoon': 'Fire, ice, lightning and earth in one on all enemies.',
    'summon-bahamut-zero': 'The strongest blast of the three, on all enemies.',
    'summon-knights': 'Thirteen knights strike one after another. Nothing else in the game harms as much.',
};
