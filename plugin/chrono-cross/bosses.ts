import type { AssetOutput } from '@gameslate/sdk';
import { placePoint, renderFaces, turnXyz, type ModelFace } from '../model-render.js';
import { psxIconOutput } from '../psx-tim.js';
import type { CcDiscFs } from './disc-fs.js';
import type { CcBossId } from './manual-text.js';
import { readCcModel } from './models.js';

/*
 * The Bosses' pictures. A boss fought alone under the name they join with shows the portrait
 * Characters gives them; every other, groups included, is drawn from the model it's fought as. The numbers are
 * the disc's own: battle.prg's table gives each enemy's model, the executable its name
 * (bosses.test.ts holds each to both).
 */

export const CC_BOSS_PICTURES_ID = 'boss-pictures';

/* Lynx, Viper and Radius are the people the roster's portraits show */
const PORTRAITS = {
    'lynx-manor': 'char_lynx',
    'viper-fort': 'char_viper',
    'lynx-fort': 'char_lynx',
    radius: 'char_radius',
} as const satisfies Partial<Record<CcBossId, string>>;

export type CcDrawnBossId = Exclude<CcBossId, keyof typeof PORTRAITS>;

interface BossPicture {
    /** Model numbers, left to right, then the next row. */
    readonly models: readonly number[];
    readonly columns: number;
    /** How far round to the left they're turned, in 4096ths. */
    readonly turned: number;
}

const FACING_US = 0;
const HALF_LEFT = 300;

const alone = (model: number, turned = HALF_LEFT): BossPicture => ({ models: [model], columns: 1, turned });

export const CC_BOSS_PICTURES: Readonly<Record<CcDrawnBossId, BossPicture>> = {
    'cape-howl': { models: [71, 70, 72], columns: 3, turned: FACING_US },
    'dead-head': alone(119),
    devas: { models: [83, 70, 102], columns: 3, turned: FACING_US },
    sage: alone(216),
    garai: alone(146),
    miguel: alone(153),
    'hells-cook': alone(158),
    grobyc: { models: [159, 160], columns: 2, turned: HALF_LEFT },
    /* Water, Earth, Green, Fire, Black and Sky, as the entry names them */
    dragons: { models: [172, 168, 180, 175, 173, 182], columns: 3, turned: HALF_LEFT },
    'dark-serge': alone(217),
    fate: alone(191),
    'dragon-god': alone(208),
    'time-devourer': alone(209),
};

const drawnBosses = Object.keys(CC_BOSS_PICTURES).filter((id): id is CcDrawnBossId => id in CC_BOSS_PICTURES);

const portraits: Readonly<Partial<Record<CcBossId, string>>> = PORTRAITS;
export const ccBossIcon = (id: CcBossId): string => portraits[id] ?? `boss_${id}`;

/** The bosses whose models Disc 1 leaves out. */
export const ONLY_ON_DISC_2: ReadonlySet<string> = new Set<CcDrawnBossId>(['fate', 'dragon-god']);

const PICTURE_SIZE = 128;
const MARGIN = 2;

/**
 * The pictures the given discs can make: without Disc 2, not the two only it holds. Any other
 * missing model fails.
 */
export function ccBossOutputs(discs: readonly CcDiscFs[]): AssetOutput[] {
    const out: AssetOutput[] = [];
    for (const id of drawnBosses) {
        const picture = CC_BOSS_PICTURES[id];
        const models = picture.models.map(model => {
            for (const disc of discs) {
                const faces = readCcModel(disc, model);
                if (faces) return faces;
            }
            return null;
        });
        if (models.every(m => m !== null)) out.push(bossOutput(ccBossIcon(id), picture, models));
        else if (!ONLY_ON_DISC_2.has(id) || discs.some(d => d.discNumber === 2)) throw new Error(`${id}'s model is missing from disc`);
    }
    return out;
}

function bossOutput(iconId: string, { columns, turned }: BossPicture, models: readonly ModelFace[][]): AssetOutput {
    const rows = Math.ceil(models.length / columns);
    /* people stand taller than wide, monsters fill a square */
    const cell = { width: Math.floor((PICTURE_SIZE * (rows > 1 ? 1.5 : 1)) / columns), height: Math.floor(PICTURE_SIZE / rows), margin: MARGIN };
    const [width, height] = [cell.width * columns, cell.height * rows];
    const pixels = new Uint8Array(width * height * 4);
    const view = { turn: turnXyz([0, turned, 0]), at: [0, 0, 0] } as const;
    models.forEach((faces, i) => {
        const drawn = renderFaces(
            faces.map(({ corners: [a, b, c], texel }): ModelFace => ({
                texel,
                corners: [{ ...a, point: placePoint(view, a.point) }, { ...b, point: placePoint(view, b.point) }, { ...c, point: placePoint(view, c.point) }],
            })),
            cell,
        );
        const [left, top] = [(i % columns) * cell.width, Math.floor(i / columns) * cell.height];
        for (let y = 0; y < cell.height; y++) pixels.set(drawn.subarray(y * cell.width * 4, (y + 1) * cell.width * 4), ((top + y) * width + left) * 4);
    });
    return psxIconOutput(iconId, pixels, width, height, 1);
}
