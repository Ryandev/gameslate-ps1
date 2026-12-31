import { guardNotNull, type AssetOutput, type FloorplanDrawingOutput, type FloorplanLayer, type MapLayer } from '@mabelguide/sdk';
import { distinctTriangles, GROUND_OUTLINE, outlineOf, shadeRoom, type GroundTriangle } from '../height-shading.js';
import { fitTopDownSquare, padWithCalibration, pxAt, svgAt, type TopDownFit, type Vec3 } from '../topdown.js';
import { layOutSrLevels, type SrPlaced } from './layout.js';
import type { SrFace, SrLevel, SrRealm } from './level.js';
import { srRoom, type SrPlace } from './places.js';

/*
 * A place on the Map is its real ground seen from above, once for each side of the world. A spot is (x, height, y) of the game's own:
 * its height is its third number, and its second runs up the page.
 */
const HYSTERESIS_MS = 250;
/** Ground is what lies flatter than this: the upward share of a face's own direction. */
const FLAT = 0.5;
const [GROUND, WATER, WALL] = ['#33443c', '#2f6f8f', '#a9c4b4'];
/** The height a grey reaches as far as, and what a bridge must clear: Raziel is some 400 tall. */
const [REACH, CLEARANCE, STRETCH] = [2400, 500, 600];
const REALMS: readonly { readonly realm: SrRealm; readonly name: string }[] = [{ realm: 'material', name: 'Material realm' }, { realm: 'spectral', name: 'Spectral realm' }];

/** How much of a face looks up: 1 is a floor, 0 a wall, less a ceiling. */
export function upwardOf([a, b, c]: SrFace['corners']): number {
    const [p, q] = [[b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const, [c[0] - a[0], c[1] - a[1], c[2] - a[2]] as const];
    const [x, y, z] = [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
    return z / (Math.hypot(x, y, z) || 1);
}

interface Ground {
    readonly ground: readonly GroundTriangle[];
    readonly water: readonly GroundTriangle[];
}
function groundOf(placed: readonly SrPlaced[], realm: SrRealm): Ground {
    const faces = placed.flatMap(({ level, at }) => level.faces(realm).filter(f => upwardOf(f.corners) > FLAT).map(({ corners, isWater }) => {
        const spot = ([x, y, z]: Vec3): Vec3 => [x + at[0], z + at[2], y + at[1]];
        const [a, b, c] = corners;
        return { triangle: [spot(a), spot(b), spot(c)] satisfies GroundTriangle, isWater };
    }));
    const only = (isWater: boolean): GroundTriangle[] => distinctTriangles(faces.filter(f => f.isWater === isWater).map(f => f.triangle));
    return { ground: only(false), water: only(true) };
}

/** The place from above, its second number up the page. */
const flipped = ([x, y, z]: Vec3): Vec3 => [x, y, -z];

function drawingOf(fit: TopDownFit, { ground, water }: Ground): FloorplanDrawingOutput {
    const paths = (triangles: readonly GroundTriangle[]): string[] => triangles.map(t => `M${t.map(v => svgAt(fit, flipped(v))).join('L')}Z`);
    const fill = (colour: string, triangles: readonly GroundTriangle[]): FloorplanLayer[] => (triangles.length > 0 ? [{ fill: colour, paths: paths(triangles) }] : []);
    const edges = outlineOf(ground);
    const at = (v: Vec3): readonly [number, number] => pxAt(fit, flipped(v));
    const line = (stroke: string, strokeWidth: number): FloorplanLayer => ({ stroke, strokeWidth, lineCap: 'round', paths: edges.map(([a, b]) => `M${svgAt(fit, flipped(a))}L${svgAt(fit, flipped(b))}`) });
    return {
        width: fit.width, height: fit.height,
        ...shadeRoom({
            at, ground, edges, reach: REACH, bridge: { clearance: CLEARANCE, stretch: STRETCH },
            floor: fill(GROUND, ground), over: fill(WATER, water), walls: edges.length > 0 ? [line(GROUND_OUTLINE, 2), line(WALL, 1)] : [],
        }),
    };
}

/** A place's drawings, and the place itself: both sides in one frame, so nothing jumps as he shifts. */
export function srPlaceOutputs(place: SrPlace, levels: readonly SrLevel[]): AssetOutput[] {
    const { placed } = layOutSrLevels(levels);
    const sides = REALMS.map(({ realm, name }) => ({ realm, name, ...groundOf(placed, realm) }));
    const fit = fitTopDownSquare(sides.flatMap(s => [...s.ground, ...s.water]).flatMap(t => t.map(flipped)));
    const layers = sides.map(({ realm, name }, i): MapLayer => {
        const id = `${place.id}-${realm}`;
        const rooms = placed.map(({ level, at }) => ({ room: srRoom(level.id, realm === 'spectral'), at }));
        return {
            id, name, priority: i + 1, rooms: rooms.map(r => r.room), svg: `maps/${id}.svg`,
            affine: [fit.scale, 0, fit.dx, 0, -fit.scale, fit.dz], viewBox: [fit.width, fit.height], headingOffsetDeg: 0, headingSign: 1,
            roomShift: Object.fromEntries(rooms.map(({ room, at }) => [String(room), [at[0], at[1]]])),
            landmarks: padWithCalibration(fit, [], `cal_${id}`).map(pin => ({ ...pin, world: flipped(pin.world) })),
        };
    });
    const [first] = layers;
    guardNotNull(first?.viewBox, () => `${place.name} has no sides`);
    return [
        ...sides.map((side, i): AssetOutput => ({ kind: 'floorplan', id: layers[i]?.id ?? '', drawing: drawingOf(fit, side) })),
        { kind: 'location', id: place.id, location: { name: place.name, map: { viewBox: first.viewBox, hysteresisMs: HYSTERESIS_MS, layers } } },
    ];
}
