import { AssetOutputSchema, type AssetOutput } from '@gameslate/sdk';

const BINARY_REF = 0;

/**
 * Whether an extractor's output passes the core's `AssetOutputSchema` check (substituting the
 * binary reference the sandbox swaps in for raw RGBA image pixel buffers).
 */
export const validOutput = (o: AssetOutput): boolean =>
    o.kind === 'image'
        ? o.pixels.length === o.width * o.height * 4 &&
          AssetOutputSchema.safeParse({ ...o, pixels: BINARY_REF }).success
        : AssetOutputSchema.safeParse(o).success;

/**
 * What the core's asset writer would refuse in one asset's outputs, beyond each output's own
 * shape: a location layer naming a floorplan the same asset doesn't build (the core's
 * `packages/daemon/src/assets/writer.ts`, `checkLayersBuilt`). An asset is written all or nothing,
 * so a layer drawing another asset's floorplan fails its whole asset (gameslate-ps1 0.4.3 built 4
 * of Symphony of the Night's 34).
 */
export function assetProblems(outputs: readonly AssetOutput[]): string[] {
    const problems: string[] = [];
    const floorplans = new Set(outputs.flatMap(o => (o.kind === 'floorplan' ? [`maps/${o.id}.svg`] : [])));
    for (const o of outputs) {
        if (!validOutput(o)) problems.push(`${o.kind} ${o.id}: fails the core's schema`);
        if (o.kind !== 'location') continue;
        for (const layer of o.location.map?.layers ?? [])
            if (!floorplans.has(layer.svg))
                problems.push(`${o.id}: layer ${layer.id} names ${layer.svg}, which this asset doesn't build`);
    }
    return problems;
}
