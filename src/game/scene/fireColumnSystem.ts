import * as THREE from 'three';
import { sphereIntersectsAABB } from '../collision';
import { GAME_CONFIG } from '../config';
import type { AABB, Sphere } from '../types';
import type { VoxelParticleSystem } from './particles';

type FirePhase = 'telegraph' | 'rise' | 'hold' | 'fade';

interface PendingFireTrigger {
  delayLeft: number;
}

interface FireColumnEntity {
  z: number;
  phase: FirePhase;
  timer: number;
  currentHeight: number;
  root: THREE.Group;
  telegraphGroup: THREE.Group;
  pillarGroup: THREE.Group;
  coreMesh: THREE.Mesh;
  outerMesh: THREE.Mesh;
  ringMeshes: THREE.Mesh[];
  flashMat: THREE.MeshBasicMaterial;
  crackMat: THREE.MeshBasicMaterial;
  coreMat: THREE.MeshBasicMaterial;
  outerMat: THREE.MeshBasicMaterial;
  debugWire: THREE.LineSegments;
  sparkTimer: number;
  geometries: THREE.BufferGeometry[];
  materials: THREE.Material[];
}

/**
 * Manages the final climax trap (scores 90–99):
 * Exactly 5 randomized vertical fire columns erupting from the ground,
 * each with a mandatory exact 0.5s ground warning telegraph before activating its hitbox.
 */
export class FireColumnSystem {
  public readonly group = new THREE.Group();

  private readonly particles: VoxelParticleSystem;
  private readonly onTelegraphSound: () => void;
  private readonly onEruptSound: () => void;
  private readonly onEruptShake: () => void;
  private readonly onColumnSpawned: () => void;

  private readonly pendingTriggers: PendingFireTrigger[] = [];
  private readonly columns: FireColumnEntity[] = [];
  private debugVisible = false;
  private elapsed = 0;

  constructor(
    particles: VoxelParticleSystem,
    callbacks: {
      onTelegraphSound: () => void;
      onEruptSound: () => void;
      onEruptShake: () => void;
      onColumnSpawned: () => void;
    }
  ) {
    this.particles = particles;
    this.onTelegraphSound = callbacks.onTelegraphSound;
    this.onEruptSound = callbacks.onEruptSound;
    this.onEruptShake = callbacks.onEruptShake;
    this.onColumnSpawned = callbacks.onColumnSpawned;
  }

  public scheduleColumn(delaySeconds: number): void {
    this.pendingTriggers.push({ delayLeft: Math.max(0, delaySeconds) });
  }

  private pickFairSpawnZ(pipeZs: number[]): number {
    // Choose a random spot ahead on the lane so the player sees the 0.5s telegraph clearly
    // and reaches it during/just as it erupts if they don't adjust.
    for (let attempt = 0; attempt < 12; attempt += 1) {
      const candidateZ = -(9.5 + Math.random() * 9.5); // 0.76s–1.52s ahead at scrollSpeed=12.5
      let tooCloseToPipe = false;
      for (let i = 0; i < pipeZs.length; i += 1) {
        if (Math.abs(candidateZ - pipeZs[i]) < 4.0) {
          tooCloseToPipe = true;
          break;
        }
      }
      let tooCloseToColumn = false;
      for (let i = 0; i < this.columns.length; i += 1) {
        if (Math.abs(candidateZ - this.columns[i].z) < 5.5) {
          tooCloseToColumn = true;
          break;
        }
      }
      if (!tooCloseToPipe && !tooCloseToColumn) {
        return candidateZ;
      }
    }
    return -(12 + Math.random() * 10);
  }

