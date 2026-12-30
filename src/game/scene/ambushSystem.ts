import * as THREE from 'three';
import { sphereIntersectsSphere } from '../collision';
import { GAME_CONFIG } from '../config';
import { PROJECTILE_DISPLAY_NAMES } from '../progression';
import type { CharacterId, SpawnStyle, Sphere } from '../types';
import { createVoxelCharacter, type VoxelCharacterRig } from './characterMeshes';
import type { VoxelParticleSystem } from './particles';
import { createVoxelProjectile, type ProjectileVisual } from './projectileMeshes';
import type { VoxelTextureSet } from './textures';

type ActorPhase = 'emerge' | 'windup' | 'release' | 'retreat';

interface AmbushActor {
  id: CharacterId;
  style: SpawnStyle;
  side: -1 | 1;
  anchorX: number;
  baseY: number;
  z: number;
  root: THREE.Group;
  rig: VoxelCharacterRig;
  propGroup: THREE.Group | null;
  phase: ActorPhase;
  phaseTimer: number;
  hasThrown: boolean;
  targetBirdY: number;
  pipeZsSnapshot: number[];
  disposables: { geometries: THREE.BufferGeometry[]; materials: THREE.Material[] };
}

interface ActiveProjectile {
  id: CharacterId;
  visual: ProjectileVisual;
  startPos: THREE.Vector3;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  gravity: number;
  age: number;
  flightDuration: number;
  targetY: number;
  sineAmp: number;
  sineFreq: number;
  baseCurveY: number;
  bouncesLeft: number;
  shatterOnGround: boolean;
  trailTimer: number;
  /** X/Z velocity computed so projectile passes cleanly through bird's X=0 lane */
  crossingZSpeed: number;
  /** Keep track of world scroll once it passes Z=0 */
  passedPlane: boolean;
}

export interface ProjectileHitResult {
  characterId: CharacterId;
  detail: string;
}

/**
 * Manages the 5 ambush characters (3 spawn styles: burrow, tree peek, dirt mound)
 * and their unique voxel projectiles with telegraph windup and pipe-safe timing.
 */
export class AmbushSystem {
  public readonly group = new THREE.Group();

  private readonly particles: VoxelParticleSystem;
  private readonly textures: VoxelTextureSet;
  private readonly onThrowSound: () => void;

  private readonly actors: AmbushActor[] = [];
  private readonly projectiles: ActiveProjectile[] = [];
  private debugVisible = false;
  private elapsed = 0;

  constructor(
    textures: VoxelTextureSet,
    particles: VoxelParticleSystem,
    onThrowSound: () => void
  ) {
    this.textures = textures;
    this.particles = particles;
    this.onThrowSound = onThrowSound;
  }

  private createBurrowProp(): {
    group: THREE.Group;
    geometries: THREE.BufferGeometry[];
    materials: THREE.Material[];
  } {
    const group = new THREE.Group();
    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];
    const dirtMat = new THREE.MeshStandardMaterial({ map: this.textures.dirt, roughness: 0.96 });
    const darkMat = new THREE.MeshStandardMaterial({ color: '#2b1b0e', roughness: 1.0 });
    materials.push(dirtMat, darkMat);

    const holeGeo = new THREE.CylinderGeometry(1.15, 1.25, 0.14, 8);
    geometries.push(holeGeo);
    const hole = new THREE.Mesh(holeGeo, darkMat);
    hole.position.y = 0.05;
    group.add(hole);

