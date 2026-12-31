import { guardNotNull, type AssetOutput, type Bytes, type MapLayer } from '@mabelguide/sdk';
import { fitTopDownSquare, padWithCalibration } from '../topdown.js';
import { srFinds } from './finds.js';
import { layOutSrLevels } from './layout.js';
import type { SrLevel, SrRealm } from './level.js';
import { srGroundOf, srOutline } from './outline.js';
import { srRoom, type SrPlace } from './places.js';
import { srRender } from './render.js';
import { SR_METRE } from './spots.js';
import { srDrawnWhen, srSquaresOf, srStoreysOf } from './stacked.js';

/*
 * A place on the Map is its real ground seen from above, once for each side of the world. Render draws it as the game does, Outline
 * as shapes and heights.
 */
const HYSTERESIS_MS = 250;
const REALMS: readonly { readonly realm: SrRealm; readonly name: string }[] = [{ realm: 'material', name: 'Material realm' }, { realm: 'spectral', name: 'Spectral realm' }];

/** A place's drawings, and the place itself: both sides in one frame, so nothing jumps as he shifts. */
export function srPlaceOutputs(place: SrPlace, levels: readonly SrLevel[], picturesOf: (level: string) => Bytes): AssetOutput[] {
    const { placed } = layOutSrLevels(levels);
    const sides = REALMS.map(({ realm, name }) => ({ id: `${place.id}-${realm}`, realm, name, grounds: srGroundOf(placed, realm) }));
    const fit = fitTopDownSquare(sides.flatMap(s => s.grounds.flatMap(g => [...g.ground, ...g.water])).flat());
    const squares = placed.map(srSquaresOf);
    const [drawnWhen, storeys, finds] = [srDrawnWhen(placed, squares), srStoreysOf(squares), srFinds(placed)];
    const layers = sides.map(({ id, realm, name }, i): MapLayer => {
        const rooms = placed.map(({ level, at }) => ({ room: srRoom(level.id, realm === 'spectral'), at }));
        return {
            id, name, priority: i + 1, rooms: rooms.map(r => r.room), svg: `maps/${id}.svg`,
            affine: [fit.scale, 0, fit.dx, 0, fit.scale, fit.dz], viewBox: [fit.width, fit.height], headingOffsetDeg: 0, headingSign: 1,
            roomShift: Object.fromEntries(rooms.map(({ room, at }) => [String(room), [at[0] / SR_METRE, 0 - at[1] / SR_METRE]])),
            ...(Object.keys(drawnWhen).length > 0 ? { drawnWhen } : {}),
            landmarks: padWithCalibration(fit, finds, `cal_${id}`),
        };
    });
    const [first] = layers;
    guardNotNull(first?.viewBox, () => `${place.name} has no sides`);
    return [
        ...srRender(place.id, sides, placed, picturesOf),
        ...sides.map((side): AssetOutput => ({ kind: 'floorplan', id: side.id, drawing: srOutline(fit, side.grounds, storeys) })),
        { kind: 'location', id: place.id, location: { name: place.name, map: { viewBox: first.viewBox, hysteresisMs: HYSTERESIS_MS, layers } } },
    ];
}
