import type { FormationId, Role } from './types';

/**
 * A formation slot in the team's own frame: x runs 0 (own goal line) to 1 (opponent's goal line),
 * y runs -1 to 1 across the pitch. These are the shapes with the ball near the halfway line;
 * the AI shifts and stretches them with the ball (see anchorFor in ai.ts).
 */
export interface Slot {
  x: number;
  y: number;
  role: Role;
}

const GK: Slot = { x: 0.03, y: 0, role: 'GK' };
const BACK_FOUR: Slot[] = [
  { x: 0.22, y: -0.68, role: 'DF' },
  { x: 0.2, y: -0.24, role: 'DF' },
  { x: 0.2, y: 0.24, role: 'DF' },
  { x: 0.22, y: 0.68, role: 'DF' },
];

export const FORMATIONS: Record<FormationId, readonly Slot[]> = {
  '4-4-2': [
    GK,
    ...BACK_FOUR,
    { x: 0.42, y: -0.72, role: 'MF' },
    { x: 0.4, y: -0.22, role: 'MF' },
    { x: 0.4, y: 0.22, role: 'MF' },
    { x: 0.42, y: 0.72, role: 'MF' },
    { x: 0.6, y: -0.18, role: 'FW' },
    { x: 0.6, y: 0.18, role: 'FW' },
  ],
  '4-3-3': [
    GK,
    ...BACK_FOUR,
    { x: 0.38, y: -0.42, role: 'MF' },
    { x: 0.35, y: 0, role: 'MF' },
    { x: 0.38, y: 0.42, role: 'MF' },
    { x: 0.6, y: -0.66, role: 'FW' },
    { x: 0.64, y: 0, role: 'FW' },
    { x: 0.6, y: 0.66, role: 'FW' },
  ],
};

export const FORMATION_IDS = Object.keys(FORMATIONS) as FormationId[];

export function isFormationId(v: string | null | undefined): v is FormationId {
  return v !== null && v !== undefined && v in FORMATIONS;
}