    // Chunky ring of excavated dirt clods around burrow opening
    const clodGeo = new THREE.BoxGeometry(0.62, 0.42, 0.62);
    geometries.push(clodGeo);
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      const clod = new THREE.Mesh(clodGeo, dirtMat);
      clod.position.set(Math.cos(a) * 1.28, 0.18 + (i % 2) * 0.08, Math.sin(a) * 1.28);
      clod.rotation.y = a + 0.3;
      clod.castShadow = true;
      clod.receiveShadow = true;
      group.add(clod);
    }

    return { group, geometries, materials };
  }

  private createTreeProp(side: -1 | 1): {
    group: THREE.Group;
    geometries: THREE.BufferGeometry[];
    materials: THREE.Material[];
  } {
    const group = new THREE.Group();
    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];
    const barkMat = new THREE.MeshStandardMaterial({ map: this.textures.bark, roughness: 0.92 });
    const leavesMat = new THREE.MeshStandardMaterial({ map: this.textures.leaves, roughness: 0.88 });
    materials.push(barkMat, leavesMat);

    const trunkGeo = new THREE.BoxGeometry(1.2, 3.8, 1.2);
    const leafBottomGeo = new THREE.BoxGeometry(4.0, 2.0, 4.0);
    const leafTopGeo = new THREE.BoxGeometry(2.6, 1.5, 2.6);
    geometries.push(trunkGeo, leafBottomGeo, leafTopGeo);

    const trunk = new THREE.Mesh(trunkGeo, barkMat);
    trunk.position.y = 1.9;
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    group.add(trunk);

    const leavesLower = new THREE.Mesh(leafBottomGeo, leavesMat);
    leavesLower.position.y = 4.4;
    leavesLower.castShadow = true;
    leavesLower.receiveShadow = true;
    group.add(leavesLower);

    const leavesUpper = new THREE.Mesh(leafTopGeo, leavesMat);
    leavesUpper.position.y = 5.85;
    leavesUpper.castShadow = true;
    group.add(leavesUpper);

    // Offset slightly forward/inward so character peeks from behind the trunk toward the flight lane
    group.position.set(side * -0.45, 0, 0.95);
    return { group, geometries, materials };
  }

  private createMoundProp(): {
    group: THREE.Group;
    geometries: THREE.BufferGeometry[];
    materials: THREE.Material[];
  } {
    const group = new THREE.Group();
    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];
    const dirtMat = new THREE.MeshStandardMaterial({ map: this.textures.dirt, roughness: 0.96 });
    const grassTopMat = new THREE.MeshStandardMaterial({ map: this.textures.grassTop, roughness: 0.92 });
    const grassSideMat = new THREE.MeshStandardMaterial({ map: this.textures.grassSide, roughness: 0.92 });
    materials.push(dirtMat, grassTopMat, grassSideMat);

    const topMats = [grassSideMat, grassSideMat, grassTopMat, dirtMat, grassSideMat, grassSideMat];

    const h = GAME_CONFIG.characterMoundHeight;
    const baseGeo = new THREE.BoxGeometry(4.2, h * 0.52, 4.2);
    const topGeo = new THREE.BoxGeometry(2.9, h * 0.48, 2.9);
    geometries.push(baseGeo, topGeo);

    const base = new THREE.Mesh(baseGeo, dirtMat);
    base.position.y = h * 0.26;
    base.castShadow = true;
    base.receiveShadow = true;
    group.add(base);

    const top = new THREE.Mesh(topGeo, topMats);
    top.position.y = h * 0.52 + h * 0.24;
    top.castShadow = true;
    top.receiveShadow = true;
    group.add(top);

    return { group, geometries, materials };
  }

  public spawnAmbush(
    id: CharacterId,
    style: SpawnStyle,
    birdY: number,
    pipeZs: number[]
  ): void {
    const side: -1 | 1 = Math.random() < 0.5 ? -1 : 1;
    const anchorX =
      side *
      (GAME_CONFIG.characterSideMinX +
        Math.random() * (GAME_CONFIG.characterSideMaxX - GAME_CONFIG.characterSideMinX));
    const spawnZ =
      GAME_CONFIG.characterSpawnMinAheadZ +
      Math.random() * (GAME_CONFIG.characterSpawnMaxAheadZ - GAME_CONFIG.characterSpawnMinAheadZ);

    const root = new THREE.Group();
    const rig = createVoxelCharacter(id);
    root.add(rig.root);

    let propGroup: THREE.Group | null = null;
    const disposables: { geometries: THREE.BufferGeometry[]; materials: THREE.Material[] } = {
      geometries: [],
      materials: [],
    };
    let baseY: number = GAME_CONFIG.groundY;

    if (style === 'burrow') {
      const prop = this.createBurrowProp();
      propGroup = prop.group;
      disposables.geometries = prop.geometries;
      disposables.materials = prop.materials;
      root.add(propGroup);
      rig.root.position.set(0, -3.5, 0);
      this.particles.emitDirtBurst(anchorX, GAME_CONFIG.groundY, spawnZ, 18);
    } else if (style === 'tree') {
      const prop = this.createTreeProp(side);
      propGroup = prop.group;
      disposables.geometries = prop.geometries;
      disposables.materials = prop.materials;
      root.add(propGroup);
      // Start hidden behind the tree trunk, then peek inward toward lane
      rig.root.position.set(side * 1.45, 0, -0.5);
    } else {
      const prop = this.createMoundProp();
      propGroup = prop.group;
      disposables.geometries = prop.geometries;
      disposables.materials = prop.materials;
      root.add(propGroup);
      baseY = GAME_CONFIG.groundY + GAME_CONFIG.characterMoundHeight;
      rig.root.position.set(0, baseY, 0);
    }

    root.position.set(anchorX, GAME_CONFIG.groundY, spawnZ);
    // Aim character toward the bird at (0, _, 0)
    rig.root.lookAt(0, baseY, 0);

    this.group.add(root);
    this.actors.push({
      id,
      style,
      side,
      anchorX,
      baseY,
      z: spawnZ,
      root,
      rig,
      propGroup,
      phase: 'emerge',
      phaseTimer: 0,
      hasThrown: false,
      targetBirdY: birdY,
      pipeZsSnapshot: pipeZs.slice(),
      disposables,
    });
  }

  /**
   * Computes a fair flight duration so projectiles avoid arriving directly inside a pipe gap.
   */
  private computePipeSafeDuration(baseDuration: number, pipeZs: number[]): number {
    let bestDuration = baseDuration;
    const offsets = [0, -0.28, 0.28, -0.52, 0.52];
    const scroll = GAME_CONFIG.scrollSpeed;

    for (const off of offsets) {
      const candidate = Math.max(0.62, Math.min(2.2, baseDuration + off));
      let safe = true;
      for (let i = 0; i < pipeZs.length; i += 1) {
        const pipeZAtArrival = pipeZs[i] + scroll * candidate;
        if (Math.abs(pipeZAtArrival) < GAME_CONFIG.projectilePipeClearanceZ) {
          safe = false;
          break;
        }
      }
      if (safe) {
        bestDuration = candidate;
        break;
      }
    }
    return bestDuration;
  }

  private launchProjectile(actor: AmbushActor, currentBirdY: number, pipeZs: number[]): void {
    const visual = createVoxelProjectile(actor.id);
    visual.setDebugVisible(this.debugVisible);

    // Compute world-space throw hand origin
    actor.root.updateMatrixWorld(true);
    const startPos = actor.rig.throwOriginLocal.clone();
    actor.rig.root.localToWorld(startPos);

    visual.group.position.copy(startPos);
    this.group.add(visual.group);

    // Distance from spawn origin toward the bird at (0, targetY, 0)
    const distZ = Math.max(8, Math.abs(startPos.z));
    const speedFactor =
      actor.id === 'mario' ? 18.5 :
      actor.id === 'luigi' ? 16.0 :
      actor.id === 'peach' ? 14.2 :
      actor.id === 'bowser' ? 14.8 :
      15.2;

    const rawDuration = Math.max(0.75, Math.min(1.85, distZ / speedFactor));
    const flightDuration = this.computePipeSafeDuration(rawDuration, pipeZs);

    const clampedBirdY = Math.max(
      GAME_CONFIG.groundY + 1.6,
      Math.min(GAME_CONFIG.ceilingY - 1.8, currentBirdY)
    );

    const vx = (0 - startPos.x) / flightDuration;
    const vz = (0 - startPos.z) / flightDuration;

    let vy = 0;
    let gravity = 0;
    let targetY = clampedBirdY;
    let sineAmp = 0;
    let sineFreq = 0;
    let bouncesLeft = 0;
    let shatterOnGround = false;

    if (actor.id === 'mario') {
      // Straight or gentle fiery arc toward player's altitude
      gravity = -4.5;
      targetY = clampedBirdY;
      vy = (targetY - startPos.y - 0.5 * gravity * flightDuration * flightDuration) / flightDuration;
    } else if (actor.id === 'luigi') {
      // Low gliding/bouncing green shell skimming close to the ground lane
      gravity = -18.5;
      targetY = Math.max(GAME_CONFIG.groundY + 1.15, Math.min(3.8, clampedBirdY * 0.48 + 0.9));
      vy = (targetY - startPos.y - 0.5 * gravity * flightDuration * flightDuration) / flightDuration;
      bouncesLeft = 2;
    } else if (actor.id === 'peach') {
      // Graceful floating sine-wave energy crown ring
      gravity = 0;
      targetY = clampedBirdY;
      vy = (targetY - startPos.y) / flightDuration;
      sineAmp = 1.65;
      sineFreq = 6.2;
    } else if (actor.id === 'bowser') {
      // High heavy parabolic rainbow boulder arc dropping onto the flight lane
      gravity = -22.0;
      targetY = Math.max(GAME_CONFIG.groundY + 2.2, Math.min(GAME_CONFIG.ceilingY - 2.6, clampedBirdY));
      vy = (targetY - startPos.y - 0.5 * gravity * flightDuration * flightDuration) / flightDuration;
    } else {
      // Yoshi egg: rainbow arc that gently bounces once or shatters harmlessly on ground
      gravity = -20.5;
      targetY = Math.max(GAME_CONFIG.groundY + 1.5, Math.min(GAME_CONFIG.ceilingY - 2.8, clampedBirdY));
      vy = (targetY - startPos.y - 0.5 * gravity * flightDuration * flightDuration) / flightDuration;
      bouncesLeft = 1;
      shatterOnGround = true;
    }

    this.projectiles.push({
      id: actor.id,
      visual,
      startPos: startPos.clone(),
      pos: startPos.clone(),
      vel: new THREE.Vector3(vx, vy, vz),
      gravity,
      age: 0,
      flightDuration,
      targetY,
      sineAmp,
      sineFreq,
      baseCurveY: startPos.y,
      bouncesLeft,
      shatterOnGround,
      trailTimer: 0,
      crossingZSpeed: vz,
      passedPlane: false,
    });

    this.onThrowSound();
  }

  private disposeActor(actor: AmbushActor): void {
    this.group.remove(actor.root);
    actor.rig.dispose();
    for (let i = 0; i < actor.disposables.geometries.length; i += 1) {
      actor.disposables.geometries[i].dispose();
    }
    for (let i = 0; i < actor.disposables.materials.length; i += 1) {
      actor.disposables.materials[i].dispose();
    }
  }

  private disposeProjectile(proj: ActiveProjectile): void {
    this.group.remove(proj.visual.group);
    proj.visual.dispose();
  }

  public setDebugVisible(visible: boolean): void {
    this.debugVisible = visible;
    for (let i = 0; i < this.projectiles.length; i += 1) {
      this.projectiles[i].visual.setDebugVisible(visible);
    }
  }

  public getActiveCharacterId(): CharacterId | null {
    return this.actors.length > 0 ? this.actors[this.actors.length - 1].id : null;
  }

  public update(
    dt: number,
    birdSphere: Sphere,
    pipeZs: number[],
    checkCollision: boolean
  ): ProjectileHitResult | null {
    this.elapsed += dt;

    // === Update Ambush Actors ===
    for (let i = this.actors.length - 1; i >= 0; i -= 1) {
      const actor = this.actors[i];
      actor.phaseTimer += dt;

      // Scroll slightly slower during emerge/windup so player clearly sees the telegraph
      const scrollFactor =
        actor.phase === 'emerge' || actor.phase === 'windup' ? 0.42 : 0.92;
      actor.z += GAME_CONFIG.scrollSpeed * scrollFactor * dt;
      actor.root.position.set(actor.anchorX, GAME_CONFIG.groundY, actor.z);

      // Always face toward the player/bird
      actor.rig.root.lookAt(0, actor.baseY, 0);

      if (actor.phase === 'emerge') {
        const t = Math.min(1, actor.phaseTimer / GAME_CONFIG.characterEmergeDuration);
        const easeOut = 1 - Math.pow(1 - t, 3);
        if (actor.style === 'burrow') {
          actor.rig.root.position.y = -3.4 + 3.4 * easeOut;
        } else if (actor.style === 'tree') {
          // Step laterally out from behind the tree toward the lane
          actor.rig.root.position.x = actor.side * (1.45 - 2.15 * easeOut);
          actor.rig.root.position.z = -0.5 + 0.55 * easeOut;
        } else {
          // Slight drop-hop readiness on top of the mound
          actor.rig.root.position.y = actor.baseY + Math.sin(t * Math.PI) * 0.45;
        }
        actor.rig.setIdlePose(this.elapsed);
        actor.rig.setTelegraphIntensity(t * 0.45);

        if (actor.phaseTimer >= GAME_CONFIG.characterEmergeDuration) {
          actor.phase = 'windup';
          actor.phaseTimer = 0;
        }
      } else if (actor.phase === 'windup') {
        const t = Math.min(1, actor.phaseTimer / GAME_CONFIG.characterWindupDuration);
        actor.rig.setWindupPose(t);
        const blink = 0.55 + 0.45 * Math.sin(this.elapsed * 32);
        actor.rig.setTelegraphIntensity(Math.min(1, t * 0.6 + blink * 0.5));

        if (actor.phaseTimer >= GAME_CONFIG.characterWindupDuration) {
          actor.phase = 'release';
          actor.phaseTimer = 0;
          if (!actor.hasThrown) {
            actor.hasThrown = true;
            this.launchProjectile(actor, birdSphere.y, pipeZs);
          }
        }
      } else if (actor.phase === 'release') {
        const t = Math.min(1, actor.phaseTimer / 0.28);
        actor.rig.setReleasePose(t);
        actor.rig.setTelegraphIntensity(Math.max(0, 1 - t * 2));
        if (actor.phaseTimer >= 0.28) {
          actor.phase = 'retreat';
          actor.phaseTimer = 0;
        }
      } else {
        const t = Math.min(1, actor.phaseTimer / GAME_CONFIG.characterRetreatDuration);
        const easeIn = t * t;
        actor.rig.setTelegraphIntensity(0);
        if (actor.style === 'burrow') {
          actor.rig.root.position.y = -3.6 * easeIn;
        } else if (actor.style === 'tree') {
          actor.rig.root.position.x = actor.side * (-0.7 + 2.15 * easeIn);
          actor.rig.root.position.z = 0.05 - 0.55 * easeIn;
        } else {
          actor.rig.root.position.y = actor.baseY;
        }

        if (actor.phaseTimer >= GAME_CONFIG.characterRetreatDuration || actor.z > GAME_CONFIG.pipeDespawnZ) {
          this.disposeActor(actor);
          this.actors.splice(i, 1);
        }
      }
    }

    // === Update Projectiles & Exact Real-Time 3D Collisions ===
    for (let i = this.projectiles.length - 1; i >= 0; i -= 1) {
      const proj = this.projectiles[i];
      proj.age += dt;

      if (proj.id === 'peach') {
        // Sine-wave floating crown ring
        proj.pos.x += proj.vel.x * dt;
        proj.pos.z += proj.vel.z * dt;
        proj.baseCurveY += proj.vel.y * dt;
        proj.pos.y = proj.baseCurveY + Math.sin(proj.age * proj.sineFreq) * proj.sineAmp;
      } else {
        proj.vel.y += proj.gravity * dt;
        proj.pos.x += proj.vel.x * dt;
        proj.pos.y += proj.vel.y * dt;
        proj.pos.z += proj.vel.z * dt;

        // Ground bounce / Yoshi egg shatter
        const floorY = GAME_CONFIG.groundY + proj.visual.colliderRadius;
        if (proj.pos.y <= floorY) {
          proj.pos.y = floorY;
          if (proj.bouncesLeft > 0) {
            proj.bouncesLeft -= 1;
            if (proj.id === 'luigi') {
              proj.vel.y = 6.2;
            } else {
              proj.vel.y = 5.4;
            }
          } else if (proj.shatterOnGround) {
            this.particles.emitEggShatter(proj.pos.x, GAME_CONFIG.groundY, proj.pos.z);
            this.disposeProjectile(proj);
            this.projectiles.splice(i, 1);
            continue;
          } else {
            proj.vel.y = 0;
          }
        }
      }

      if (proj.pos.z >= 0) {
        proj.passedPlane = true;
      }

      // Sync visual mesh directly with simulated physics position
      proj.visual.group.position.copy(proj.pos);
      proj.visual.updateVisual(dt, this.elapsed);

      // Trail particles
      proj.trailTimer += dt;
      if (proj.trailTimer >= 0.045) {
        proj.trailTimer = 0;
        this.particles.emitProjectileTrail(
          proj.pos.x,
          proj.pos.y,
          proj.pos.z,
          proj.visual.trailColor,
          proj.id === 'bowser' ? 0.22 : 0.15
        );
      }

      // Exact real-time 3D collision check against bird sphere
      if (checkCollision) {
        const projSphere: Sphere = {
          x: proj.visual.group.position.x,
          y: proj.visual.group.position.y,
          z: proj.visual.group.position.z,
          radius: proj.visual.colliderRadius,
        };
        if (sphereIntersectsSphere(birdSphere, projSphere)) {
          return {
            characterId: proj.id,
            detail: `Trúng ${PROJECTILE_DISPLAY_NAMES[proj.id]}!`,
          };
        }
      }

      // Cleanup once behind camera or expired
      if (proj.pos.z > GAME_CONFIG.projectileDespawnZ || proj.age > 5.0) {
        this.disposeProjectile(proj);
        this.projectiles.splice(i, 1);
      }
    }

    return null;
  }

  /**
   * Removes active projectiles and close-by ambush actors inside [minZ, maxZ]
   * so reviving never drops the player directly into an incoming hit.
   */
  public clearNearbyHazards(minZ: number, maxZ: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i -= 1) {
      const z = this.projectiles[i].pos.z;
      if (z >= minZ && z <= maxZ) {
        this.disposeProjectile(this.projectiles[i]);
        this.projectiles.splice(i, 1);
      }
    }
    for (let i = this.actors.length - 1; i >= 0; i -= 1) {
      const actor = this.actors[i];
      if (!actor.hasThrown && actor.z >= minZ - 8 && actor.z <= maxZ) {
        this.disposeActor(actor);
        this.actors.splice(i, 1);
      }
    }
  }

  public clear(): void {
    for (let i = 0; i < this.actors.length; i += 1) {
      this.disposeActor(this.actors[i]);
    }
    this.actors.length = 0;

    for (let i = 0; i < this.projectiles.length; i += 1) {
      this.disposeProjectile(this.projectiles[i]);
    }
    this.projectiles.length = 0;
  }

  public dispose(): void {
    this.clear();
  }
}
