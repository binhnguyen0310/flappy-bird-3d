import * as THREE from 'three';
import { GAME_CONFIG } from '../config';

interface ParticleItem {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  life: number;
  maxLife: number;
  gravityScale: number;
  initialScale: number;
}

/**
 * Lightweight pooled voxel particle system for:
 * - Impact shatter debris (pipe / ground hits)
 * - Wing-flap feather puffs
 * - Golden score sparkles
 */
export class VoxelParticleSystem {
  public readonly group = new THREE.Group();
  private readonly items: ParticleItem[] = [];
  private readonly unitGeo = new THREE.BoxGeometry(1, 1, 1);

  constructor() {
    // Particles are created dynamically up to a soft pool cap
  }

  private spawn(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    color: string,
    size: number,
    life: number,
    gravityScale: number
  ): void {
    // Soft cap keeps performance silky-smooth
    if (this.items.length > 140) {
      const oldest = this.items.shift();
      if (oldest) {
        this.group.remove(oldest.mesh);
        (oldest.mesh.material as THREE.Material).dispose();
      }
    }

    const mat = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.7,
      metalness: 0.05,
    });
    const mesh = new THREE.Mesh(this.unitGeo, mat);
    mesh.position.set(x, y, z);
    mesh.scale.setScalar(size);
    mesh.castShadow = false;
    this.group.add(mesh);

    this.items.push({
      mesh,
      vx,
      vy,
      vz,
      rx: (Math.random() - 0.5) * 12,
      ry: (Math.random() - 0.5) * 12,
      life,
      maxLife: life,
      gravityScale,
      initialScale: size,
    });
  }

  /** Soft white/cream feather puff cubes emitted on wing flap */
  public emitFlapPuff(x: number, y: number, z: number): void {
    const colors = ['#fffef0', '#fff0a6', '#e6f4ff'];
    for (let i = 0; i < 6; i += 1) {
      const angle = (i / 6) * Math.PI * 2 + Math.random() * 0.4;
      const spread = 1.4 + Math.random() * 1.3;
      this.spawn(
        x + Math.cos(angle) * 0.35,
        y - 0.25,
        z + 0.1 + Math.sin(angle) * 0.2,
        Math.cos(angle) * spread,
        -1.2 - Math.random() * 1.6,
        2.5 + Math.random() * 2.5,
        colors[i % colors.length],
        0.16 + Math.random() * 0.1,
        0.34 + Math.random() * 0.16,
        0.18
      );
    }
  }

  /** Celebratory sparkle voxels on passing a pipe */
  public emitScoreSparkle(x: number, y: number, z: number): void {
    const colors = ['#ffe94d', '#52f7ff', '#62ff9b', '#ffffff'];
    for (let i = 0; i < 12; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 2.6 + Math.random() * 3.8;
      this.spawn(
        x + (Math.random() - 0.5) * 0.8,
        y + (Math.random() - 0.5) * 0.6,
        z - 0.6,
        Math.cos(angle) * speed,
        1.5 + Math.random() * 3.8,
        (Math.random() - 0.5) * 2.5,
        colors[i % colors.length],
        0.18 + Math.random() * 0.12,
        0.5 + Math.random() * 0.28,
        0.4
      );
    }
  }

  /** Big voxel shatter explosion on pipe or ground collision */
  public emitImpactBurst(x: number, y: number, z: number, kind: 'pipe' | 'ground'): void {
    const palette =
      kind === 'pipe'
        ? ['#ffd426', '#ff7b1f', '#4ec23a', '#6ef056', '#e84135', '#fff2a8']
        : ['#ffd426', '#8a5f38', '#67b442', '#7a522d', '#ff7b1f', '#fff3b8'];

    for (let i = 0; i < 28; i += 1) {
      const theta = Math.random() * Math.PI * 2;
      const speed = 2.5 + Math.random() * 6.5;
      this.spawn(
        x + (Math.random() - 0.5) * 0.7,
        y + (Math.random() - 0.5) * 0.6,
        z + (Math.random() - 0.5) * 0.6,
        Math.cos(theta) * speed,
        2.5 + Math.random() * 7.5,
        Math.sin(theta) * speed,
        palette[i % palette.length],
        0.22 + Math.random() * 0.22,
        0.85 + Math.random() * 0.55,
        1.0
      );
    }
  }

  /** Chunky soil & rock splash when a character burrows up from the ground */
  public emitDirtBurst(x: number, y: number, z: number, count = 16): void {
    const palette = ['#6e4a2b', '#8a5f38', '#4f351e', '#65b33d', '#9b9b92'];
    for (let i = 0; i < count; i += 1) {
      const theta = Math.random() * Math.PI * 2;
      const speed = 1.6 + Math.random() * 4.2;
      this.spawn(
        x + (Math.random() - 0.5) * 1.1,
        y + 0.15,
        z + (Math.random() - 0.5) * 1.1,
        Math.cos(theta) * speed,
        3.5 + Math.random() * 5.2,
        Math.sin(theta) * speed,
        palette[i % palette.length],
        0.18 + Math.random() * 0.22,
        0.55 + Math.random() * 0.38,
        0.95
      );
    }
  }

  /** Rising ember / smoke cubes for fire column telegraph & eruption */
  public emitFireSparks(x: number, y: number, z: number, count = 6, speedY = 6.5): void {
    const palette = ['#ff481a', '#ff9421', '#ffe45c', '#523428'];
    for (let i = 0; i < count; i += 1) {
      this.spawn(
        x + (Math.random() - 0.5) * 1.8,
        y + Math.random() * 0.3,
        z + (Math.random() - 0.5) * 1.8,
        (Math.random() - 0.5) * 2.2,
        speedY * (0.6 + Math.random() * 0.7),
        (Math.random() - 0.5) * 2.2,
        palette[i % palette.length],
        0.16 + Math.random() * 0.18,
        0.38 + Math.random() * 0.32,
        -0.12
      );
    }
  }

  /** Small harmless shell & spot shards when a Yoshi egg shatters on the ground */
  public emitEggShatter(x: number, y: number, z: number): void {
    const palette = ['#ffffff', '#f2f7f0', '#54d948', '#2faa27'];
    for (let i = 0; i < 12; i += 1) {
      const theta = Math.random() * Math.PI * 2;
      const speed = 1.8 + Math.random() * 3.2;
      this.spawn(
        x + (Math.random() - 0.5) * 0.4,
        y + 0.2,
        z + (Math.random() - 0.5) * 0.4,
        Math.cos(theta) * speed,
        2.5 + Math.random() * 3.5,
        Math.sin(theta) * speed,
        palette[i % palette.length],
        0.14 + Math.random() * 0.1,
        0.48 + Math.random() * 0.25,
        0.8
      );
    }
  }

  /** Tiny glow trail cube behind moving projectiles */
  public emitProjectileTrail(x: number, y: number, z: number, color: string, size = 0.16): void {
    this.spawn(
      x + (Math.random() - 0.5) * 0.2,
      y + (Math.random() - 0.5) * 0.2,
      z + (Math.random() - 0.5) * 0.2,
      (Math.random() - 0.5) * 0.8,
      0.3 + Math.random() * 0.9,
      (Math.random() - 0.5) * 0.8,
      color,
      size,
      0.22 + Math.random() * 0.14,
      0.0
    );
  }

  /** Celebratory voxel confetti burst for the score 100 victory screen */
  public emitConfettiBurst(x: number, y: number, z: number, count = 20): void {
    const palette = ['#ff3b3b', '#38d948', '#ff6bd6', '#ffe438', '#42c8ff', '#ff9421', '#ffffff'];
    for (let i = 0; i < count; i += 1) {
      const theta = Math.random() * Math.PI * 2;
      const spread = 2.0 + Math.random() * 5.8;
      this.spawn(
        x + (Math.random() - 0.5) * 5.0,
        y + Math.random() * 2.5,
        z + (Math.random() - 0.5) * 2.8,
        Math.cos(theta) * spread,
        3.2 + Math.random() * 6.5,
        Math.sin(theta) * spread * 0.6,
        palette[i % palette.length],
        0.2 + Math.random() * 0.18,
        1.4 + Math.random() * 0.9,
        0.28
      );
    }
  }


  public update(dt: number, scrollSpeed: number, isScrolling: boolean): void {
    for (let i = this.items.length - 1; i >= 0; i -= 1) {
      const p = this.items[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.group.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.items.splice(i, 1);
        continue;
      }

      p.vy += GAME_CONFIG.gravity * p.gravityScale * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += (p.vz + (isScrolling ? scrollSpeed * 0.35 : 0)) * dt;

      // Ground bounce for solid voxel debris
      if (p.mesh.position.y < GAME_CONFIG.groundY + p.initialScale * 0.5) {
        p.mesh.position.y = GAME_CONFIG.groundY + p.initialScale * 0.5;
        p.vy = -p.vy * 0.38;
        p.vx *= 0.72;
        p.vz *= 0.72;
      }

      p.mesh.rotation.x += p.rx * dt;
      p.mesh.rotation.y += p.ry * dt;

      const t = Math.max(0, p.life / p.maxLife);
      p.mesh.scale.setScalar(p.initialScale * (0.2 + 0.8 * t));
    }
  }

  public clear(): void {
    for (let i = 0; i < this.items.length; i += 1) {
      this.group.remove(this.items[i].mesh);
      (this.items[i].mesh.material as THREE.Material).dispose();
    }
    this.items.length = 0;
  }

  public dispose(): void {
    this.clear();
    this.unitGeo.dispose();
  }
}
