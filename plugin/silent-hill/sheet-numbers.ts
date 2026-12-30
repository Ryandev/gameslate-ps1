import { CONSTANTS } from './decomp-addresses.js';
import type { ShPlace } from './places.js';

/* The game's numbers for its paper maps, and which places each is of. */
const sheets = (first: number, last: number = first): readonly number[] => Array.from({ length: last - first + 1 }, (_, i) => first + i);

const OLD_TOWN = sheets(CONSTANTS.PaperMapIdx_OldTown);
const CENTRAL = sheets(CONSTANTS.PaperMapIdx_FogCentralTown);
const CENTRAL_CHANGED = sheets(CONSTANTS.PaperMapIdx_AltCentralTown);
const RESORT = sheets(CONSTANTS.PaperMapIdx_ResortTown);
export const SH_SCHOOL = sheets(CONSTANTS.PaperMapIdx_FogSchoolBF, CONSTANTS.PaperMapIdx_FogSchoolRF);
export const SH_SCHOOL_CHANGED = sheets(CONSTANTS.PaperMapIdx_AltSchoolBF, CONSTANTS.PaperMapIdx_AltSchoolRF);
export const SH_HOSPITAL = sheets(CONSTANTS.PaperMapIdx_FogHospitalBF, CONSTANTS.PaperMapIdx_FogHospital3F);
export const SH_HOSPITAL_CHANGED = sheets(CONSTANTS.PaperMapIdx_AltHospitalBF, CONSTANTS.PaperMapIdx_AltHospital3F);

/** The sheets of each place that has any. The changed form of a place has sheets, and marks, of its own. */
export const SH_PLACE_SHEETS: Partial<Readonly<Record<ShPlace, readonly number[]>>> = {
    'old-town-start': OLD_TOWN,
    cafe: OLD_TOWN,
    'old-town': OLD_TOWN,
    'old-town-indoors': OLD_TOWN,
    school: SH_SCHOOL,
    'school-other': SH_SCHOOL_CHANGED,
    'school-boiler': SH_SCHOOL_CHANGED,
    'school-after': SH_SCHOOL,
    church: OLD_TOWN,
    central: CENTRAL,
    police: CENTRAL,
    hospital: SH_HOSPITAL,
    'hospital-other': SH_HOSPITAL_CHANGED,
    'hospital-after': SH_HOSPITAL,
    'antique-shop': CENTRAL_CHANGED,
    'central-other': CENTRAL_CHANGED,
    'town-center': CENTRAL_CHANGED,
    'hospital-visit': SH_HOSPITAL_CHANGED,
    rooftop: CENTRAL_CHANGED,
    sewers: sheets(CONSTANTS.PaperMapIdx_FogSewer1F, CONSTANTS.PaperMapIdx_FogSewer2F),
    resort: RESORT,
    'resort-indoors': RESORT,
    motel: RESORT,
    'resort-other': RESORT,
    boat: RESORT,
    lighthouse: RESORT,
    'lake-sewers': sheets(CONSTANTS.PaperMapIdx_AltSewer),
};

export const shSheetsOf = (place: ShPlace): readonly number[] => SH_PLACE_SHEETS[place] ?? [];
