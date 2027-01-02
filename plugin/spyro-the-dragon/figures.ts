/*! Derived from theMagicalKarp/open-spyro (CC0-1.0) */
import { actorLabelToSlug, guardNotNull, type AssetOutput } from '@mabelguide/sdk';
import { renderFigures } from '../model-render.js';
import type { SpyroLevelFile } from '../spyro/level-file.js';
import { spyroShapeFaces, spyroShineOf } from '../spyro/shapes.js';
import type { SpyroThing } from '../spyro/things.js';
import type { Spyro1Held } from './lists.js';
import { SPYRO1_FOES } from './notes/foes.js';
import { SPYRO1_BOSS_KINDS, SPYRO1_WORLDS, spyro1BossKey, spyro1Place, type Spyro1Level } from './places.js';

type Stands = Pick<SpyroThing, 'moves' | 'frame' | 'shines'>;

/* The picture of each enemy and boss: its own shape off the player's disc, as the game draws it close by, seen from in front and a little aside. */
const [SIZE, TURNED] = [128, 2348];
/** The kinds no level starts with, for they come about as the lamp turns a big one small: where that one is, and how they stand. The turtle shines as the big one does. */
const TURNED_SMALL: ReadonlyMap<number, { readonly from: number } & Stands> = new Map([[51, { from: 50, moves: 0, frame: 0, shines: 0 }], [54, { from: 53, moves: 0, frame: 0, shines: 1 }]]);
/** Who starts the level asleep, lying down or out of sight is drawn in another of its own moves (open-spyro's names for what each does). */
const STANDS_IN: ReadonlyMap<number, number> = new Map([[100, 2], [101, 2], [102, 2], [170, 2], [203, 2], [213, 1], [226, 5], [335, 1]]);

/** Kinds of one name are one creature with one card, and so one picture: the first of them has it. */
const firstOfName = new Map([...SPYRO1_FOES].reverse().map(([kind, { name }]) => [name, kind]));
export const SPYRO1_DRAWN: readonly number[] = [...firstOfName.values(), ...SPYRO1_BOSS_KINDS.values()];
/** The levels a kind is about in, in the game's order. */
export function spyro1LevelsOf(kind: number, held: readonly Spyro1Held[]): Spyro1Level[] {
    const named = SPYRO1_FOES.get(kind)?.name;
    const kinds = new Set([...SPYRO1_FOES].filter(([, { name }]) => name === named).map(([other]) => TURNED_SMALL.get(other)?.from ?? other));
    return held.filter(([, things]) => things.some(({ type }) => kinds.has(type))).map(([level]) => level);
}

const bossOf = (kind: number): Spyro1Level | undefined => [...SPYRO1_BOSS_KINDS].flatMap(([id, his]) => (his === kind ? [spyro1Place(id)] : []))[0];
/** The Map finds a mark's picture by the key of its card, so a picture is called that. */
function keyOf(kind: number): string {
    const [boss, foe] = [bossOf(kind), SPYRO1_FOES.get(kind)];
    if (boss) return spyro1BossKey(boss);
    guardNotNull(foe, `kind ${kind} has no name`);
    return actorLabelToSlug(foe.name);
}
/** Where each is drawn from: the first level it stands in, a boss his own. */
function homeOf(kind: number, held: readonly Spyro1Held[]): Spyro1Held | undefined {
    const from = TURNED_SMALL.get(kind)?.from ?? kind;
    const boss = bossOf(kind);
    return held.find(([level, things]) => (boss === undefined || level === boss) && things.some(({ type }) => type === from));
}

export const spyro1Figures = { id: (world: number): string => `enemy-pictures-${world + 1}`, parts: SPYRO1_WORLDS.length } as const;

/** The enemies who are first met in a world, each from the level it is first in. */
export function spyro1FigureParts(world: number, held: readonly Spyro1Held[], open: (level: Spyro1Level) => SpyroLevelFile): AssetOutput[] {
    const levels = new Map(SPYRO1_DRAWN.flatMap((kind): [number, Spyro1Held][] => {
        const home = homeOf(kind, held);
        guardNotNull(home, `nobody of kind ${kind} is in any level`);
        return [[kind, home]];
    }));
    return (SPYRO1_WORLDS[world] ?? []).flatMap(level => {
        const here = [...levels].filter(([, [home]]) => home === level);
        return here.length === 0 ? [] : figuresIn(open(level), here.map(([kind, [, things]]) => [kind, things]));
    });
}

function figuresIn(file: SpyroLevelFile, drawn: readonly (readonly [kind: number, things: readonly SpyroThing[]])[]): AssetOutput[] {
    const [shapes, memory, told] = [file.shapes(), file.pictures(), file.things()];
    return drawn.map(([kind, things]): AssetOutput => {
        const shape = shapes.get(kind);
        const stands: Stands | undefined = TURNED_SMALL.get(kind) ?? things.find(({ type }) => type === kind);
        guardNotNull(shape, `the level has no shape of kind ${kind}`);
        guardNotNull(stands, `nobody of kind ${kind} stands in the level`);
        const moves = STANDS_IN.get(kind);
        const pose = moves === undefined ? { moves: stands.moves, frame: stands.frame } : { moves, frame: 0 };
        const picture = renderFigures([spyroShapeFaces(shape, memory, { ...pose, shine: spyroShineOf(told, stands) })], { size: SIZE, columns: 1, turned: TURNED });
        return { kind: 'image', id: keyOf(kind), purpose: 'actor', encoding: { format: 'webp', lossless: true }, ...picture };
    });
}
