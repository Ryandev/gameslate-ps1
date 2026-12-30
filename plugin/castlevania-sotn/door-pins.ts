import { guardNotNull, type MapLandmark } from '@mabelguide/sdk';
import { walkthrough } from './guide/walkthrough.js';
import { PIN_CATEGORIES } from './pin-categories.js';
import type { SotnParsedZone } from './stage.js';

/*
 * The door Next's step sends the player through, marked on the Local map he is on (SOTN-158): the step's
 * own pin is on another area's map, and the door's was a "?" there, since the area behind it is unseen.
 * The mark is one more pin on the door, drawn only while Next is its step (sdk MAP-421). Its name says
 * nothing of where the door leads, so it is safe at every level. Which door is written by the areas
 * each side of it: no two areas have two doors between them, and where it is comes from the disc.
 */

/** A way from one area to the next, by their ids. */
type Door = readonly [from: string, to: string];

const WARP = 'castle-warp';

/** The doors each step's text goes through, in its order; a step that stays in its area has none. */
export const STEP_DOORS: Readonly<Record<string, readonly Door[]>> = {
    slogra_gaibon: [['castle-entrance', 'alchemy-laboratory']],
    first_maria: [['alchemy-laboratory', 'marble-gallery']],
    doppleganger10: [['marble-gallery', 'outer-wall']],
    meet_librarian: [['outer-wall', 'long-library']],
    maria_in_laboratory: [['outer-wall', WARP], [WARP, 'castle-entrance'], ['castle-entrance', 'alchemy-laboratory']],
    hippogryph: [['alchemy-laboratory', 'royal-chapel']],
    get_leap_stone: [['royal-chapel', 'castle-keep']],
    minotaur_werewolf: [['castle-keep', WARP], [WARP, 'outer-wall'], ['outer-wall', 'marble-gallery'], ['marble-gallery', 'olroxs-quarters'], ['olroxs-quarters', 'colosseum']],
    lesser_demon: [['olroxs-quarters', WARP], [WARP, 'outer-wall'], ['outer-wall', 'long-library']],
    get_gravity_boots: [[WARP, 'outer-wall'], ['outer-wall', 'marble-gallery']],
    olrox: [['marble-gallery', 'olroxs-quarters']],
    scylla: [['marble-gallery', 'underground-caverns']],
    cerberus: [['underground-caverns', 'abandoned-mine']],
    granfaloon: [['abandoned-mine', 'catacombs']],
    claim_silver_ring: [[WARP, 'castle-entrance'], ['castle-entrance', 'alchemy-laboratory'], ['alchemy-laboratory', 'royal-chapel']],
    holy_glasses: [['marble-gallery', 'center-cube']],
    throne_room: [[WARP, 'castle-keep']],
    ring_of_vlad: [['reverse-keep', 'reverse-clock-tower']],
    heart_of_vlad: [['reverse-clock-tower', 'reverse-keep'], ['reverse-keep', 'anti-chapel']],
    rib_of_vlad: [['anti-chapel', 'death-wings-lair']],
    tooth_of_vlad: [['death-wings-lair', 'black-marble-gallery'], ['black-marble-gallery', 'reverse-outer-wall']],
    eye_of_vlad: [['black-marble-gallery', 'reverse-caverns'], ['reverse-caverns', 'cave']],
    final_battle: [['black-marble-gallery', 'reverse-center']],
    get_spirit_orb: [['alchemy-laboratory', 'marble-gallery']],
    get_fire_of_bat: [['outer-wall', 'clock-tower']],
    get_power_of_mist: [['clock-tower', 'castle-keep']],
    beelzebub: [['black-marble-gallery', 'necromancy-laboratory']],
    trevor_grant_sypha: [['necromancy-laboratory', 'anti-chapel'], ['anti-chapel', 'reverse-colosseum']],
    galamoth: [['cave', 'floating-catacombs']],
};

interface MarkedDoor {
    readonly step: string;
    readonly from: string;
    readonly to: string;
    readonly goal: NonNullable<MapLandmark['goal']>;
}

const MARKED_DOORS: readonly MarkedDoor[] = walkthrough.chapters.flatMap(chapter =>
    chapter.steps.flatMap(({ id, pinId, locationId }) =>
        (STEP_DOORS[id] ?? []).map(([from, to]) => {
            guardNotNull(pinId, () => `${id} has doors and no pin of its own to go to`);
            guardNotNull(locationId, () => `${id} has doors and no place`);
            return { step: id, from, to, goal: { locationId, pinId } };
        }),
    ),
);

/** The marks for the doors out of `zone`: one for each step that goes through one. */
export function sotnDoorPins(
    zone: { readonly spec: Pick<SotnParsedZone['spec'], 'id'>; readonly exits: SotnParsedZone['exits'] },
    toWorld: (castleX: number, castleY: number) => MapLandmark['world'],
): MapLandmark[] {
    return zone.exits.flatMap(exit =>
        MARKED_DOORS.filter(d => d.from === zone.spec.id && d.to === exit.destZoneId).map(d => ({
            id: `door_${d.step}_${d.to}`,
            label: 'Door to take',
            world: toWorld(exit.castleX, exit.castleY),
            kind: 'exit',
            category: PIN_CATEGORIES.exits,
            goal: d.goal,
        })),
    );
}
