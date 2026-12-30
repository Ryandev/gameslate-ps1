import { extent, guard } from '@mabelguide/sdk';
import type { SotnPicture } from './pictures.js';

/*
 * An Enemy List page shows the enemy with what it throws and stray dots of its effects, drawn far
 * from it, and the picture has to hold them all, which left the enemy itself small (SOTN-152). Here
 * a picture keeps the enemy, with what is near it (a flail's ball, a skeleton's loose neck bones)
 * and every other body as large as a quarter of it, and is cut to that.
 */

/** How an enemy the rule doesn't fit is drawn: every part, its largest part, or that without its glow. */
export type SotnFigure = 'every-part' | 'body' | 'body-without-glow';

/** The enemies the rule doesn't fit, by their row of the enemy table, each with why. */
export const SOTN_FIGURES: ReadonlyMap<number, SotnFigure> = new Map([
    /* ENEMY_OUIJA_TABLE: its glass and vase float with the table and chair, all four the enemy */
    [0x0c1, 'every-part'],
    /* ENEMY_SPECTRAL_SWORD_NO2: a ring of weapons round its sword, some large enough to stay and some not */
    [0x081, 'every-part'],
    /* ENEMY_DEATH: the small scythes that fly round him are his, as that ring is the sword's */
    [0x164, 'every-part'],
    /* ENEMY_MERMAN: the water it leaps from is half its size */
    [0x01b, 'body'],
    /* ENEMY_FROZEN_SHADE: each shard of ice beside her is nearly as large as she is */
    [0x063, 'body'],
    /* ENEMY_FROZEN_HALF: snow fills the page, flake beside flake up to the figure */
    [0x0d9, 'body'],
    /* ENEMY_FAKE_GRANT: a dagger he isn't holding, as near him as a part of his own would be */
    [0x14e, 'body'],
    /* ENEMY_GREMLIN: a near-black glow twice its size, and flames beside that */
    [0x0e1, 'body-without-glow'],
    /* ENEMY_SALOME: a near-black ball behind her, larger than she is */
    [0x0e5, 'body-without-glow'],
]);

/* a part this share of the largest, or more, is another body of the enemy's */
const BODY_SHARE = 1 / 4;
/* a part no more than this share of the largest is a stray dot: out even where the picture stays as large */
const DOT_SHARE = 1 / 50;
/* a part with at most this many clear pixels between it and the enemy belongs to it */
const NEAR_PIXELS = 3;
/* the brightest channel of a near-black glow, of 255 */
const GLOW_MAX = 0x21;

const isOpaque = ({ pixels }: SotnPicture, i: number): boolean => pixels[i * 4 + 3] !== 0;

/** Calls `visit` with each of the up to eight neighbours of pixel `i`. */
function eachNeighbour({ width, height }: SotnPicture, i: number, visit: (next: number) => void): void {
    const x = i % width;
    const y = (i - x) / width;
    for (let ny = Math.max(0, y - 1); ny <= Math.min(height - 1, y + 1); ny++)
        for (let nx = Math.max(0, x - 1); nx <= Math.min(width - 1, x + 1); nx++)
            if (nx !== x || ny !== y) visit(ny * width + nx);
}

/** The picture's parts, each the pixels joined to one another, corners too; the largest first. */
function partsOf(picture: SotnPicture): number[][] {
    const seen = new Uint8Array(picture.width * picture.height);
    const parts: number[][] = [];
    for (let start = 0; start < seen.length; start++) {
        if (seen[start] === 1 || !isOpaque(picture, start)) continue;
        seen[start] = 1;
        const part = [start];
        /* the part grows as it is walked */
        for (const i of part)
            eachNeighbour(picture, i, next => {
                if (seen[next] === 1 || !isOpaque(picture, next)) return;
                seen[next] = 1;
                part.push(next);
            });
        parts.push(part);
    }
    return parts.sort((a, b) => b.length - a.length);
}

