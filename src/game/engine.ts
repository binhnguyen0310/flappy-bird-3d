import * as THREE from 'three';
import { SoundEngine } from './audio';
import { computePipeBounds, isAlignedWithGap, isGroundCollision, sphereIntersectsAABB } from './collision';
import { GAME_CONFIG } from './config';
import { createVoxelBird, type VoxelBird } from './scene/birdMesh';
import { VoxelParticleSystem } from './scene/particles';
import { PipeFactory, type PipePairEntity } from './scene/pipeMeshes';
import { createVoxelTextures, type VoxelTextureSet } from './scene/textures';
import { createVoxelWorld, type VoxelWorld } from './scene/worldMeshes';
import { getMedalTier, loadHighScore, loadMuted, saveHighScore, saveMuted } from './storage';
import type { CameraMode, GamePhase, GameSnapshot } from './types';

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
  private readonly sound: SoundEngine;
  private readonly pipes: PipePairEntity[] = [];

  // Subtle horizontal debug altitude line shown only in 2D Debug mode
  private readonly debugAltitudeLine: THREE.Line;
  private readonly debugGroundLine: THREE.Line;

  // Game state
  private phase: GamePhase = 'start';
  private cameraMode: CameraMode = 'third-person';
  private score = 0;
  private highScore = loadHighScore();
  private isNewBest = false;
  private deathReason: 'pipe' | 'ground' | null = null;
  private scoreTick = 0;
  private movingPipesActive = false;
  private movingPipeNoticeTimer = 0;

  // Physics state
  private birdY: number = GAME_CONFIG.startBirdY;
  private velocityY = 0;
  private flapAnimTimer = 0;
  private lastGapY: number = GAME_CONFIG.startBirdY;
  private movingPipeTime = 0;
  private lastPipePhase = 0;
  private gameOverCooldown = 0;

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

  private resetPipes(): void {
    this.lastGapY = GAME_CONFIG.startBirdY;
    this.lastPipePhase = 0;
    for (let i = 0; i < this.pipes.length; i += 1) {
      const z = GAME_CONFIG.pipeFirstZ - i * GAME_CONFIG.pipeSpacing;
      const gapY = i === 0 ? GAME_CONFIG.startBirdY : this.nextGapCenterY(false);
      const phase = i === 0 ? 0 : this.nextPipePhase(false);
      this.pipes[i].configure(z, gapY, phase, 0);
    }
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
      scoreTick: this.scoreTick,
      medal: getMedalTier(this.score),
      movingPipesActive: this.movingPipesActive,
      showMovingPipesNotice: this.movingPipeNoticeTimer > 0,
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
  }

  // === Public Actions (called by React UI or input handlers) ===

  public startGame(): void {
    this.sound.unlock();
    if (this.phase === 'playing') return;
    this.resetRunState();
    this.phase = 'playing';
    this.performFlap();
    this.emitSnapshot();
  }

  public restartGame(): void {
    this.sound.unlock();
    this.resetRunState();
    this.phase = 'playing';
    this.performFlap();
    this.emitSnapshot();
  }

  public flap(): void {
    this.sound.unlock();
    if (this.phase === 'start') {
      this.startGame();
      return;
    }
    if (this.phase === 'playing') {
      this.performFlap();
      return;
    }
    if (this.phase === 'gameover' && this.gameOverCooldown <= 0) {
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
    this.score = 0;
    this.isNewBest = false;
    this.deathReason = null;
    this.movingPipesActive = false;
    this.movingPipeTime = 0;
    this.movingPipeNoticeTimer = 0;
    this.birdY = GAME_CONFIG.startBirdY;
    this.velocityY = 0;
    this.flapAnimTimer = 0;
    this.shakeIntensity = 0;
    this.gameOverCooldown = 0;

    this.bird.reset(this.birdY);
    this.world.reset();
    this.resetPipes();
    this.particles.clear();
  }

  private performFlap(): void {
    this.velocityY = GAME_CONFIG.flapImpulse;
    this.flapAnimTimer = 0.24;
    this.sound.playFlap();
    this.particles.emitFlapPuff(0, this.birdY, 0);
  }

  private triggerGameOver(reason: 'pipe' | 'ground'): void {
    if (this.phase === 'gameover') return;
    this.phase = 'gameover';
    this.deathReason = reason;
    this.movingPipeNoticeTimer = 0;
    this.gameOverCooldown = GAME_CONFIG.gameOverInputCooldown;
    this.shakeIntensity = GAME_CONFIG.hitShakeIntensity;

    if (reason === 'pipe') {
      this.velocityY = Math.min(this.velocityY, 1.5);
    } else {
      this.velocityY = 0;
      this.birdY = GAME_CONFIG.groundY + GAME_CONFIG.birdRadius;
    }

    this.sound.playHit(reason === 'ground');
    this.particles.emitImpactBurst(0, this.birdY, 0, reason);

    if (this.score > this.highScore) {
      this.highScore = this.score;
      this.isNewBest = true;
      saveHighScore(this.highScore);
    }

    this.emitSnapshot();
  }

  private computeDesiredCamera(outPos: THREE.Vector3, outLook: THREE.Vector3): void {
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

    const speed = this.cameraMode === 'debug-2d' ? GAME_CONFIG.cameraModeLerpSpeed : GAME_CONFIG.cameraLerpSpeed;
    const alpha = 1 - Math.exp(-speed * dt);
    this.camCurrentPos.lerp(this.camTargetPos, alpha);
    this.camCurrentLook.lerp(this.camTargetLook, alpha);

    // Smooth FOV transition between 3rd-person & 2D-debug
    const targetFov =
      this.cameraMode === 'debug-2d' ? GAME_CONFIG.debug2DFov : GAME_CONFIG.thirdPersonFov;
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
    // Bird physics
    this.velocityY += GAME_CONFIG.gravity * dt;
    this.velocityY = Math.max(GAME_CONFIG.maxFallSpeed, Math.min(GAME_CONFIG.maxRiseSpeed, this.velocityY));
    this.birdY += this.velocityY * dt;

    // Ceiling clamp (prevents flying off-screen over the pipes)
    const ceilingLimit = GAME_CONFIG.ceilingY - GAME_CONFIG.birdRadius;
    if (this.birdY > ceilingLimit) {
      this.birdY = ceilingLimit;
      if (this.velocityY > 0) this.velocityY = 0;
    }

    if (this.flapAnimTimer > 0) {
      this.flapAnimTimer = Math.max(0, this.flapAnimTimer - dt);
    }

    // Scroll world
    const scrollDz = GAME_CONFIG.scrollSpeed * dt;
    this.world.update(dt, GAME_CONFIG.scrollSpeed);

    let shouldEmitSnapshot = false;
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
        if (!this.movingPipesActive && this.score >= GAME_CONFIG.movingPipesScoreThreshold) {
          this.movingPipesActive = true;
          this.movingPipeTime = 0;
          this.movingPipeNoticeTimer = GAME_CONFIG.movingPipeNoticeDuration;
          activatedThisFrame = true;
          for (let j = 0; j < this.pipes.length; j += 1) {
            this.pipes[j].motionBlend = 0;
          }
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

    // Apply smooth delta-time vertical oscillation once score >= 50
    if (this.movingPipesActive) {
      if (!activatedThisFrame) {
        this.movingPipeTime += dt;
      }
      const rampStep = dt / Math.max(0.01, GAME_CONFIG.movingPipeRampDuration);
      for (let i = 0; i < this.pipes.length; i += 1) {
        const pipe = this.pipes[i];
        if (!activatedThisFrame && pipe.motionBlend < 1) {
          pipe.motionBlend = Math.min(1, pipe.motionBlend + rampStep);
        }
        pipe.setGapCenterY(this.computeOscillatingGapY(pipe));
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
      pipe.updateVisuals(this.elapsed, isNext, aligned);
    }

    // Collision check: Ground
    if (isGroundCollision(this.birdY)) {
      this.triggerGameOver('ground');
      return true;
    }

    // Collision check: Pipes (Sphere vs AABB)
    const birdSphere = {
      x: 0,
      y: this.birdY,
      z: 0,
      radius: GAME_CONFIG.birdRadius,
    };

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

    return false;
  }

  private readonly tick = (now: number): void => {
    if (this.disposed) return;

    const rawDt = (now - this.lastTimestamp) / 1000;
    this.lastTimestamp = now;
    const dt = Math.min(Math.max(rawDt, 0.0001), 0.05);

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
      this.particles.update(dt, GAME_CONFIG.scrollSpeed * 0.48, true);
    } else if (this.phase === 'playing') {
      const died = this.updateGameplay(dt);
      this.bird.root.position.set(0, this.birdY, 0);
      this.bird.updateAnimation(
        dt,
        this.elapsed,
        this.velocityY,
        this.flapAnimTimer,
        !died,
        died,
        this.birdY
      );
      this.particles.update(dt, GAME_CONFIG.scrollSpeed, !died);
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
