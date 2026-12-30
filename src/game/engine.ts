import * as THREE from 'three';
import { SoundEngine } from './audio';
import { computePipeBounds, isAlignedWithGap, isGroundCollision, sphereIntersectsAABB } from './collision';
import { DEBUG_START_SCORE, GAME_CONFIG } from './config';
import { ProgressionManager } from './progression';
import { AmbushSystem } from './scene/ambushSystem';
import { createVoxelBird, type VoxelBird } from './scene/birdMesh';
import { FireColumnSystem } from './scene/fireColumnSystem';
import { VoxelParticleSystem } from './scene/particles';
import { PipeFactory, type PipePairEntity } from './scene/pipeMeshes';
import { createVoxelTextures, type VoxelTextureSet } from './scene/textures';
import { VictoryCelebration } from './scene/victoryScene';
import { createVoxelWorld, type VoxelWorld } from './scene/worldMeshes';
import { getMedalTier, loadHighScore, loadMuted, saveHighScore, saveMuted } from './storage';
import type { CameraMode, DeathReason, GamePhase, GameSnapshot } from './types';

type SnapshotListener = (snapshot: GameSnapshot) => void;

const PIPE_POOL_COUNT = 7;

export class FlappyVoxelEngine {
  private readonly container: HTMLElement;
  private readonly onSnapshot: SnapshotListener;

  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly textures: VoxelTextureSet;
  private readonly world: VoxelWorld;
  private readonly bird: VoxelBird;
  private readonly pipeFactory: PipeFactory;
  private readonly particles: VoxelParticleSystem;
  private readonly progression: ProgressionManager;
  private readonly ambush: AmbushSystem;
  private readonly fireColumns: FireColumnSystem;
  private readonly victoryScene: VictoryCelebration;
  private readonly sound: SoundEngine;
  private readonly pipes: PipePairEntity[] = [];

  // Subtle horizontal debug altitude line shown only in 2D Debug mode
  private readonly debugAltitudeLine: THREE.Line;
  private readonly debugGroundLine: THREE.Line;

  // Game state
  private phase: GamePhase = 'start';
  private cameraMode: CameraMode = 'third-person';
  private score = DEBUG_START_SCORE;
  private highScore = loadHighScore();
  private isNewBest = false;
  private deathReason: DeathReason = null;
  private deathDetail: string | null = null;
  private scoreTick = 0;
  private movingPipesActive = false;
  private movingPipeNoticeTimer = 0;

  // Physics & timing state
  private birdY: number = GAME_CONFIG.startBirdY;
  private velocityY = 0;
  private flapAnimTimer = 0;
  private lastGapY: number = GAME_CONFIG.startBirdY;
  private movingPipeTime = 0;
  private lastPipePhase = 0;
  private gameOverCooldown = 0;
  private revivesRemaining: number = GAME_CONFIG.revivesPerRun;
  private reviveHoverTimer = 0;
  private invincibilityTimer = 0;
  private timeScale: number = GAME_CONFIG.defaultTimeScale;
  private gameElapsed = 0;

  // Camera smoothing & screen shake
  private readonly camCurrentPos = new THREE.Vector3();
  private readonly camTargetPos = new THREE.Vector3();
  private readonly camCurrentLook = new THREE.Vector3();
  private readonly camTargetLook = new THREE.Vector3();
  private shakeIntensity = 0;

  // Loop management
  private rafId: number | null = null;
  private lastTimestamp = 0;
  private elapsed = 0;
  private disposed = false;
  private resizeObserver: ResizeObserver | null = null;

