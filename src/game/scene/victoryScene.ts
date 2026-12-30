import * as THREE from 'three';
import { CHARACTER_ORDER, GAME_CONFIG } from '../config';
import { createVoxelCharacter, type VoxelCharacterRig } from './characterMeshes';
import type { VoxelParticleSystem } from './particles';

/**
 * Celebratory score-100 stage displaying all 5 characters (Mario, Luigi, Peach, Bowser, Yoshi)
 * jumping & waving in front of the player with periodic voxel confetti bursts.
 */
export class VictoryCelebration {
  public readonly group = new THREE.Group();

  private readonly particles: VoxelParticleSystem;
  private readonly rigs: VoxelCharacterRig[] = [];
  private readonly stageGeos: THREE.BufferGeometry[] = [];
  private readonly stageMats: THREE.Material[] = [];

  private active = false;
  private confettiTimer = 0;
  private elapsed = 0;

  constructor(particles: VoxelParticleSystem) {
    this.particles = particles;
    this.group.visible = false;
  }

  private ensureBuilt(): void {
    if (this.rigs.length > 0) return;

    // Festive golden voxel celebration carpet/stage in front of the hovering bird
    const padGeo = new THREE.BoxGeometry(16.8, 0.28, 5.8);
    const padMat = new THREE.MeshStandardMaterial({
      color: '#ffce2e',
      emissive: '#8a5500',
      emissiveIntensity: 0.25,
      roughness: 0.55,
    });
    const trimGeo = new THREE.BoxGeometry(17.4, 0.16, 6.4);
    const trimMat = new THREE.MeshStandardMaterial({ color: '#e53935', roughness: 0.65 });
    this.stageGeos.push(padGeo, trimGeo);
    this.stageMats.push(padMat, trimMat);

    const trim = new THREE.Mesh(trimGeo, trimMat);
    trim.position.set(0, GAME_CONFIG.groundY + 0.08, -9.2);
    trim.receiveShadow = true;
    this.group.add(trim);

    const pad = new THREE.Mesh(padGeo, padMat);
    pad.position.set(0, GAME_CONFIG.groundY + 0.18, -9.2);
    pad.receiveShadow = true;
    this.group.add(pad);

    // Arrange all 5 characters in a cheerful arc facing the camera/player
    const xPositions = [-5.8, -2.9, 0, 2.9, 5.8];
    const zPositions = [-7.8, -8.8, -9.6, -8.8, -7.8];

    CHARACTER_ORDER.forEach((id, idx) => {
      const rig = createVoxelCharacter(id);
      rig.root.position.set(xPositions[idx], GAME_CONFIG.groundY + 0.32, zPositions[idx]);
      // Face toward the camera (+Z)
      rig.root.lookAt(0, GAME_CONFIG.groundY + 2.2, 12);
      this.group.add(rig.root);
      this.rigs.push(rig);
    });
  }

  public show(): void {
    this.ensureBuilt();
    this.active = true;
    this.elapsed = 0;
    this.confettiTimer = 0;
    this.group.visible = true;
    this.particles.emitConfettiBurst(0, GAME_CONFIG.groundY + 6.5, -7.5, 42);
  }

  public hide(): void {
    this.active = false;
    this.group.visible = false;
  }

  public update(dt: number): void {
    if (!this.active) return;
    this.elapsed += dt;

    for (let i = 0; i < this.rigs.length; i += 1) {
      this.rigs[i].setCelebratePose(this.elapsed, i * 1.18);
    }

    this.confettiTimer += dt;
    if (this.confettiTimer >= 0.42) {
      this.confettiTimer = 0;
      const rx = (Math.random() - 0.5) * 8.0;
      const rz = -6.0 - Math.random() * 5.0;
      this.particles.emitConfettiBurst(rx, GAME_CONFIG.groundY + 6.8, rz, 14);
    }
  }

  public dispose(): void {
    this.hide();
    for (let i = 0; i < this.rigs.length; i += 1) {
      this.group.remove(this.rigs[i].root);
      this.rigs[i].dispose();
    }
    this.rigs.length = 0;
    this.stageGeos.forEach((g) => g.dispose());
    this.stageMats.forEach((m) => m.dispose());
    this.stageGeos.length = 0;
    this.stageMats.length = 0;
  }
}
