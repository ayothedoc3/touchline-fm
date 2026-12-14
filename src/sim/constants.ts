// All distances in metres, times in seconds. Pitch centre is (0, 0); x runs goal to goal,
// y runs touchline to touchline, z is height above the grass.

/** Fixed simulation step. Everything in src/sim advances in these units. */
export const DT = 1 / 20;
/** Ball physics runs in smaller steps so fast shots don't skip past players or lines. */
export const BALL_SUBSTEPS = 4;

export const PITCH_LENGTH = 105;
export const PITCH_WIDTH = 68;
export const HALF_X = PITCH_LENGTH / 2;
export const HALF_Y = PITCH_WIDTH / 2;

export const GOAL_HALF_WIDTH = 7.32 / 2;
export const GOAL_HEIGHT = 2.44;
export const GOAL_DEPTH = 2;
export const PENALTY_AREA_DEPTH = 16.5;
export const PENALTY_AREA_HALF_WIDTH = 40.32 / 2;
export const GOAL_AREA_DEPTH = 5.5;
export const GOAL_AREA_HALF_WIDTH = 18.32 / 2;
export const PENALTY_SPOT_DISTANCE = 11;
export const CENTER_CIRCLE_RADIUS = 9.15;

export const BALL_RADIUS = 0.11;
export const GRAVITY = 9.81;
/** Constant deceleration of a rolling ball on grass (m/s^2). */
export const ROLL_DECEL = 1.6;
/** Quadratic air drag coefficient (per metre). */
export const AIR_DRAG = 0.008;
export const BOUNCE_RESTITUTION = 0.55;
/** Fraction of horizontal speed kept on each bounce. */
export const BOUNCE_FRICTION = 0.8;
export const MAX_KICK_SPEED = 32;

/** How close (horizontally) a player must be to take a loose ball. */
export const CONTROL_RADIUS = 0.85;
/** Outfield players can't control a ball above this height yet (no headers in the MVP). */
export const CONTROL_HEIGHT = 1.0;
/** Distance in front of the carrier where the ball sits while dribbling. */
export const DRIBBLE_OFFSET = 0.45;
export const PLAYER_ACCEL = 7;
export const PLAYER_SEPARATION = 1.0;
export const TACKLE_RANGE = 1.3;

export const DEFAULT_HALF_LENGTH = 45 * 60;
export const KICKOFF_PAUSE = 1.5;
export const GOAL_PAUSE = 4;
export const RESTART_PAUSE = 1.5;
export const HALFTIME_PAUSE = 3;

/** The rolling replay hash folds in the full state every this many ticks. */
export const HASH_INTERVAL = 20;
