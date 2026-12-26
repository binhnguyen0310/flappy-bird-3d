export type GamePhase = 'start' | 'playing' | 'paused' | 'gameover';

export type CameraMode = 'third-person' | 'debug-2d';

export type MedalTier = 'none' | 'bronze' | 'silver' | 'gold' | 'diamond';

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
  deathReason: 'pipe' | 'ground' | null;
  scoreTick: number; // Increments on each score to trigger HUD pop animation
  medal: MedalTier;
  movingPipesActive: boolean;
  showMovingPipesNotice: boolean;
}
