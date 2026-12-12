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
