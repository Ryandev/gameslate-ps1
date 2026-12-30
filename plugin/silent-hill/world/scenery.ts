import type { ShPart, ShPlacedPiece } from './block.js';

/*
 * A square of rooms can hold more than its rooms: round the inside of the bus lie a street and a creature that only a
 * scene shows. What he can be in is the pieces that lie against one another round a door or an event.
 */
interface Extent {
    left: number;
    near: number;
    right: number;
    far: number;
}

function extentOf(parts: readonly ShPart[], { turn, move }: ShPlacedPiece): Extent {
    const [a = 0, b = 0, c = 0, , , , g = 0, h = 0, i = 0] = turn;
    const extent = { left: Infinity, near: Infinity, right: -Infinity, far: -Infinity };
    for (const { corners } of parts) {
        for (let n = 0; n < corners.length; n += 3) {
            const [x, y, z] = [corners[n] ?? 0, corners[n + 1] ?? 0, corners[n + 2] ?? 0];
            const [across, along] = [a * x + b * y + c * z + move[0], g * x + h * y + i * z + move[2]];
            extent.left = Math.min(extent.left, across);
            extent.right = Math.max(extent.right, across);
            extent.near = Math.min(extent.near, along);
            extent.far = Math.max(extent.far, along);
        }
    }
    return extent;
}

const isAgainst = (a: Extent, b: Extent): boolean => a.left <= b.right && b.left <= a.right && a.near <= b.far && b.near <= a.far;

const offFrom = ({ left, near, right, far }: Extent, [x, z]: readonly [number, number]): number => Math.hypot(Math.max(left - x, 0, x - right), Math.max(near - z, 0, z - far));

/** The pieces of a square in the clusters nearest its doors and events; all of them where it has none. */
export function shPiecesHeIsIn<Piece extends ShPlacedPiece>(placed: readonly Piece[], partsOf: (piece: Piece) => readonly ShPart[], spots: readonly (readonly [x: number, z: number])[]): readonly Piece[] {
    if (spots.length === 0) return placed;
    const clusters: { piece: Piece; extent: Extent }[][] = [];
    for (const piece of placed) {
        const one = { piece, extent: extentOf(partsOf(piece), piece) };
        const beside = clusters.filter(cluster => cluster.some(({ extent }) => isAgainst(extent, one.extent)));
        for (const cluster of beside) clusters.splice(clusters.indexOf(cluster), 1);
        clusters.push([one, ...beside.flat()]);
    }
    const off = (cluster: typeof clusters[number], spot: readonly [number, number]): number => cluster.reduce((least, { extent }) => Math.min(least, offFrom(extent, spot)), Infinity);
    const kept = new Set(spots.flatMap(spot => {
        const nearest = clusters.reduce((least, cluster) => Math.min(least, off(cluster, spot)), Infinity);
        return clusters.filter(cluster => off(cluster, spot) === nearest).flatMap(cluster => cluster.map(({ piece }) => piece));
    }));
    return placed.filter(piece => kept.has(piece));
}
