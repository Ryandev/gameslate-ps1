import type { GuideChapter } from './shape.js';
import { HOSPITAL_CHAPTERS } from './walkthrough-hospital.js';
import { LAKE_CHAPTERS } from './walkthrough-lake.js';
import { SCHOOL_CHAPTERS } from './walkthrough-school.js';

export const WALKTHROUGH: readonly GuideChapter[] = [...SCHOOL_CHAPTERS, ...HOSPITAL_CHAPTERS, ...LAKE_CHAPTERS];
