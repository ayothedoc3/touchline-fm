export interface Vec2 {
  x: number;
  y: number;
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export type TeamIndex = 0 | 1;
export type Role = 'GK' | 'DF' | 'MF' | 'FW';
export type FormationId = '4-4-2' | '4-3-3';

/** All ratings are 1-99. */
export interface Ratings {
  pace: number;
  passing: number;
  shooting: number;
  dribbling: number;
  tackling: number;
  keeping: number;
}

export interface PlayerData {
  name: string;
  number: number;
  role: Role;
  ratings: Ratings;
}

export interface TeamColors {
  shirt: string;
  shorts: string;
  keeper: string;
}

export interface TeamData {
  id: string;
  name: string;
  short: string;
  colors: TeamColors;
  /** 16 players: the first 11 start (GK, 4 DF, 4 MF, 2 FW), the rest are the bench. */
  squad: PlayerData[];
}

export interface RngState {
  seed: number;
}

export interface PlayerState {
  /** 0-10 are the home XI, 11-21 the away XI. */
  id: number;
  team: TeamIndex;
  /** Formation slot, 0 is always the goalkeeper. */
  slot: number;
  data: PlayerData;
  pos: Vec2;
  vel: Vec2;
  facing: Vec2;
  target: Vec2;
  /** Fraction of top speed the player is trying to move at this tick. */
  urgency: number;
  /** Seconds until the player may touch the ball again (after a kick, failed tackle, etc). */
  cooldown: number;
  /** Seconds until the ball carrier makes their next decision. */
  decisionTimer: number;
  dribbleDir: Vec2;
}

export interface BallState {
  /** z is the height of the bottom of the ball, so 0 means on the grass. */
  pos: Vec3;
  vel: Vec3;
  owner: number | null;
  /** True while a goalkeeper holds the ball in their hands. */
  held: boolean;
  lastTouch: number | null;
  lastTeam: TeamIndex | null;
  passBy: number | null;
  shotBy: number | null;
  intendedReceiver: number | null;
}

export interface TeamStats {
  goals: number;
  shots: number;
  onTarget: number;
  saves: number;
  passes: number;
  passesCompleted: number;
  tackles: number;
  possessionTicks: number;
  corners: number;
  throwIns: number;
  goalKicks: number;
}

export interface TeamState {
  data: TeamData;
  formation: FormationId;
  score: number;
  stats: TeamStats;
}

export type Phase = 'kickoff' | 'play' | 'dead' | 'halftime' | 'fulltime';
export type RestartType = 'kickoff' | 'throwin' | 'goalkick' | 'corner';

export interface Restart {
  type: RestartType;
  team: TeamIndex;
  spot: Vec2;
  /** Player id of the taker, or -1 when the kickoff hasn't been set up yet. */
  taker: number;
}

export type MatchEventType =
  | 'kickoff'
  | 'goal'
  | 'shot'
  | 'save'
  | 'halftime'
  | 'fulltime'
  | 'throwin'
  | 'goalkick'
  | 'corner'
  | 'formation';

export interface MatchEvent {
  tick: number;
  minute: number;
  type: MatchEventType;
  team?: TeamIndex;
  player?: number;
  text: string;
}

export interface FormationCommand {
  tick: number;
  team: TeamIndex;
  type: 'formation';
  formation: FormationId;
}

/** Commands are the only way to change a match from outside. They're logged so a match can be replayed. */
export type MatchCommand = FormationCommand;

export interface MatchConfig {
  seed: number;
  /** Length of each half in simulated seconds (45 * 60 for a real match). */
  halfLength: number;
}

export interface MatchState {
  config: MatchConfig;
  tick: number;
  half: 1 | 2;
  /** Seconds elapsed in the current half. */
  clock: number;
  phase: Phase;
  phaseTimer: number;
  restart: Restart | null;
  /** Restart taker who must pass (throw-ins, corners, goal kicks). */
  passOnly: number | null;
  teams: [TeamState, TeamState];
  players: PlayerState[];
  ball: BallState;
  rng: RngState;
  possessionTeam: TeamIndex;
  /** Seconds after a change of possession during which nobody can tackle (stops endless scrambles). */
  tackleGrace: number;
  firstKickoff: TeamIndex;
  events: MatchEvent[];
  pendingCommands: MatchCommand[];
  commandLog: MatchCommand[];
  /** Rolling replay hash. */
  hash: number;
}
