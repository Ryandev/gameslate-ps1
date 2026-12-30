import type { AssetOutput } from '@mabelguide/sdk';
import { HOME, renderFigures, turnXyz, type ModelFace } from '../model-render.js';
import type { PsxDisc } from '../psx-iso.js';
import { psxIconOutput } from '../psx-tim.js';
import type { VsPersonId } from './manual-text.js';
import { readVsShape, vsCutsceneMovements, vsPose } from './models.js';

/*
 * The Characters' pictures. The game paints no one's face, so each is drawn from the model the
 * game itself shows, as it stands at rest: head to waist, but for the two who share a picture. The zones' own unit lists name the shapes of
 * those who fight or stand in them. Callo, Hardin, Samantha and the Duke are in no named unit: their
 * scenes load their shapes, or the same person hurt or changed (portraits.test.ts; Samantha's two
 * shapes were matched by eye).
 */

export const VS_PORTRAITS_ID = 'portraits';

interface Figure {
    /** OBJ/<shape>.SHP */
    readonly shape: string;
    /** The file in OBJ whose first movement it stands in. */
    readonly movements: string;
    /** How far round to face us, in 4096ths, for the ones who rest side-on. */
    readonly turned: number;
}

const figure = (shape: string, movements: string, turned = 0): Figure => ({ shape, movements: `${shape}${movements}.SEQ`, turned });

const SIDE_ON = -396;

export const VS_FIGURES: Readonly<Record<VsPersonId, readonly Figure[]>> = {
    ashley: [figure('00', '_COM')],
    callo: [figure('03', '_COM')],
    sydney: [figure('83', '_BT2')],
    guildenstern: [figure('01', '_COM')],
    /* he only sits, in one cutscene, whose file holds how */
    bardorba: [{ shape: '70', movements: 'E047.ESQ', turned: 0 }],
    hardin: [figure('82', '_COM')],
    joshua: [figure('04', '_COM')],
    samantha: [figure('0B', '_BT9', SIDE_ON)],
    duane: [figure('51', '_BT6')],
    rosencrantz: [figure('02', '_BT2')],
    /* 52, whom you fight, is the same man bleeding */
    grissom: [figure('A7', '_BT6')],
    'tieger-neesa': [figure('09', '_BT5'), figure('0A', '_BT1', SIDE_ON)],
};

const people = Object.keys(VS_FIGURES).filter((id): id is VsPersonId => id in VS_FIGURES);

export const vsPortraitIcon = (id: VsPersonId): string => `vs_person_${id}`;

const PICTURE_SIZE = 128;
/* a whole figure is a sliver in Ref's rows; in the pair's narrower halves the width sets the size, and their legs show */
const TO_THE_WAIST = 0.5;

export function vsPortraitOutputs(disc: Pick<PsxDisc, 'findFile' | 'readRange'>): AssetOutput[] {
    const read = (name: string): Uint8Array => {
        const entry = disc.findFile(`OBJ/${name}`);
        if (!entry) throw new Error(`OBJ/${name} is missing on disc`);
        return disc.readRange(entry.lba, entry.size);
    };
    const standing = ({ shape, movements, turned }: Figure): ModelFace[] => {
        const model = readVsShape(read(`${shape}.SHP`));
        const file = read(movements);
        const own = movements.endsWith('.ESQ') ? vsCutsceneMovements(file, parseInt(shape, 16)) : file;
        return model.faces(vsPose(model, own, { ...HOME, turn: turnXyz([0, turned, 0]) }));
    };
    return people.map(id => {
        const figures = VS_FIGURES[id].map(standing);
        const { width, height, pixels } = renderFigures(figures, { size: PICTURE_SIZE, columns: figures.length, turned: 0, shown: TO_THE_WAIST });
        return psxIconOutput(vsPortraitIcon(id), pixels, width, height, 1);
    });
}
