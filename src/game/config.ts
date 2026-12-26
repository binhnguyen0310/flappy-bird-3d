/**
 * Central gameplay & visual configuration for Flappy Bird 3D (Voxel Edition).
 * Tweak gravity, flapImpulse, pipeGap, and scrollSpeed here to tune game feel.
 */
export const GAME_CONFIG = {
  // === Physics ===
  gravity: -26.0, // Downward acceleration (units/s^2)
  flapImpulse: 9.8, // Upward velocity impulse per flap (units/s)
  maxFallSpeed: -19.0, // Terminal falling velocity (units/s)
  maxRiseSpeed: 13.0, // Upper clamp for rising velocity (units/s)

  // === World & Scroll ===
  scrollSpeed: 12.5, // Forward speed of pipes & ground (units/s)
  groundY: 0, // Surface height of the ground blocks
  ceilingY: 16.0, // Soft/hard upper boundary height
  startBirdY: 7.8, // Initial resting altitude of the bird

  // === Bird Hitbox ===
  birdRadius: 0.56, // Sphere collision radius

  // === Pipes ===
  pipeGap: 4.9, // Vertical opening height between lower & upper pipes
  pipeWidth: 3.3, // Horizontal width along X
  pipeDepth: 2.6, // Thickness along Z
  pipeSpacing: 18.5, // Distance between consecutive pipe pairs along Z
  pipeSpawnZ: -102, // Far spawn distance along -Z
  pipeFirstZ: -44, // Distance of the very first pipe when starting
  pipeDespawnZ: 20, // Recycle pipes after passing behind the camera
  pipeGapMinY: 4.2, // Lowest allowed gap center Y
  pipeGapMaxY: 11.4, // Highest allowed gap center Y
  pipeMaxStepY: 4.2, // Max vertical delta between consecutive gap centers

  // === Moving Pipes (activates at score >= 50) ===
  movingPipesScoreThreshold: 50, // Score milestone to enable vertical pipe oscillation
  movingPipeAmplitude: 1.85, // Max vertical oscillation offset from base gap center (units)
  movingPipeSpeed: 1.75, // Sine wave angular frequency (rad/s)
  movingPipePhaseStep: 1.25, // Base phase offset between consecutive pipe pairs (rad)
  movingPipePhaseJitter: 0.7, // Extra random phase variation per recycled pipe (rad)
  movingPipeRampDuration: 1.4, // Smooth ease-in duration when active pipes start moving (s)
  movingPipeSafeMargin: 1.15, // Extra clearance from ground/ceiling for the gap opening
  movingPipeNoticeDuration: 2.6, // Toast notification duration when reaching the threshold (s)

  // === Depth & Fog ===
  fogColor: '#bfe2ff',
  skyTopColor: '#4fa3f7',
  skyHorizonColor: '#d9eeff',
  fogNear: 30,
  fogFar: 110,

  // === Camera Presets ===
  thirdPersonOffset: { x: 1.55, y: 0.72, z: 8.4 },
  thirdPersonLookAheadZ: -24,
  thirdPersonLookOffsetY: 0.2,
  thirdPersonFov: 56,

  debug2DOffset: { x: 31, y: 8.0, z: -13 },
  debug2DLookAt: { x: 0, y: 8.0, z: -13 },
  debug2DFov: 42,

  cameraLerpSpeed: 6.2, // Smooth follow stiffness (higher = snappier)
  cameraModeLerpSpeed: 8.5, // Smooth transition speed when pressing V

  // === Feedback ===
  hitShakeIntensity: 0.65,
  hitShakeDecay: 8.5,
  gameOverInputCooldown: 0.35, // Prevent accidental instant restart on impact tap
} as const;

export const STORAGE_KEYS = {
  highScore: 'flappy_bird_3d_voxel_high_score_v1',
  muted: 'flappy_bird_3d_voxel_muted_v1',
} as const;

export const MEDAL_THRESHOLDS = {
  bronze: 5,
  silver: 12,
  gold: 25,
  diamond: 40,
} as const;
