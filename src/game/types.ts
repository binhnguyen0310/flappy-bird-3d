export type GamePhase = 'start' | 'playing' | 'paused' | 'revive' | 'gameover' | 'victory';

export type CameraMode = 'third-person' | 'debug-2d';

export type MedalTier = 'none' | 'bronze' | 'silver' | 'gold' | 'diamond';

export type CharacterId = 'mario' | 'luigi' | 'peach' | 'bowser' | 'yoshi';

export type SpawnStyle = 'burrow' | 'tree' | 'mound';

export type RoadmapStage =
  | 'basic'
  | 'warning'
  | 'ambush-1'
  | 'rest-moving'
  | 'ambush-2'
  | 'fire-climax'
  | 'victory';

export type DeathReason = 'pipe' | 'ground' | 'projectile' | 'fire' | null;

export interface StageNotice {
  id: number;
  text: string;
  tone: 'amber' | 'danger' | 'info' | 'fire';
}

export interface AABB {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export interface Sphere {
  x: number;
  y: number;
  z: number;
  radius: number;
}

export interface PipeBounds {
  top: AABB;
  bottom: AABB;
}

export interface GameSnapshot {
  phase: GamePhase;
  cameraMode: CameraMode;
  score: number;
  highScore: number;
  isNewBest: boolean;
  muted: boolean;
  deathReason: DeathReason;
  deathDetail: string | null;
  scoreTick: number; // Increments on each score to trigger HUD pop animation
  medal: MedalTier;
  stage: RoadmapStage;
  movingPipesActive: boolean;
  showMovingPipesNotice: boolean;
  stageNotice: StageNotice | null;
  fireColumnsSpawned: number;
  fireColumnsTotal: number;
  activeCharacter: CharacterId | null;
  revivesRemaining: number;
  maxRevives: number;
  reviveHoverTimer: number;
  invincibleActive: boolean;
  timeScale: number;
}

