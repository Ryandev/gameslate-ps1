import { psxTheme } from '../psx-theme.js';

const BASE = '#241a38';
const theme = psxTheme({ base: BASE, accent: '#e8b84a', page: ['#6a4a9a', '#1b132b'] });
export const SPYRO1_LOOK = { ...theme, colors: { ...theme.colors, panelBg: BASE } };
/** The line drawing's colours. */
export const SPYRO1_INKS = { floor: '#4a3a6b', lid: '#63508a', edge: '#e6dcf5' } as const;