/** Which pixels belong with `bodies`: theirs, and those of parts near them or near a part that is. */
function withWhatIsNear(picture: SotnPicture, bodies: readonly number[][]): Uint8Array {
    const FAR = NEAR_PIXELS + 1;
    /* the clear pixels between each pixel and what belongs */
    const away = new Uint8Array(picture.width * picture.height).fill(FAR);
    const queue = bodies.flat();
    for (const i of queue) away[i] = 0;
    for (const i of queue)
        eachNeighbour(picture, i, next => {
            const steps = isOpaque(picture, next) ? 0 : (away[i] ?? FAR) + 1;
            if (steps >= (away[next] ?? 0)) return;
            away[next] = steps;
            queue.push(next);
        });
    return away.map((steps, i) => (steps === 0 && isOpaque(picture, i) ? 1 : 0));
}

function boxOf(kept: readonly number[], width: number) {
    const { min: left, max: right } = extent(
        kept.map(i => i % width),
        'the figure from side to side',
    );
    const { min: top, max: bottom } = extent(
        kept.map(i => Math.floor(i / width)),
        'the figure from top to bottom',
    );
    return { left, top, width: right - left + 1, height: bottom - top + 1 };
}

/** The pixels `kept` of a picture, cut to their box. */
export function cutTo(kept: readonly number[], from: { width: number; pixels: Uint8Array }): SotnPicture {
    const { left, top, width, height } = boxOf(kept, from.width);
    const pixels = new Uint8Array(width * height * 4);
    for (const i of kept) {
        const to = (Math.floor(i / from.width) - top) * width + (i % from.width) - left;
        pixels.set(from.pixels.subarray(i * 4, i * 4 + 4), to * 4);
    }
    return { width, height, pixels };
}

/* a picture is drawn as large as its longer side lets it be */
const longerSide = (kept: readonly number[], width: number): number => {
    const box = boxOf(kept, width);
    return Math.max(box.width, box.height);
};

function byRule(picture: SotnPicture, parts: readonly number[][]): SotnPicture {
    const largest = parts[0]?.length ?? 0;
    const near = withWhatIsNear(
        picture,
        parts.filter(p => p.length >= largest * BODY_SHARE),
    );
    const isNear = (part: readonly number[]) => near[part[0] ?? 0] === 1;
    const enemy = parts.filter(isNear).flat();
    const apart = parts.filter(p => !isNear(p) && p.length > largest * DOT_SHARE).flat();
    const all = [...enemy, ...apart];
    /* what it threw goes only when the enemy is drawn larger without it: the Axe Knight keeps his axe */
    return cutTo(longerSide(enemy, picture.width) < longerSide(all, picture.width) ? enemy : all, picture);
}

/** The picture without the near-black that reaches its clear surround. */
function withoutGlow(picture: SotnPicture): SotnPicture {
    const { width, height } = picture;
    const pixels = Uint8Array.from(picture.pixels);
    const isGlow = (i: number) => pixels.subarray(i * 4, i * 4 + 3).every(channel => channel <= GLOW_MAX);
    const onEdge = (i: number) => i < width || i >= width * (height - 1) || i % width === 0 || i % width === width - 1;
    const outside = new Uint8Array(width * height);
    const queue: number[] = [];
    const clear = (i: number) => {
        if (outside[i] === 1 || !(isGlow(i) || pixels[i * 4 + 3] === 0)) return;
        outside[i] = 1;
        pixels[i * 4 + 3] = 0;
        queue.push(i);
    };
    for (let i = 0; i < outside.length; i++) if (onEdge(i)) clear(i);
    for (const i of queue) {
        const x = i % width;
        for (const next of [x > 0 ? i - 1 : -1, x < width - 1 ? i + 1 : -1, i - width, i + width])
            if (next >= 0 && next < outside.length) clear(next);
    }
    return { width, height, pixels };
}

/** The enemy in its page's picture, cut to its own body and what belongs with it (SOTN-152). */
export function sotnEnemyFigure(picture: SotnPicture, figure?: SotnFigure): SotnPicture {
    if (figure === 'every-part') return picture;
    const parts = partsOf(picture);
    const [body] = parts;
    guard(body !== undefined, 'the picture shows nothing');
    if (figure === undefined) return parts.length === 1 ? picture : byRule(picture, parts);
    if (figure === 'body') return cutTo(body, picture);
    const bare = withoutGlow(cutTo(body, picture));
    const [unlit] = partsOf(bare);
    guard(unlit !== undefined, 'the picture is all glow');
    return cutTo(unlit, bare);
}
