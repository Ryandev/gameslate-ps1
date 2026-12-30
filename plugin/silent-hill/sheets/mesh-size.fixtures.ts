import { parseMesh } from '@mabelguide/sdk';

const VERTEX_BYTES = 36;

/** How wide and how high a mesh is, as the app measures one to tell a picture lying flat. */
export function sizeOf(data: Uint8Array): { readonly width: number; readonly height: number } {
    const mesh = parseMesh(data);
    const view = new DataView(mesh.vertices.buffer, mesh.vertices.byteOffset);
    const spread = (byte: number): number => {
        const all = Array.from(mesh.indices ?? [], i => view.getFloat32(i * VERTEX_BYTES + byte, true));
        return Math.max(...all) - Math.min(...all);
    };
    return { width: Math.max(spread(0), spread(8)), height: spread(4) };
}
