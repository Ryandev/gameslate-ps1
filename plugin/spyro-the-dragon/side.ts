import { guard, type Catalogue, type Condition } from '@mabelguide/sdk';
import { spyro1Told } from './guide.js';
import { SPYRO1_HOLDS, SPYRO1_LAST_GATE, SPYRO1_WORLDS, spyro1Count, spyro1FoundAll, spyro1Over, spyro1Place, spyro1Visited, type Spyro1Level } from './places.js';

/*
 * Side Quests: everything there is to find in each level, and all four kinds of target in each flight. What he has of it is the game's own
 * count, against the game's own number of what there is.
 */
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
