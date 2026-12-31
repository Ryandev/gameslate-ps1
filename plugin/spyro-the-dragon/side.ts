import { guard, type Catalogue, type Condition } from '@mabelguide/sdk';
import { spyro1Told } from './guide.js';
import { SPYRO1_LAST_GATE, SPYRO1_WORLDS, spyro1Count, spyro1FoundAll, spyro1Over, spyro1Place, spyro1Visited, type Spyro1Level } from './places.js';

/*
 * Side Quests: everything there is to find in each level, and all four kinds of target in each flight. What he has of it is the game's own
 * count, against the game's own number of what there is.
 */
/** Treasure, dragons and eggs of a level, as every guide to the game gives them; `disc.test.ts` holds them against the game's own tables. */
export const SPYRO1_HOLDS: Readonly<Record<string, readonly [treasure: number, dragons?: number, eggs?: number]>> = {
    artisans: [100, 4], stone_hill: [200, 4, 1], dark_hollow: [100, 3], town_square: [200, 4, 1], toasty: [100, 1], sunny_flight: [300],
    peace_keepers: [200, 3, 1], dry_canyon: [400, 4, 1], cliff_town: [400, 3, 1], ice_cavern: [400, 5], doctor_shemp: [300, 1], night_flight: [300],
    magic_crafters: [300, 3, 2], alpine_ridge: [500, 4, 1], high_caves: [500, 3, 2], wizard_peak: [500, 3, 2], blowhard: [400, 1], crystal_flight: [300],
    beast_makers: [300, 2], terrace_village: [400, 2], misty_bog: [500, 4], tree_tops: [500, 3], metalhead: [500, 1], wild_flight: [300],
    dream_weavers: [300, 3], dark_passage: [500, 5], lofty_castle: [400, 3], haunted_towers: [500, 3], jacques: [500, 2], icy_flight: [300],
    gnorc_gnexus: [200, 2], gnorc_cove: [400, 2], twilight_harbor: [400, 2], gnasty_gnorc: [500], gnastys_loot: [2000],
};
const told = (n: number): string => (n < 1000 ? `${n}` : `${Math.floor(n / 1000)},${`${n % 1000}`.padStart(3, '0')}`);
const SECTIONS = ['First world', 'Second world', 'Third world', 'Fourth world', 'Fifth world', 'Last world'];

type Mission = Catalogue['missions'][number];

function missionOf(home: Spyro1Level, level: Spyro1Level, section: string): Mission {
    const [treasure, dragons = 0, eggs = 0] = SPYRO1_HOLDS[level.id] ?? [0];
    guard(treasure > 0, () => `nothing is known to be in ${level.id}`);
    const steps = [
        { id: 'treasure', label: `All ${told(treasure)} treasure`, done: { flag: spyro1FoundAll('treasure', level) } },
        ...(dragons > 0 ? [{ id: 'dragons', label: dragons === 1 ? 'The dragon' : `All ${dragons} dragons`, done: { flag: spyro1FoundAll('dragons', level) } }] : []),
        ...(eggs > 0 ? [{ id: 'eggs', label: eggs === 1 ? 'The egg' : `All ${eggs} eggs`, done: { flag: spyro1FoundAll('eggs', level) } }] : []),
    ];
    const isFlight = level.kind === 'flight';
    const isLoot = level.id === SPYRO1_LAST_GATE;
    return {
        id: `all_${level.id}`,
        title: isFlight ? `Clear all four kinds in ${level.name}` : `Find everything in ${level.name}`,
        group: 'side',
        section,
        where: level === home ? home.name : `${home.name}, the portal to ${level.name}`,
        ...(isFlight ? { detail: 'Each kind you clear pays once, and stays paid.' } : {}),
        ...(isLoot ? { needsText: '12,000 treasure, 80 dragons and 12 eggs' } : {}),
        done: steps.length === 1 ? { flag: spyro1FoundAll('treasure', level) } : { all: steps.map(({ done }): Condition => done) },
        progress: { counter: spyro1Count('treasure', level), target: treasure },
        ...(steps.length === 1 ? {} : { steps }),
        revealWhen: revealOf(home, level),
        ...(level === home ? {} : { pins: [{ pinId: `portal_${level.id}`, locationId: home.id }] }),
    };
}

/** The loot is told of once the last fight is won, as its gate is in Missions. */
function revealOf(home: Spyro1Level, level: Spyro1Level): Condition {
    const boss = spyro1Place('gnasty_gnorc');
    guard(boss !== undefined, 'the last world has lost its boss');
    return level.id === SPYRO1_LAST_GATE ? { flag: spyro1Over(boss) } : spyro1Told(home, level);
}

const byWorld = SPYRO1_WORLDS.flatMap(([home, ...levels], world) => {
    const section = SECTIONS[world];
    return home && section !== undefined ? [{ home, levels, section }] : [];
});

export const SPYRO1_SIDE: Pick<Catalogue, 'missions' | 'missionSections'> = {
    missions: byWorld.flatMap(({ home, levels, section }) => [home, ...levels].map(level => missionOf(home, level, section))),
    /* every game begins in the first, so it has nothing to hide */
    missionSections: byWorld.slice(1).map(({ home, section }) => ({ section, revealWhen: { flag: spyro1Visited(home) } })),
};
