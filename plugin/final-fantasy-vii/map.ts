import type { AssetOutput, Camera, MapLandmark } from '@mabelguide/sdk';
import type { GroundTriangle } from '../height-shading.js';
import { paintedCameraMatrix, paintedFloor, paintedPicture, type PaintedCamera, type PaintedFloor } from '../painted-room.js';
import type { Ff7Frame, Ff7Picture } from './background.js';
import { readFf7FieldFinds } from './field-finds.js';
import { readFf7People } from './field-people.js';
import type { Ff7Camera, Ff7Field, FieldPoint } from './field-file.js';
import { ff7WayPin, ff7WaysOut, isFf7WayStanding, readFf7Ways, type Ff7Beyond } from './field-ways.js';
import { ff7FindPins } from './find-pins.js';
import { FF7_REGISTRY_LOCATIONS, FF7_WORLD_ID, ff7IsWorldField } from './places.js';
import { ff7BossPins } from './bosses.js';
import { withFf7People } from './people-pins.js';
import { ff7QuestPins } from './quest-pins.js';
import { withFf7Goals } from './step-goals.js';

/*
 * A field on the Map, seen as the game shows it: its painted picture, with the player, exits and notes
 * placed through the camera it was painted from (the layer's `camera`, FF7-04).
 *
 * The state's place is (x, height, y) of the game's own, so height is up. The camera takes a spot to
 * the screen as the console's own does: turned, moved, then `zoom` times across and down over how far
 * off it is, from the middle of the picture. That the picture's (0, 0) is that middle is the wiki's
 * word; only a disc can show it (README, "When the disc is there").
 *
 * `affine` is the field from above, y up the page. A facing counts from 0 down the page and against
 * the clock, 256 to a turn: worked out from how the decomp's `FieldEntityDirByVec` turns a step into
 * one, and to be seen on a run.
 */
export const FF7_HEADING_OFFSET_DEG = 180;
export const FF7_HEADING_SIGN = -1;
/** The height difference where the app's grey stops changing; to be looked at on real fields. */
const HEIGHTS_REACH = 600;

/** The game's (x, y, z up) as the state gives a place. */
const placeOf = ([x, y, z]: FieldPoint): [number, number, number] => [x, z, y];

/** The camera, with the game's second and third numbers changed over: the state's second is the height, the game's third. */
function paintedBy({ turn, move, zoom }: Ff7Camera): PaintedCamera {
    const row = (i: 0 | 1 | 2) => [turn[i][0], turn[i][2], turn[i][1], move[i]] as const;
    return { rows: [row(0), row(1), row(2)], zoom };
}

/** The camera as the Map's layer carries it, for a drawing `scale` times the picture, its top left at (left, top). */
export const ff7CameraMatrix = (camera: Ff7Camera, where: Parameters<typeof paintedCameraMatrix>[1]): Camera => paintedCameraMatrix(paintedBy(camera), where);

/** Where a way out leads. The game gives a whole town one name, so a door within it can't go by the name alone. */
function wayOut(here: string, toField: number, nameOf: (field: number) => string): Pick<MapLandmark, 'label' | 'area'> {
    if (ff7IsWorldField(toField)) return { label: `To ${FF7_REGISTRY_LOCATIONS[FF7_WORLD_ID]}`, area: FF7_WORLD_ID };
    const there = nameOf(toField);
    return { label: there === here ? `Another part of ${here}` : `To ${there}`, area: `field-${toField}` };
}

/** The ways out of the field's own table, then those its scripts make. */
function exitPins(field: number, { exits, script }: Pick<Ff7Field, 'exits' | 'script'>, beyond: Ff7Beyond): MapLandmark[] {
    const pin = (id: string, toField: number, spot: FieldPoint): MapLandmark => ({
        id,
        /* its name waits until the player has been there */
        ...wayOut(beyond.nameOf(field), toField, beyond.nameOf),
        world: placeOf(spot),
        kind: 'exit',
    });
    const inTable = exits.map(({ slot, line: [a, b], toField }) => ({ slot, toField, spot: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2] as const }));
    return [
        ...inTable.filter(({ toField }) => isFf7WayStanding(field, toField)).map(({ slot, toField, spot }) => pin(`exit_f${field}_${slot}`, toField, spot)),
        ...ff7WaysOut(field, readFf7Ways(script), inTable, beyond).map(({ person, spot, toField }) => pin(ff7WayPin(field, person), toField, spot)),
    ];
}

/** For a field looked at alone. */
const ALONE: Ff7Beyond = { nameOf: field => `Field ${field}`, leadsTo: () => false };

export const ff7PictureOutput = (number: number, picture: Ff7Picture): AssetOutput => paintedPicture(`field-${number}`, picture, picture.pixels);

/** One field's floor, framed as its picture is: the outline of where one can walk, and its pins. */
export function ff7Floor(number: number, field: Ff7Field, frame: Ff7Frame, beyond: Ff7Beyond = ALONE): PaintedFloor {
    return paintedFloor({
        id: `field-${number}`,
        name: beyond.nameOf(number),
        rooms: [number],
        headingOffsetDeg: FF7_HEADING_OFFSET_DEG,
        headingSign: FF7_HEADING_SIGN,
        camera: paintedBy(field.cameras[0]),
        frame,
        ground: field.triangles.map(([a, b, c]): GroundTriangle => [placeOf(a), placeOf(b), placeOf(c)]),
        pins: withFf7Goals(number, withFf7People(number, [...exitPins(number, field, beyond), ...ff7FindPins(number, readFf7FieldFinds(field.script), placeOf), ...ff7BossPins(number, field.script, placeOf), ...ff7QuestPins(number, field.script, placeOf)], readFf7People(field.script), placeOf), field.script, placeOf),
        corner: `cal_f${number}`,
        heightsReach: HEIGHTS_REACH,
    });
}
