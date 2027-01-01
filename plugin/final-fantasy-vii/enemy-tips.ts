import { guardNotNull, type Condition } from '@mabelguide/sdk';
import { FF7_BOSS_FIGHTS } from './boss-fights.js';
import { ff7BossTold } from './bosses.js';
import { ff7StepFight } from './guide.js';
import { COLLECTIONS } from './notes/collections.js';
import { ff7SideStatus } from './side-missions.js';

/*
 * How to win a great fight, on the card of whoever is fought in it (FF7-42): the words the Map's pin has, so there is
 * one place to write them. By name, with the level after a dash where one name is fought more than once.
 */
export const FF7_IN_FIGHT: Readonly<Record<string, readonly string[]>> = {
    guard_scorpion: ['Guard Scorpion'],
    air_buster: ['Air Buster'],
    aps: ['Aps'],
    reno_pillar: ['Turks:Reno-17', 'Pyramid'],
    sample_h0512: ['Sample:H0512', 'Sample:H0512-opt'],
    gunners: ['Hundred Gunner', 'Heli Gunner'],
    rufus: ['Rufus', 'Dark Nation'],
    bottomswell: ['Bottomswell', 'Waterpolo'],
    ship: ['Jenova·BIRTH'],
    junkyard: ['Dyne'],
    turks_gongaga: ['Turks:Reno-22', 'Turks:Rude-23'],
    gi_nattak: ['Gi Nattak'],
    lost_number: ['Lost Number'],
    materia_keeper: ['Materia Keeper'],
    palmer: ['Palmer'],
    rapps: ['Rapps'],
    pagoda: ['Gorkii', 'Shake', 'Chekhov', 'Staniv', 'Godo'],
    red_dragon: ['Red Dragon'],
    demons_gate: ['Demons Gate'],
    capital: ['Jenova·LIFE'],
    schizo: ['Schizo(Right)', 'Schizo(Left)'],
    crater: ['Jenova·DEATH'],
    carry_armor: ['Carry Armor', 'Right Arm-45', 'Left Arm-45'],
    rude_rocket: ['Turks:Rude-42'],
    turks_tunnels: ['Turks:Elena', 'Turks:Reno-50', 'Turks:Rude-51'],
    turks_wreck: ['Turks:Reno-42', 'Turks:Rude-49'],
    proud_clod: ['Proud Clod', 'Jamar Armor'],
    cannon: ['Hojo', 'Bad Rap Sample', 'Poodler Sample', 'Helletic Hojo', 'Right Arm-55', 'Left Arm-55', 'Lifeform-Hojo N'],
    last_platform: ['Jenova·SYNTHESIS'],
    last: ['Bizarro·Sephiroth', 'Safer·Sephiroth'],
};
/** The ones with no pin: by the step or the side quest that tells of them. */
const IN_STEP: Readonly<Record<string, readonly string[]>> = { step_bike_chase: ['Motor Ball'], step_diamond_weapon: ['Diamond Weapon'] };
const IN_QUEST: Readonly<Record<string, readonly string[]>> = {
    'boss-midgar-zolom': ['Midgar Zolom'],
    'boss-ultimate-weapon': ['Ultimate Weapon'],
    'boss-ruby': ['Ruby Weapon', 'Ruby’s Tentacle'],
    'boss-emerald': ['Emerald Weapon', 'Eye', 'Leg'],
};

const questHow = (id: string): string | undefined => COLLECTIONS.flatMap(list => list.entries).find(entry => entry.id === id)?.how;

type Names = Readonly<Record<string, readonly string[]>>;

function tipsOf(table: Names, tipOf: (id: string) => string | undefined): [string, string][] {
    return Object.entries(table).flatMap(([id, names]) => {
        const tip = tipOf(id);
        guardNotNull(tip, `nothing says how to win ${id}`);
        return names.map((name): [string, string] => [name, tip]);
    });
}

const TIPS: ReadonlyMap<string, string> = new Map([
    ...tipsOf(FF7_IN_FIGHT, id => FF7_BOSS_FIGHTS.filter(fight => fight.id === id).map(fight => ff7BossTold(fight).tip)[0]),
    ...tipsOf(IN_STEP, id => ff7StepFight(id)?.tip),
    ...tipsOf(IN_QUEST, questHow),
]);

const byName = <Told>(table: Names, toldOf: (id: string) => Told | undefined): [string, Told][] =>
    Object.entries(table).flatMap(([id, names]) => {
        const told = toldOf(id);
        return told === undefined ? [] : names.map((name): [string, Told] => [name, told]);
    });

/** The fights one can go past without, by what the save keeps of a win: the story's number says nothing of them. */
const WON: ReadonlyMap<string, Condition> = new Map([
    ...byName(FF7_IN_FIGHT, id => FF7_BOSS_FIGHTS.filter(fight => fight.id === id && (fight.quest ?? fight.mark) !== undefined).map(fight => ff7BossTold(fight).over)[0]),
    ...byName(IN_QUEST, id => ff7SideStatus(id).done),
]);

export const ff7EnemyWon = (name: string, level: number): Condition | undefined => WON.get(`${name}-${level}`) ?? WON.get(name);

export const ff7EnemyTip = (name: string, level: number): string | undefined => TIPS.get(`${name}-${level}`) ?? TIPS.get(name);
