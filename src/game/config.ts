/**
 * Central gameplay & visual configuration for Flappy Bird 3D (Voxel Edition).
 * Tweak gravity, flapImpulse, pipeGap, and scrollSpeed here to tune game feel.
 */

/**
 * Debug helper to quickly jump to a specific score milestone when testing.
 * MUST remain 0 on main!
 */
export const DEBUG_START_SCORE = 0;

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

  // === Moving Pipes (active during scores 50–89, paused at 90+) ===
  movingPipesScoreThreshold: 50, // Score milestone to enable vertical pipe oscillation
  movingPipeAmplitude: 1.85, // Max vertical oscillation offset from base gap center (units)
  movingPipeSpeed: 1.75, // Sine wave angular frequency (rad/s)
  movingPipePhaseStep: 1.25, // Base phase offset between consecutive pipe pairs (rad)
  movingPipePhaseJitter: 0.7, // Extra random phase variation per recycled pipe (rad)
  movingPipeRampDuration: 1.4, // Smooth ease-in/out duration when moving pipes start or stop (s)
  movingPipeSafeMargin: 1.15, // Extra clearance from ground/ceiling for the gap opening
  movingPipeNoticeDuration: 2.8, // Toast notification duration when reaching stage milestones (s)

  // === Roadmap Milestones (0–100) ===
  warningScore: 20,
  ambushWave1Start: 21,
  ambushWave1End: 49,
  restStageStart: 50,
  restStageEnd: 60,
  ambushWave2Start: 61,
  ambushWave2End: 89,
  climaxStart: 90,
  climaxEnd: 99,
  victoryScore: 100,

  // === Ambush Characters & Projectiles ===
  characterWindupDuration: 0.4, // Telegraph glow/windup before throwing (s)
  characterEmergeDuration: 0.38, // Rise/peek animation before windup (s)
  characterRetreatDuration: 0.42, // Retract/fade after throwing (s)
  characterSpawnMinAheadZ: -38, // Closest spawn distance ahead of bird (-Z)
  characterSpawnMaxAheadZ: -28, // Farthest spawn distance ahead of bird (-Z)
  characterSideMinX: 6.4, // Clear of fence (5.2) yet clearly visible on screen
  characterSideMaxX: 7.9,
  characterMoundHeight: 2.5, // Raised dirt mound height for 'mound' spawn style
  projectileDespawnZ: 14, // Cleanup projectile behind camera
  projectilePipeClearanceZ: 4.5, // Avoid aiming projectile right inside a pipe gap
  projectileHitRadiusScale: 0.9, // Slight fairness forgiveness on projectile hitboxes

  // === Final Climax: 5 Fire Columns (scores 90–99) ===
  fireColumnTotalCount: 5,
  fireColumnTelegraphDuration: 0.5, // Mandatory exact 0.5s ground flash/crack warning
  fireColumnRiseDuration: 0.16, // Rapid upward blast duration (s)
  fireColumnHoldDuration: 1.15, // Active pillar burn duration (s)
  fireColumnFadeDuration: 0.35, // Collapse/fade duration (s)
  fireColumnHalfWidth: 1.15, // Half-width along X (matches visual pillar)
  fireColumnHalfDepth: 1.15, // Half-depth along Z (matches visual pillar)
  fireColumnHeight: 15.8, // Full vertical reach up near ceiling

  // === Stage Toast Durations ===
  stageNoticeDuration: 2.8,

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

  victoryCamOffset: { x: 0, y: 7.6, z: 10.6 },
  victoryCamLookAt: { x: 0, y: 5.5, z: -8.5 },
  victoryFov: 54,

  debug2DOffset: { x: 31, y: 8.0, z: -13 },
  debug2DLookAt: { x: 0, y: 8.0, z: -13 },
  debug2DFov: 42,

  cameraLerpSpeed: 6.2, // Smooth follow stiffness (higher = snappier)
  cameraModeLerpSpeed: 8.5, // Smooth transition speed when pressing V

  // === Feedback ===
  hitShakeIntensity: 0.65,
  hitShakeDecay: 8.5,
  fireShakeIntensity: 0.34,
  gameOverInputCooldown: 0.35, // Prevent accidental instant restart on impact tap

  // === 1-Time Revive ===
  revivesPerRun: 1,
  reviveHoverDuration: 0.5, // Brief safe hover buffer before gravity resumes (s)
  reviveInvincibilityDuration: 1.5, // Full collision immunity window from revive (s)
  revivePipeSafeBackOffset: 5.5, // Keep overlapping pipes safely ahead of bird on revive
  reviveHazardClearZMin: -18, // Clear approaching hazards in front of bird (-Z)
  reviveHazardClearZMax: 10, // Clear hazards behind/overlapping bird (+Z)

  // === Slow Motion Toggle ===
  defaultTimeScale: 1.0,
  slowTimeScale: 0.5,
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

export const CHARACTER_ORDER = ['mario', 'luigi', 'peach', 'bowser', 'yoshi'] as const;

export const AMBUSH_WAVE_1_SCORES: ReadonlySet<number> = new Set([
  21, 24, 27, 30,
  32, 34, 36, 38,
  41, 42, 43, 44, 45, 46, 47, 48, 49,
]);

export const AMBUSH_WAVE_2_SCORES: ReadonlySet<number> = new Set([
  61, 64, 67, 70,
  72, 74, 76, 78,
  81, 82, 83, 84, 85, 86, 87, 88, 89,
]);

