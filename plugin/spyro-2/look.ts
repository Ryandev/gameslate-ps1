import { psxTheme } from '../psx-theme.js';

const BASE = '#12323a';
const theme = psxTheme({ base: BASE, accent: '#ff9a4a', page: ['#28717a', '#0d2429'] });
export const SPYRO2_LOOK = { ...theme, colors: { ...theme.colors, panelBg: BASE } };
/** The line drawing's colours. */
export const SPYRO2_INKS = { floor: '#23525c', lid: '#357078', edge: '#dff3f0' } as const;