  private spawnColumnNow(pipeZs: number[]): void {
    const z = this.pickFairSpawnZ(pipeZs);
    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];

    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      geometries.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      materials.push(m);
      return m;
    };

    const root = new THREE.Group();
    root.position.set(0, GAME_CONFIG.groundY, z);

    // === 0.5s Ground Telegraph Warning (red/orange flash ring + glowing floor cracks) ===
    const telegraphGroup = new THREE.Group();
    const flashMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: '#ff3b14',
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    const crackMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: '#ffcf33',
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );

    const w = GAME_CONFIG.fireColumnHalfWidth * 2;
    const d = GAME_CONFIG.fireColumnHalfDepth * 2;

    const scorchPad = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(w + 1.4, d + 1.4)), flashMat);
    scorchPad.rotation.x = -Math.PI / 2;
    scorchPad.position.y = 0.06;
    telegraphGroup.add(scorchPad);

    const crackBar1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w + 1.8, 0.08, 0.28)), crackMat);
    crackBar1.position.y = 0.08;
    crackBar1.rotation.y = Math.PI / 4;
    telegraphGroup.add(crackBar1);

    const crackBar2 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w + 1.8, 0.08, 0.28)), crackMat);
    crackBar2.position.y = 0.08;
    crackBar2.rotation.y = -Math.PI / 4;
    telegraphGroup.add(crackBar2);

    const warningRing = new THREE.Mesh(trackGeo(new THREE.RingGeometry(1.15, 1.65, 8)), crackMat);
    warningRing.rotation.x = -Math.PI / 2;
    warningRing.position.y = 0.09;
    telegraphGroup.add(warningRing);

    root.add(telegraphGroup);

    // === Erupting Vertical Fire Column (voxel blocky style) ===
    const pillarGroup = new THREE.Group();
    pillarGroup.visible = false;

    const coreMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: '#fff59d',
        transparent: true,
        opacity: 0.95,
      })
    );
    const outerMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: '#ff4e14',
        transparent: true,
        opacity: 0.72,
      })
    );

    const coreMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w * 0.56, 1, d * 0.56)), coreMat);
    coreMesh.position.y = 0.5;
    pillarGroup.add(coreMesh);

    const outerMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, 1, d)), outerMat);
    outerMesh.position.y = 0.5;
    pillarGroup.add(outerMesh);

    // Chunky swirling flame collar blocks along the pillar height
    const ringGeo = trackGeo(new THREE.BoxGeometry(w + 0.55, 0.75, d + 0.55));
    const ringMeshes: THREE.Mesh[] = [];
    for (let r = 0; r < 5; r += 1) {
      const rm = new THREE.Mesh(ringGeo, outerMat);
      rm.position.y = r * 2.8 + 1.0;
      pillarGroup.add(rm);
      ringMeshes.push(rm);
    }

    root.add(pillarGroup);

    // Debug wireframe collider synced to exact AABB
    const dbgBoxGeo = trackGeo(new THREE.BoxGeometry(w, GAME_CONFIG.fireColumnHeight, d));
    const dbgEdgeGeo = trackGeo(new THREE.EdgesGeometry(dbgBoxGeo));
    dbgBoxGeo.dispose();
    const dbgMat = trackMat(
      new THREE.LineBasicMaterial({
        color: '#ff2200',
        transparent: true,
        opacity: 0.95,
      })
    );
    const debugWire = new THREE.LineSegments(dbgEdgeGeo, dbgMat);
    debugWire.position.y = GAME_CONFIG.fireColumnHeight * 0.5;
    debugWire.visible = false;
    root.add(debugWire);

    this.group.add(root);
    this.columns.push({
      z,
      phase: 'telegraph',
      timer: 0,
      currentHeight: 0,
      root,
      telegraphGroup,
      pillarGroup,
      coreMesh,
      outerMesh,
      ringMeshes,
      flashMat,
      crackMat,
      coreMat,
      outerMat,
      debugWire,
      sparkTimer: 0,
      geometries,
      materials,
    });

    this.particles.emitFireSparks(0, GAME_CONFIG.groundY + 0.1, z, 8, 4.5);
    this.onTelegraphSound();
    this.onColumnSpawned();
  }

  private disposeColumn(col: FireColumnEntity): void {
    this.group.remove(col.root);
    for (let i = 0; i < col.geometries.length; i += 1) {
      col.geometries[i].dispose();
    }
    for (let i = 0; i < col.materials.length; i += 1) {
      col.materials[i].dispose();
    }
  }

  public setDebugVisible(visible: boolean): void {
    this.debugVisible = visible;
    for (let i = 0; i < this.columns.length; i += 1) {
      const col = this.columns[i];
      col.debugWire.visible = visible && (col.phase === 'rise' || col.phase === 'hold');
    }
  }

  public update(dt: number, birdSphere: Sphere, pipeZs: number[], checkCollision: boolean): boolean {
    this.elapsed += dt;

    // Drain delayed triggers scheduled during 90–99
    for (let i = this.pendingTriggers.length - 1; i >= 0; i -= 1) {
      this.pendingTriggers[i].delayLeft -= dt;
      if (this.pendingTriggers[i].delayLeft <= 0) {
        this.pendingTriggers.splice(i, 1);
        this.spawnColumnNow(pipeZs);
      }
    }

    const scrollDz = GAME_CONFIG.scrollSpeed * dt;

    for (let i = this.columns.length - 1; i >= 0; i -= 1) {
      const col = this.columns[i];
      col.timer += dt;
      col.z += scrollDz;
      col.root.position.set(0, GAME_CONFIG.groundY, col.z);

      if (col.phase === 'telegraph') {
        // Exact 0.5s warning flash + rising embers; hitbox is OFF
        const t = Math.min(1, col.timer / GAME_CONFIG.fireColumnTelegraphDuration);
        const pulse = 0.5 + 0.5 * Math.sin(this.elapsed * 42);
        col.flashMat.opacity = 0.42 + pulse * 0.48;
        col.flashMat.color.set(pulse > 0.5 ? '#ff2a00' : '#ff9900');
        col.crackMat.opacity = 0.55 + (1 - pulse) * 0.45;
        const s = 0.88 + t * 0.25 + pulse * 0.08;
        col.telegraphGroup.scale.set(s, 1, s);

        col.sparkTimer += dt;
        if (col.sparkTimer >= 0.08) {
          col.sparkTimer = 0;
          this.particles.emitFireSparks(0, GAME_CONFIG.groundY + 0.1, col.z, 5, 5.5);
        }

        if (col.timer >= GAME_CONFIG.fireColumnTelegraphDuration) {
          col.phase = 'rise';
          col.timer = 0;
          col.pillarGroup.visible = true;
          col.debugWire.visible = this.debugVisible;
          this.particles.emitFireSparks(0, GAME_CONFIG.groundY + 0.3, col.z, 18, 12.0);
          this.onEruptSound();
          this.onEruptShake();
        }
      } else if (col.phase === 'rise') {
        const t = Math.min(1, col.timer / GAME_CONFIG.fireColumnRiseDuration);
        const ease = 1 - Math.pow(1 - t, 3);
        col.currentHeight = GAME_CONFIG.fireColumnHeight * ease;
        col.pillarGroup.scale.set(1, Math.max(0.05, col.currentHeight / GAME_CONFIG.fireColumnHeight), 1);
        col.coreMesh.scale.set(1, GAME_CONFIG.fireColumnHeight, 1);
        col.coreMesh.position.y = GAME_CONFIG.fireColumnHeight * 0.5;
        col.outerMesh.scale.set(1, GAME_CONFIG.fireColumnHeight, 1);
        col.outerMesh.position.y = GAME_CONFIG.fireColumnHeight * 0.5;

        if (col.timer >= GAME_CONFIG.fireColumnRiseDuration) {
          col.phase = 'hold';
          col.timer = 0;
          col.currentHeight = GAME_CONFIG.fireColumnHeight;
        }
      } else if (col.phase === 'hold') {
        col.currentHeight = GAME_CONFIG.fireColumnHeight;
        const flicker = 0.92 + Math.sin(this.elapsed * 38 + i) * 0.12;
        col.outerMesh.scale.set(flicker, GAME_CONFIG.fireColumnHeight, flicker);
        col.coreMesh.scale.set(0.92 + Math.cos(this.elapsed * 44) * 0.12, GAME_CONFIG.fireColumnHeight, 0.92 + Math.cos(this.elapsed * 44) * 0.12);
        col.outerMat.opacity = 0.66 + Math.sin(this.elapsed * 28) * 0.14;
        for (let r = 0; r < col.ringMeshes.length; r += 1) {
          const rm = col.ringMeshes[r];
          rm.rotation.y += dt * (r % 2 === 0 ? 5.5 : -5.5);
          rm.position.y = ((rm.position.y + dt * 11.5) % (GAME_CONFIG.fireColumnHeight - 1.2)) + 0.6;
        }

        col.sparkTimer += dt;
        if (col.sparkTimer >= 0.09) {
          col.sparkTimer = 0;
          this.particles.emitFireSparks(0, GAME_CONFIG.groundY + 1.2, col.z, 4, 10.5);
        }

        if (col.timer >= GAME_CONFIG.fireColumnHoldDuration) {
          col.phase = 'fade';
          col.timer = 0;
          col.debugWire.visible = false;
        }
      } else {
        const t = Math.min(1, col.timer / GAME_CONFIG.fireColumnFadeDuration);
        const inv = 1 - t;
        col.pillarGroup.scale.set(Math.max(0.05, inv), Math.max(0.05, inv), Math.max(0.05, inv));
        col.outerMat.opacity = 0.68 * inv;
        col.coreMat.opacity = 0.95 * inv;
        col.flashMat.opacity = 0.55 * inv;
        col.crackMat.opacity = 0.6 * inv;

        if (col.timer >= GAME_CONFIG.fireColumnFadeDuration || col.z > GAME_CONFIG.pipeDespawnZ) {
          this.disposeColumn(col);
          this.columns.splice(i, 1);
          continue;
        }
      }

      // Exact real-time AABB collision check ONLY during active rise/hold eruption
      if (checkCollision && (col.phase === 'rise' || col.phase === 'hold')) {
        const aabb: AABB = {
          minX: -GAME_CONFIG.fireColumnHalfWidth,
          maxX: GAME_CONFIG.fireColumnHalfWidth,
          minY: GAME_CONFIG.groundY,
          maxY: GAME_CONFIG.groundY + col.currentHeight,
          minZ: col.z - GAME_CONFIG.fireColumnHalfDepth,
          maxZ: col.z + GAME_CONFIG.fireColumnHalfDepth,
        };
        if (sphereIntersectsAABB(birdSphere, aabb)) {
          return true;
        }
      }

      if (col.z > GAME_CONFIG.pipeDespawnZ) {
        this.disposeColumn(col);
        this.columns.splice(i, 1);
      }
    }

    return false;
  }

  /**
   * Cancels any active or telegraphing fire column inside [minZ, maxZ]
   * so reviving never places the bird inside a burning pillar.
   */
  public clearNearbyHazards(minZ: number, maxZ: number): void {
    for (let i = this.columns.length - 1; i >= 0; i -= 1) {
      const col = this.columns[i];
      if (col.z >= minZ && col.z <= maxZ) {
        this.disposeColumn(col);
        this.columns.splice(i, 1);
      }
    }
  }

  public clear(): void {
    this.pendingTriggers.length = 0;
    for (let i = 0; i < this.columns.length; i += 1) {
      this.disposeColumn(this.columns[i]);
    }
    this.columns.length = 0;
  }

  public dispose(): void {
    this.clear();
  }
}