  constructor(container: HTMLElement, onSnapshot: SnapshotListener) {
    this.container = container;
    this.onSnapshot = onSnapshot;
    this.sound = new SoundEngine(loadMuted());

    // === Renderer ===
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    container.appendChild(this.renderer.domElement);

    // === Scene & Fog ===
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(GAME_CONFIG.fogColor);
    this.scene.fog = new THREE.Fog(GAME_CONFIG.fogColor, GAME_CONFIG.fogNear, GAME_CONFIG.fogFar);

    // === Camera ===
    const aspect = (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(GAME_CONFIG.thirdPersonFov, aspect, 0.15, 240);

    // === Lighting (Crisp Minecraft Sunny Daylight) ===
    const hemiLight = new THREE.HemisphereLight('#d9efff', '#5e8c3b', 0.92);
    this.scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight('#fff5d6', 1.45);
    sunLight.position.set(16, 30, 14);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(2048, 2048);
    sunLight.shadow.camera.near = 2;
    sunLight.shadow.camera.far = 95;
    sunLight.shadow.camera.left = -28;
    sunLight.shadow.camera.right = 28;
    sunLight.shadow.camera.top = 26;
    sunLight.shadow.camera.bottom = -16;
    sunLight.shadow.bias = -0.0005;
    this.scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight('#9ed0ff', 0.42);
    rimLight.position.set(-14, 10, 22);
    this.scene.add(rimLight);

    // === World, Bird, Pipes & Particles ===
    this.textures = createVoxelTextures();
    this.world = createVoxelWorld(this.textures);
    this.scene.add(this.world.group);

    this.bird = createVoxelBird();
    this.bird.reset(this.birdY);
    this.scene.add(this.bird.root);
    this.scene.add(this.bird.groundShadow);

    // === 2D Debug Guide Lines (create before pipes so applyDebugVisibility is always ready) ===
    const altLineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 12),
      new THREE.Vector3(0, 0, -52),
    ]);
    const altLineMat = new THREE.LineBasicMaterial({
      color: '#00f0ff',
      transparent: true,
      opacity: 0.45,
    });
    this.debugAltitudeLine = new THREE.Line(altLineGeo, altLineMat);
    this.debugAltitudeLine.visible = false;
    this.scene.add(this.debugAltitudeLine);

    const groundLineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, GAME_CONFIG.groundY + 0.03, 18),
      new THREE.Vector3(0, GAME_CONFIG.groundY + 0.03, -80),
    ]);
    const groundLineMat = new THREE.LineBasicMaterial({
      color: '#ffdd44',
      transparent: true,
      opacity: 0.65,
    });
    this.debugGroundLine = new THREE.Line(groundLineGeo, groundLineMat);
    this.debugGroundLine.visible = false;
    this.scene.add(this.debugGroundLine);

    this.pipeFactory = new PipeFactory(this.textures);
    this.spawnInitialPipes();

    this.particles = new VoxelParticleSystem();
    this.scene.add(this.particles.group);

    this.progression = new ProgressionManager();
    this.ambush = new AmbushSystem(this.textures, this.particles, () => {
      this.sound.playThrow();
    });
    this.scene.add(this.ambush.group);

    this.fireColumns = new FireColumnSystem(this.particles, {
      onTelegraphSound: () => this.sound.playFireTelegraph(),
      onEruptSound: () => this.sound.playFireErupt(),
      onEruptShake: () => {
        this.shakeIntensity = Math.max(this.shakeIntensity, GAME_CONFIG.fireShakeIntensity);
      },
      onColumnSpawned: () => {
        this.progression.recordFireColumnSpawned();
        this.emitSnapshot();
      },
    });
    this.scene.add(this.fireColumns.group);

    this.victoryScene = new VictoryCelebration(this.particles);
    this.scene.add(this.victoryScene.group);

    // Initialize camera position instantly to avoid startup sweep
    this.computeDesiredCamera(this.camCurrentPos, this.camCurrentLook);
    this.camera.position.copy(this.camCurrentPos);
    this.camera.lookAt(this.camCurrentLook);

    // === Events ===
    this.bindEvents();
    this.emitSnapshot();

    // Start loop
    this.lastTimestamp = performance.now();
    this.rafId = window.requestAnimationFrame(this.tick);
  }

  private getMovingPipeBounds(): { safeMinY: number; safeMaxY: number; amplitude: number } {
    const halfGap = GAME_CONFIG.pipeGap * 0.5;
    const safeMinY = Math.max(
      GAME_CONFIG.pipeGapMinY,
      GAME_CONFIG.groundY + halfGap + GAME_CONFIG.movingPipeSafeMargin
    );
    const safeMaxY = Math.min(
      GAME_CONFIG.pipeGapMaxY,
      GAME_CONFIG.ceilingY - halfGap - GAME_CONFIG.movingPipeSafeMargin
    );
    const maxAllowedAmp = Math.max(0, (safeMaxY - safeMinY) * 0.5);
    const amplitude = Math.min(GAME_CONFIG.movingPipeAmplitude, maxAllowedAmp);
    return { safeMinY, safeMaxY, amplitude };
  }

  private nextPipePhase(useJitter = true): number {
    const jitter = useJitter ? Math.random() * GAME_CONFIG.movingPipePhaseJitter : 0;
    this.lastPipePhase += GAME_CONFIG.movingPipePhaseStep + jitter;
    return this.lastPipePhase;
  }

  private computeOscillatingGapY(pipe: PipePairEntity): number {
    const { safeMinY, safeMaxY, amplitude } = this.getMovingPipeBounds();
    const b = Math.max(0, Math.min(1, pipe.motionBlend));
    const easedBlend = b * b * (3 - 2 * b);
    const safeCenterMin = safeMinY + amplitude;
    const safeCenterMax = safeMaxY - amplitude;
    const clampedBase = Math.max(safeCenterMin, Math.min(safeCenterMax, pipe.baseGapCenterY));
    const center = pipe.baseGapCenterY + (clampedBase - pipe.baseGapCenterY) * easedBlend;
    const offset =
      Math.sin(this.movingPipeTime * GAME_CONFIG.movingPipeSpeed + pipe.phase) *
      amplitude *
      easedBlend;
    return Math.max(safeMinY, Math.min(safeMaxY, center + offset));
  }

  private nextGapCenterY(forMovingPipe = false): number {
    let min: number = GAME_CONFIG.pipeGapMinY;
    let max: number = GAME_CONFIG.pipeGapMaxY;
    if (forMovingPipe) {
      const { safeMinY, safeMaxY, amplitude } = this.getMovingPipeBounds();
      min = safeMinY + amplitude;
      max = safeMaxY - amplitude;
    }
    const maxStep = GAME_CONFIG.pipeMaxStepY;

    const rangeMin = Math.max(min, this.lastGapY - maxStep);
    const rangeMax = Math.min(max, this.lastGapY + maxStep);
    const safeLow = Math.min(rangeMin, rangeMax);
    const safeHigh = Math.max(rangeMin, rangeMax);
    const y = Math.max(min, Math.min(max, safeLow + Math.random() * (safeHigh - safeLow)));
    this.lastGapY = y;
    return y;
  }

  private spawnInitialPipes(): void {
    this.lastGapY = GAME_CONFIG.startBirdY;
    this.lastPipePhase = 0;
    for (let i = 0; i < PIPE_POOL_COUNT; i += 1) {
      const z = GAME_CONFIG.pipeFirstZ - i * GAME_CONFIG.pipeSpacing;
      const gapY = i === 0 ? GAME_CONFIG.startBirdY : this.nextGapCenterY(false);
      const phase = i === 0 ? 0 : this.nextPipePhase(false);
      const entity = this.pipeFactory.createPipePair(z, gapY);
      entity.configure(z, gapY, phase, 0);
      this.scene.add(entity.group);
      this.pipes.push(entity);
    }
    this.applyDebugVisibility();
  }

  private resetPipes(forMoving = false): void {
    this.lastGapY = GAME_CONFIG.startBirdY;
    this.lastPipePhase = 0;
    for (let i = 0; i < this.pipes.length; i += 1) {
      const z = GAME_CONFIG.pipeFirstZ - i * GAME_CONFIG.pipeSpacing;
      const gapY = i === 0 ? GAME_CONFIG.startBirdY : this.nextGapCenterY(forMoving);
      const phase = i === 0 ? 0 : this.nextPipePhase(false);
      this.pipes[i].group.visible = true;
      this.pipes[i].configure(z, gapY, phase, forMoving ? 1 : 0);
    }
  }

  private getPipeZs(): number[] {
    const zs: number[] = [];
    for (let i = 0; i < this.pipes.length; i += 1) {
      zs.push(this.pipes[i].z);
    }
    return zs;
  }

  private getSnapshot(): GameSnapshot {
    return {
      phase: this.phase,
      cameraMode: this.cameraMode,
      score: this.score,
      highScore: this.highScore,
      isNewBest: this.isNewBest,
      muted: this.sound.isMuted(),
      deathReason: this.deathReason,
      deathDetail: this.deathDetail,
      scoreTick: this.scoreTick,
      medal: getMedalTier(this.score),
      stage: this.progression ? this.progression.getStage() : ProgressionManager.resolveStage(this.score),
      movingPipesActive: this.movingPipesActive,
      showMovingPipesNotice: this.movingPipeNoticeTimer > 0,
      stageNotice: this.progression ? this.progression.getActiveNotice() : null,
      fireColumnsSpawned: this.progression ? this.progression.getFireColumnsSpawned() : 0,
      fireColumnsTotal: GAME_CONFIG.fireColumnTotalCount,
      activeCharacter: this.ambush ? this.ambush.getActiveCharacterId() : null,
      revivesRemaining: this.revivesRemaining,
      maxRevives: GAME_CONFIG.revivesPerRun,
      reviveHoverTimer: this.reviveHoverTimer,
      invincibleActive: this.invincibilityTimer > 0,
      timeScale: this.timeScale,
    };
  }

  private emitSnapshot(): void {
    this.onSnapshot(this.getSnapshot());
  }

  private applyDebugVisibility(): void {
    const isDebug = this.cameraMode === 'debug-2d';
    this.bird?.setDebugVisible(isDebug);
    if (this.debugAltitudeLine) {
      this.debugAltitudeLine.visible = isDebug;
    }
    if (this.debugGroundLine) {
      this.debugGroundLine.visible = isDebug;
    }
    for (let i = 0; i < this.pipes.length; i += 1) {
      this.pipes[i]?.setDebugVisible(isDebug);
    }
    this.ambush?.setDebugVisible(isDebug);
    this.fireColumns?.setDebugVisible(isDebug);
  }

  // === Public Actions (called by React UI or input handlers) ===

  public startGame(): void {
    this.sound.unlock();
    if (this.phase === 'playing') return;
    this.resetRunState();
    if (this.score >= GAME_CONFIG.victoryScore) {
      this.triggerVictory();
      return;
    }
    this.phase = 'playing';
    this.onRunEntered();
    this.performFlap();
    this.emitSnapshot();
  }

  public restartGame(): void {
    this.sound.unlock();
    this.resetRunState();
    if (this.score >= GAME_CONFIG.victoryScore) {
      this.triggerVictory();
      return;
    }
    this.phase = 'playing';
    this.onRunEntered();
    this.performFlap();
    this.emitSnapshot();
  }

  public toggleSlowMotion(): void {
    this.timeScale =
      this.timeScale < 1 ? GAME_CONFIG.defaultTimeScale : GAME_CONFIG.slowTimeScale;
    this.sound.unlock();
    this.sound.playClick();
    this.emitSnapshot();
  }

  /**
   * Uses the player's single revive for this run:
   * - Preserves exact score, roadmap stage, moving pipe state, and character rotation
   * - Moves bird to a safe central altitude & pushes overlapping pipes back without re-scoring
   * - Clears nearby projectiles & active/telegraphing fire columns
   * - Grants 0.5s hover reaction buffer + 1.5s full collision immunity
   */
  public reviveGame(): void {
    if (this.phase !== 'revive' || this.revivesRemaining <= 0) return;
    this.sound.unlock();

    this.revivesRemaining = Math.max(0, this.revivesRemaining - 1);
    this.deathReason = null;
    this.deathDetail = null;
    this.shakeIntensity = 0;
    this.gameOverCooldown = 0;

    // 1. Find closest upcoming unscored pipe (or closest pipe near z=0) for safe gap height
    let targetPipe: PipePairEntity | null = null;
    for (let i = 0; i < this.pipes.length; i += 1) {
      const p = this.pipes[i];
      if (!p.scored && (!targetPipe || p.z > targetPipe.z)) {
        targetPipe = p;
      }
    }

    const minSafeY = GAME_CONFIG.groundY + 2.8;
    const maxSafeY = GAME_CONFIG.ceilingY - 2.8;
    const safeY = targetPipe
      ? Math.max(minSafeY, Math.min(maxSafeY, targetPipe.gapCenterY))
      : GAME_CONFIG.startBirdY;

    // 2. If any pipe is overlapping/right beside z=0, push ALL pipes uniformly back along -Z
    //    (pipe.scored flags stay untouched so no pipe can ever double-score!)
    const dangerFrontZ = -(GAME_CONFIG.pipeDepth * 0.5 + GAME_CONFIG.revivePipeSafeBackOffset);
    const dangerRearZ = GAME_CONFIG.pipeDepth * 0.5 + 1.6;
    let maxBackShift = 0;
    for (let i = 0; i < this.pipes.length; i += 1) {
      const p = this.pipes[i];
      if (p.z > dangerFrontZ && p.z < dangerRearZ) {
        const needed = p.z - dangerFrontZ;
        if (needed > maxBackShift) maxBackShift = needed;
      }
    }
    if (maxBackShift > 0) {
      for (let i = 0; i < this.pipes.length; i += 1) {
        this.pipes[i].z -= maxBackShift;
        this.pipes[i].group.position.z = this.pipes[i].z;
      }
    }

    // 3. Clear immediate projectile & fire column threats around the revive spot
    this.ambush.clearNearbyHazards(
      GAME_CONFIG.reviveHazardClearZMin,
      GAME_CONFIG.reviveHazardClearZMax
    );
    this.fireColumns.clearNearbyHazards(
      GAME_CONFIG.reviveHazardClearZMin,
      GAME_CONFIG.reviveHazardClearZMax
    );

    // 4. Reset bird velocity, grant 0.5s hover buffer + 1.5s invincibility shield
    this.birdY = safeY;
    this.velocityY = 0;
    this.flapAnimTimer = 0;
    this.reviveHoverTimer = GAME_CONFIG.reviveHoverDuration;
    this.invincibilityTimer = GAME_CONFIG.reviveInvincibilityDuration;

    this.bird.root.position.set(0, this.birdY, 0);
    this.bird.setInvincible(true, this.elapsed);
    this.particles.emitScoreSparkle(0, this.birdY, 0);
    this.sound.playRevive();

    this.phase = 'playing';
    this.lastTimestamp = performance.now();
    this.emitSnapshot();
  }

  public declineRevive(): void {
    if (this.phase !== 'revive') return;
    this.phase = 'gameover';
    this.gameOverCooldown = GAME_CONFIG.gameOverInputCooldown;
    this.sound.playClick();
    this.emitSnapshot();
  }

  /**
   * Handles starting inside a mid-game roadmap stage when DEBUG_START_SCORE > 0.
   */
  private onRunEntered(): void {
    if (this.score >= GAME_CONFIG.climaxStart && this.score < GAME_CONFIG.victoryScore) {
      const due = this.progression.consumeDueFireColumns(this.score);
      for (let i = 0; i < due.length; i += 1) {
        this.fireColumns.scheduleColumn(due[i]);
      }
      this.sound.playWarning();
    } else if (this.score === GAME_CONFIG.warningScore) {
      this.sound.playWarning();
    } else if (ProgressionManager.isAmbushScore(this.score)) {
      const initial = this.progression.onScoreReached(this.score);
      if (initial.ambushCharacter && initial.spawnStyle) {
        this.ambush.spawnAmbush(
          initial.ambushCharacter,
          initial.spawnStyle,
          this.birdY,
          this.getPipeZs()
        );
      }
    }
  }

  public flap(): void {
    this.sound.unlock();
    if (this.phase === 'start') {
      this.startGame();
      return;
    }
    if (this.phase === 'revive' && this.gameOverCooldown <= 0) {
      this.reviveGame();
      return;
    }
    if (this.phase === 'playing') {
      // Pressing flap during the 0.5s revive hover ends the buffer immediately and flaps cleanly
      if (this.reviveHoverTimer > 0) {
        this.reviveHoverTimer = 0;
        this.performFlap();
        this.emitSnapshot();
        return;
      }
      this.performFlap();
      return;
    }
    if ((this.phase === 'gameover' || this.phase === 'victory') && this.gameOverCooldown <= 0) {
      this.restartGame();
    }
  }

  public togglePause(): void {
    if (this.phase === 'playing') {
      this.phase = 'paused';
      this.sound.playClick();
      this.emitSnapshot();
    } else if (this.phase === 'paused') {
      this.phase = 'playing';
      this.lastTimestamp = performance.now();
      this.sound.playClick();
      this.emitSnapshot();
    }
  }

  public toggleCameraMode(): void {
    this.cameraMode = this.cameraMode === 'third-person' ? 'debug-2d' : 'third-person';
    this.applyDebugVisibility();
    this.sound.unlock();
    this.sound.playClick();
    this.emitSnapshot();
  }

  public toggleMute(): void {
    const nextMuted = this.sound.toggleMute();
    saveMuted(nextMuted);
    if (!nextMuted) {
      this.sound.unlock();
      this.sound.playClick();
    }
    this.emitSnapshot();
  }

  private resetRunState(): void {
    this.score = DEBUG_START_SCORE;
    this.isNewBest = false;
    this.deathReason = null;
    this.deathDetail = null;
    this.progression.reset(this.score);
    this.movingPipesActive = this.progression.isMovingPipesEnabled();
    this.movingPipeTime = 0;
    this.movingPipeNoticeTimer = 0;
    this.birdY = GAME_CONFIG.startBirdY;
    this.velocityY = 0;
    this.flapAnimTimer = 0;
    this.shakeIntensity = 0;
    this.gameOverCooldown = 0;
    this.revivesRemaining = GAME_CONFIG.revivesPerRun;
    this.reviveHoverTimer = 0;
    this.invincibilityTimer = 0;
    this.gameElapsed = 0;

    this.ambush.clear();
    this.fireColumns.clear();
    this.victoryScene.hide();
    this.bird.reset(this.birdY);
    this.world.reset();
    this.resetPipes(this.movingPipesActive);
    this.particles.clear();
    this.applyDebugVisibility();
  }

  private performFlap(): void {
    this.velocityY = GAME_CONFIG.flapImpulse;
    this.flapAnimTimer = 0.24;
    this.sound.playFlap();
    this.particles.emitFlapPuff(0, this.birdY, 0);
  }

  private triggerVictory(): void {
    if (this.phase === 'victory') return;
    this.phase = 'victory';
    this.deathReason = null;
    this.deathDetail = null;
    this.movingPipesActive = false;
    this.movingPipeNoticeTimer = 0;
    this.reviveHoverTimer = 0;
    this.invincibilityTimer = 0;
    this.bird.setInvincible(false, 0);
    this.progression.clearNotice();
    this.gameOverCooldown = GAME_CONFIG.gameOverInputCooldown;
    this.velocityY = 0;
    this.birdY = 7.4;

    // Clear all active traps, projectiles, and obstructing pipes for a joyful clean celebration
    this.ambush.clear();
    this.fireColumns.clear();
    for (let i = 0; i < this.pipes.length; i += 1) {
      this.pipes[i].group.visible = false;
    }

    if (this.score > this.highScore) {
      this.highScore = this.score;
      this.isNewBest = true;
      saveHighScore(this.highScore);
    }

    this.victoryScene.show();
    this.sound.playVictory();
    this.emitSnapshot();
  }

  private triggerGameOver(reason: Exclude<DeathReason, null>, detail: string | null = null): void {
    if (this.phase === 'gameover' || this.phase === 'victory' || this.phase === 'revive') return;

    this.deathReason = reason;
    this.deathDetail = detail;
    this.reviveHoverTimer = 0;
    this.invincibilityTimer = 0;
    this.bird.setInvincible(false, 0);
    this.gameOverCooldown = GAME_CONFIG.gameOverInputCooldown;
    this.shakeIntensity = GAME_CONFIG.hitShakeIntensity;

    if (reason === 'ground') {
      this.velocityY = 0;
      this.birdY = GAME_CONFIG.groundY + GAME_CONFIG.birdRadius;
    } else {
      this.velocityY = Math.min(this.velocityY, 1.5);
    }

    this.sound.playHit(reason === 'ground');
    this.particles.emitImpactBurst(0, this.birdY, 0, reason === 'ground' ? 'ground' : 'pipe');

    if (this.score > this.highScore) {
      this.highScore = this.score;
      this.isNewBest = true;
      saveHighScore(this.highScore);
    }

    // First death in this run offers 1-time Revive! Second death goes straight to Game Over.
    if (this.revivesRemaining > 0) {
      this.phase = 'revive';
    } else {
      this.movingPipeNoticeTimer = 0;
      this.progression.clearNotice();
      this.phase = 'gameover';
    }

    this.emitSnapshot();
  }

  private computeDesiredCamera(outPos: THREE.Vector3, outLook: THREE.Vector3): void {
    if (this.phase === 'victory') {
      outPos.set(
        GAME_CONFIG.victoryCamOffset.x,
        GAME_CONFIG.victoryCamOffset.y,
        GAME_CONFIG.victoryCamOffset.z + 1.6
      );
      outLook.set(
        GAME_CONFIG.victoryCamLookAt.x,
        GAME_CONFIG.victoryCamLookAt.y - 1.5,
        GAME_CONFIG.victoryCamLookAt.z + 1.0
      );
      return;
    }

    if (this.cameraMode === 'debug-2d') {
      outPos.set(
        GAME_CONFIG.debug2DOffset.x,
        GAME_CONFIG.debug2DOffset.y,
        GAME_CONFIG.debug2DOffset.z
      );
      outLook.set(
        GAME_CONFIG.debug2DLookAt.x,
        GAME_CONFIG.debug2DLookAt.y,
        GAME_CONFIG.debug2DLookAt.z
      );
      return;
    }

    // Smooth over-the-shoulder 3rd-person follow cam behind the bird
    const clampedBirdY = Math.max(2.0, Math.min(GAME_CONFIG.ceilingY - 1.2, this.birdY));
    const verticalBias = this.phase === 'playing' ? Math.max(-0.5, Math.min(0.5, this.velocityY * 0.035)) : 0;

    outPos.set(
      GAME_CONFIG.thirdPersonOffset.x,
      clampedBirdY + GAME_CONFIG.thirdPersonOffset.y + verticalBias * 0.4,
      GAME_CONFIG.thirdPersonOffset.z
    );
    outLook.set(
      0,
      clampedBirdY + GAME_CONFIG.thirdPersonLookOffsetY + verticalBias * 0.5,
      GAME_CONFIG.thirdPersonLookAheadZ
    );
  }

  private updateCamera(dt: number): void {
    this.computeDesiredCamera(this.camTargetPos, this.camTargetLook);

    const speed =
      this.phase === 'victory'
        ? 3.2
        : this.cameraMode === 'debug-2d'
          ? GAME_CONFIG.cameraModeLerpSpeed
          : GAME_CONFIG.cameraLerpSpeed;
    const alpha = 1 - Math.exp(-speed * dt);
    this.camCurrentPos.lerp(this.camTargetPos, alpha);
    this.camCurrentLook.lerp(this.camTargetLook, alpha);

    // Smooth FOV transition between 3rd-person, victory & 2D-debug
    const targetFov =
      this.phase === 'victory'
        ? GAME_CONFIG.victoryFov
        : this.cameraMode === 'debug-2d'
          ? GAME_CONFIG.debug2DFov
          : GAME_CONFIG.thirdPersonFov;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov += (targetFov - this.camera.fov) * alpha;
      this.camera.updateProjectionMatrix();
    }

    // Apply decaying camera shake on impact
    let shakeX = 0;
    let shakeY = 0;
    if (this.shakeIntensity > 0.004) {
      shakeX = (Math.random() - 0.5) * 2 * this.shakeIntensity;
      shakeY = (Math.random() - 0.5) * 2 * this.shakeIntensity;
      this.shakeIntensity *= Math.exp(-GAME_CONFIG.hitShakeDecay * dt);
    } else {
      this.shakeIntensity = 0;
    }

    this.camera.position.set(
      this.camCurrentPos.x + shakeX,
      this.camCurrentPos.y + shakeY,
      this.camCurrentPos.z
    );
    this.camera.lookAt(
      this.camCurrentLook.x + shakeX * 0.35,
      this.camCurrentLook.y + shakeY * 0.35,
      this.camCurrentLook.z
    );
  }

  private updateGameplay(dt: number): boolean {
    let shouldEmitSnapshot = this.progression.update(dt);

    // Invincibility window (1.5s from revive)
    if (this.invincibilityTimer > 0) {
      this.invincibilityTimer = Math.max(0, this.invincibilityTimer - dt);
      if (this.invincibilityTimer === 0) {
        shouldEmitSnapshot = true;
      }
    }
    const isInvincible = this.invincibilityTimer > 0;

    // 0.5s revive hover reaction buffer: bird stays safely airborne with zero gravity drag
    if (this.reviveHoverTimer > 0) {
      this.reviveHoverTimer = Math.max(0, this.reviveHoverTimer - dt);
      this.velocityY = 0;
      if (this.reviveHoverTimer === 0) {
        shouldEmitSnapshot = true;
      }
    } else {
      // Bird physics
      this.velocityY += GAME_CONFIG.gravity * dt;
      this.velocityY = Math.max(GAME_CONFIG.maxFallSpeed, Math.min(GAME_CONFIG.maxRiseSpeed, this.velocityY));
      this.birdY += this.velocityY * dt;
    }

    // Ceiling clamp (prevents flying off-screen over the pipes)
    const ceilingLimit = GAME_CONFIG.ceilingY - GAME_CONFIG.birdRadius;
    if (this.birdY > ceilingLimit) {
      this.birdY = ceilingLimit;
      if (this.velocityY > 0) this.velocityY = 0;
    }

    // Floor safety clamp during invincibility so player cannot fall through ground
    const floorLimit = GAME_CONFIG.groundY + GAME_CONFIG.birdRadius;
    if (isInvincible && this.birdY < floorLimit) {
      this.birdY = floorLimit;
      if (this.velocityY < 0) this.velocityY = 0;
    }

    if (this.flapAnimTimer > 0) {
      this.flapAnimTimer = Math.max(0, this.flapAnimTimer - dt);
    }

    // Scroll world
    const scrollDz = GAME_CONFIG.scrollSpeed * dt;
    this.world.update(dt, GAME_CONFIG.scrollSpeed);

    let activatedThisFrame = false;

    if (this.movingPipeNoticeTimer > 0) {
      this.movingPipeNoticeTimer = Math.max(0, this.movingPipeNoticeTimer - dt);
      if (this.movingPipeNoticeTimer === 0) {
        shouldEmitSnapshot = true;
      }
    }

    // Move & recycle pipes, find closest upcoming pipe
    let farthestZ = Infinity;
    for (let i = 0; i < this.pipes.length; i += 1) {
      if (this.pipes[i].z < farthestZ) farthestZ = this.pipes[i].z;
    }

    let nextPipe: PipePairEntity | null = null;
    for (let i = 0; i < this.pipes.length; i += 1) {
      const pipe = this.pipes[i];
      pipe.z += scrollDz;
      pipe.group.position.z = pipe.z;

      // Score once bird passes the pipe center
      if (!pipe.scored && pipe.z > 0) {
        pipe.scored = true;
        this.score += 1;
        this.scoreTick += 1;
        if (this.score > this.highScore) {
          this.highScore = this.score;
          this.isNewBest = true;
          saveHighScore(this.highScore);
        }

        const step = this.progression.onScoreReached(this.score);

        if (step.reachedVictory) {
          this.triggerVictory();
          return true;
        }

        if (step.enteredMovingPipes) {
          this.movingPipesActive = true;
          this.movingPipeTime = 0;
          this.movingPipeNoticeTimer = GAME_CONFIG.movingPipeNoticeDuration;
          activatedThisFrame = true;
          for (let j = 0; j < this.pipes.length; j += 1) {
            this.pipes[j].motionBlend = 0;
          }
          // Rest period (50–60): completely clear ambush characters/projectiles
          this.ambush.clear();
          this.sound.playWarning();
        }

        if (step.exitedMovingPipes || step.enteredFireClimax) {
          // Final climax (90–99): smoothly stop moving pipes & completely disable characters
          this.movingPipesActive = false;
          this.movingPipeNoticeTimer = 0;
          this.ambush.clear();
          this.sound.playWarning();
        }

        if (step.notice && !step.enteredMovingPipes && !step.enteredFireClimax) {
          this.sound.playWarning();
        }

        if (step.ambushCharacter && step.spawnStyle) {
          this.ambush.spawnAmbush(
            step.ambushCharacter,
            step.spawnStyle,
            this.birdY,
            this.getPipeZs()
          );
        }

        // Schedule any due randomized fire columns for scores 90–99
        const dueFireDelays = this.progression.consumeDueFireColumns(this.score);
        for (let k = 0; k < dueFireDelays.length; k += 1) {
          this.fireColumns.scheduleColumn(dueFireDelays[k]);
        }

        const isMilestone = this.score % 5 === 0;
        this.sound.playScore(isMilestone);
        this.particles.emitScoreSparkle(0, this.birdY, -0.5);
        shouldEmitSnapshot = true;
      }

      // Recycle pipes that passed behind camera
      if (pipe.z > GAME_CONFIG.pipeDespawnZ) {
        const newZ = farthestZ - GAME_CONFIG.pipeSpacing;
        farthestZ = newZ;
        const baseY = this.nextGapCenterY(this.movingPipesActive);
        const phase = this.nextPipePhase(true);
        const initialBlend = this.movingPipesActive ? 1 : 0;
        pipe.configure(newZ, baseY, phase, initialBlend);
        if (this.movingPipesActive) {
          pipe.setGapCenterY(this.computeOscillatingGapY(pipe));
        }
      }

      // Track closest unscored pipe ahead of the bird
      if (!pipe.scored) {
        if (!nextPipe || pipe.z > nextPipe.z) {
          nextPipe = pipe;
        }
      }
    }

    // Smooth delta-time vertical oscillation (active 50–89, smoothly ramps down at 90+)
    const rampStep = dt / Math.max(0.01, GAME_CONFIG.movingPipeRampDuration);
    if (this.movingPipesActive) {
      if (!activatedThisFrame) {
        this.movingPipeTime += dt;
      }
      for (let i = 0; i < this.pipes.length; i += 1) {
        const pipe = this.pipes[i];
        if (!activatedThisFrame && pipe.motionBlend < 1) {
          pipe.motionBlend = Math.min(1, pipe.motionBlend + rampStep);
        }
        pipe.setGapCenterY(this.computeOscillatingGapY(pipe));
      }
    } else {
      let anyStillSettling = false;
      for (let i = 0; i < this.pipes.length; i += 1) {
        const pipe = this.pipes[i];
        if (pipe.motionBlend > 0) {
          anyStillSettling = true;
          pipe.motionBlend = Math.max(0, pipe.motionBlend - rampStep);
          pipe.setGapCenterY(this.computeOscillatingGapY(pipe));
        }
      }
      if (anyStillSettling) {
        this.movingPipeTime += dt;
      }
    }

    if (shouldEmitSnapshot) {
      this.emitSnapshot();
    }

    // Update gap reticle glow & alignment color cue
    for (let i = 0; i < this.pipes.length; i += 1) {
      const pipe = this.pipes[i];
      const isNext = pipe === nextPipe;
      const aligned = isNext && isAlignedWithGap(this.birdY, pipe.gapCenterY);
      pipe.updateVisuals(this.gameElapsed, isNext, aligned);
    }

    const birdSphere = {
      x: 0,
      y: this.birdY,
      z: 0,
      radius: GAME_CONFIG.birdRadius,
    };
    const pipeZs = this.getPipeZs();
    const checkCollisions = !isInvincible;

    // Update ambush characters & projectiles (real-time 3D hitbox checks, skipped during revive immunity)
    const projHit = this.ambush.update(dt, birdSphere, pipeZs, checkCollisions);
    if (projHit) {
      this.triggerGameOver('projectile', projHit.detail);
      return true;
    }

    // Update final climax fire columns (0.5s telegraph then real-time AABB hitbox)
    const fireHit = this.fireColumns.update(dt, birdSphere, pipeZs, checkCollisions);
    if (fireHit) {
      this.triggerGameOver('fire', 'Bị cột lửa thiêu trúng!');
      return true;
    }

    if (checkCollisions) {
      // Collision check: Ground
      if (isGroundCollision(this.birdY)) {
        this.triggerGameOver('ground');
        return true;
      }

      // Collision check: Pipes (Sphere vs AABB)
      for (let i = 0; i < this.pipes.length; i += 1) {
        const pipe = this.pipes[i];
        // Fast Z-axis broadphase
        if (Math.abs(pipe.z) > GAME_CONFIG.pipeDepth * 0.5 + GAME_CONFIG.birdRadius + 0.2) continue;
        const bounds = computePipeBounds(pipe.z, pipe.gapCenterY);
        if (sphereIntersectsAABB(birdSphere, bounds.top) || sphereIntersectsAABB(birdSphere, bounds.bottom)) {
          this.triggerGameOver('pipe');
          return true;
        }
      }
    }

    return false;
  }

  private readonly tick = (now: number): void => {
    if (this.disposed) return;

    const rawDt = (now - this.lastTimestamp) / 1000;
    this.lastTimestamp = now;
    const dt = Math.min(Math.max(rawDt, 0.0001), 0.05);
    const scaledDt = dt * this.timeScale;

    if (this.phase !== 'paused') {
      this.elapsed += dt;
    }

    if (this.phase === 'start') {
      // Scenic slow fly-through preview behind the title screen
      this.world.update(dt, GAME_CONFIG.scrollSpeed * 0.48);
      this.birdY = GAME_CONFIG.startBirdY + Math.sin(this.elapsed * 2.8) * 0.42;

      let nextPipe: PipePairEntity | null = null;
      for (let i = 0; i < this.pipes.length; i += 1) {
        const p = this.pipes[i];
        if (!nextPipe || p.z > nextPipe.z) nextPipe = p;
      }
      for (let i = 0; i < this.pipes.length; i += 1) {
        const p = this.pipes[i];
        p.updateVisuals(this.elapsed, p === nextPipe, false);
      }

      this.bird.root.position.set(0, this.birdY, 0);
      this.bird.updateAnimation(dt, this.elapsed, 0, 0, false, false, this.birdY);
      this.bird.setInvincible(false, this.elapsed);
      this.particles.update(dt, GAME_CONFIG.scrollSpeed * 0.48, true);
    } else if (this.phase === 'playing') {
      // Single unified scaledDelta drives bird, map, pipes, ambush, fire columns & particles
      this.gameElapsed += scaledDt;
      const ended = this.updateGameplay(scaledDt);
      const isVictory = this.phase === ('victory' as GamePhase);
      const isReviveWait = this.phase === ('revive' as GamePhase);
      this.bird.root.position.set(0, this.birdY, 0);
      this.bird.updateAnimation(
        scaledDt,
        this.gameElapsed,
        this.velocityY,
        this.flapAnimTimer,
        !ended && !isVictory && !isReviveWait,
        ended && !isVictory,
        this.birdY
      );
      this.bird.setInvincible(!ended && this.invincibilityTimer > 0, this.elapsed);
      this.particles.update(scaledDt, GAME_CONFIG.scrollSpeed, !ended && !isVictory && !isReviveWait);
    } else if (this.phase === 'revive') {
      if (this.gameOverCooldown > 0) {
        this.gameOverCooldown = Math.max(0, this.gameOverCooldown - dt);
      }
      // Pause the world neatly while player decides to Revive (1/1) or Skip
      this.bird.root.position.set(0, this.birdY, 0);
      this.bird.updateAnimation(dt, this.elapsed, this.velocityY, 0, false, true, this.birdY);
      this.bird.setInvincible(false, this.elapsed);
      this.particles.update(dt * 0.35, 0, false);
    } else if (this.phase === 'victory') {
      if (this.gameOverCooldown > 0) {
        this.gameOverCooldown = Math.max(0, this.gameOverCooldown - dt);
      }
      // Safe happy hover above the 5 celebrating characters
      this.birdY = 7.4 + Math.sin(this.elapsed * 3.2) * 0.36;
      this.bird.root.position.set(0, this.birdY, 0);
      this.bird.updateAnimation(dt, this.elapsed, 0, 0, false, false, this.birdY);
      this.bird.setInvincible(false, this.elapsed);
      this.victoryScene.update(dt);
      this.particles.update(dt, 0, false);
    } else if (this.phase === 'gameover') {
      if (this.gameOverCooldown > 0) {
        this.gameOverCooldown = Math.max(0, this.gameOverCooldown - dt);
      }
      // Let bird drop cleanly to the ground after hitting a pipe
      const groundLimit = GAME_CONFIG.groundY + GAME_CONFIG.birdRadius;
      if (this.birdY > groundLimit) {
        this.velocityY += GAME_CONFIG.gravity * 1.15 * dt;
        this.birdY = Math.max(groundLimit, this.birdY + this.velocityY * dt);
      }
      this.bird.root.position.set(0, this.birdY, 0);
      this.bird.updateAnimation(dt, this.elapsed, this.velocityY, 0, false, true, this.birdY);
      this.bird.setInvincible(false, this.elapsed);
      this.particles.update(dt, 0, false);
    }

    // Keep debug altitude line synchronized with bird center
    this.debugAltitudeLine.position.y = this.birdY;

    this.updateCamera(dt);
    this.renderer.render(this.scene, this.camera);
    this.rafId = window.requestAnimationFrame(this.tick);
  };

  // === Event Binding ===

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (event.repeat && (event.code === 'Space' || event.code === 'ArrowUp' || event.code === 'KeyW')) {
      event.preventDefault();
      return;
    }

    switch (event.code) {
      case 'Space':
      case 'ArrowUp':
      case 'KeyW':
        event.preventDefault();
        this.flap();
        break;
      case 'Enter':
        if (this.phase === 'revive' && this.gameOverCooldown <= 0) {
          event.preventDefault();
          this.reviveGame();
        }
        break;
      case 'Escape':
        if (this.phase === 'revive') {
          event.preventDefault();
          this.declineRevive();
        }
        break;
      case 'KeyT':
        event.preventDefault();
        this.toggleSlowMotion();
        break;
      case 'KeyV':
        event.preventDefault();
        this.toggleCameraMode();
        break;
      case 'KeyP':
        event.preventDefault();
        this.togglePause();
        break;
      case 'KeyR':
        event.preventDefault();
        this.restartGame();
        break;
      case 'KeyM':
        event.preventDefault();
        this.toggleMute();
        break;
      default:
        break;
    }
  };

  private readonly handlePointerDown = (event: PointerEvent): void => {
    // Only react to left mouse button or touch/pen
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (this.phase === 'playing') {
      this.flap();
    }
  };

  private readonly handleResize = (): void => {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  };

  private bindEvents(): void {
    window.addEventListener('keydown', this.handleKeyDown);
    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('resize', this.handleResize);

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(this.handleResize);
      this.resizeObserver.observe(this.container);
    }
  }

  public dispose(): void {
    this.disposed = true;
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    window.removeEventListener('keydown', this.handleKeyDown);
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('resize', this.handleResize);
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }

    for (let i = 0; i < this.pipes.length; i += 1) {
      this.pipes[i].dispose();
    }
    this.pipes.length = 0;
    this.pipeFactory.dispose();
    this.ambush.dispose();
    this.fireColumns.dispose();
    this.victoryScene.dispose();
    this.bird.dispose();
    this.world.dispose();
    this.particles.dispose();
    this.textures.dispose();
    this.debugAltitudeLine.geometry.dispose();
    (this.debugAltitudeLine.material as THREE.Material).dispose();
    this.debugGroundLine.geometry.dispose();
    (this.debugGroundLine.material as THREE.Material).dispose();
    this.sound.dispose();

    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
