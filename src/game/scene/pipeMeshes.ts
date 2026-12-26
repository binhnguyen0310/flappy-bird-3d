import * as THREE from 'three';
import { GAME_CONFIG } from '../config';
import type { VoxelTextureSet } from './textures';

export interface PipePairEntity {
  group: THREE.Group;
  z: number;
  baseGapCenterY: number;
  gapCenterY: number;
  phase: number;
  motionBlend: number;
  scored: boolean;
  updateVisuals: (elapsed: number, isNext: boolean, isAligned: boolean) => void;
  configure: (z: number, gapCenterY: number, phase?: number, motionBlend?: number) => void;
  setGapCenterY: (gapCenterY: number) => void;
  setDebugVisible: (visible: boolean) => void;
  dispose: () => void;
}

export class PipeFactory {
  private readonly bodyGeo: THREE.BoxGeometry;
  private readonly capGeo: THREE.BoxGeometry;
  private readonly trimGeo: THREE.BoxGeometry;
  private readonly cornerTickGeo: THREE.BoxGeometry;
  private readonly groundMarkerGeo: THREE.BoxGeometry;
  private readonly debugTopGeo: THREE.EdgesGeometry;
  private readonly debugBottomGeo: THREE.EdgesGeometry;

  private readonly bodyMat: THREE.MeshStandardMaterial;
  private readonly capMat: THREE.MeshStandardMaterial;
  private readonly debugMat: THREE.LineBasicMaterial;

  private readonly pipeHeight = 24;
  private readonly capHeight = 1.05;
  private readonly capOverhang = 0.34;

  constructor(textures: VoxelTextureSet) {
    const w = GAME_CONFIG.pipeWidth;
    const d = GAME_CONFIG.pipeDepth;

    this.bodyGeo = new THREE.BoxGeometry(w, this.pipeHeight, d);
    this.capGeo = new THREE.BoxGeometry(w + this.capOverhang * 2, this.capHeight, d + this.capOverhang * 2);
    // Glowing inner rim strip lining the top & bottom edge of the gap opening
    this.trimGeo = new THREE.BoxGeometry(w + this.capOverhang * 2 + 0.14, 0.2, d + this.capOverhang * 2 + 0.14);
    this.cornerTickGeo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
    // Subtle ground guide strip beneath each pipe so you can judge distance cleanly
    this.groundMarkerGeo = new THREE.BoxGeometry(w + 1.0, 0.06, 0.55);

    const colliderBox = new THREE.BoxGeometry(w, this.pipeHeight, d);
    this.debugTopGeo = new THREE.EdgesGeometry(colliderBox);
    this.debugBottomGeo = new THREE.EdgesGeometry(colliderBox);
    colliderBox.dispose();

    this.bodyMat = new THREE.MeshStandardMaterial({
      map: textures.pipeBody,
      roughness: 0.72,
      metalness: 0.04,
    });
    this.capMat = new THREE.MeshStandardMaterial({
      map: textures.pipeCap,
      roughness: 0.65,
      metalness: 0.06,
    });
    this.debugMat = new THREE.LineBasicMaterial({
      color: '#ff5252',
      transparent: true,
      opacity: 0.92,
    });
  }

  public createPipePair(initialZ: number, initialGapY: number): PipePairEntity {
    const group = new THREE.Group();

    const w = GAME_CONFIG.pipeWidth;
    const d = GAME_CONFIG.pipeDepth;
    const halfGap = GAME_CONFIG.pipeGap * 0.5;

    // Per-pipe glowing trim & guide ring materials so the *next* pipe can highlight distinctly
    const rimMat = new THREE.MeshStandardMaterial({
      color: '#7dff9e',
      emissive: '#22e568',
      emissiveIntensity: 0.55,
      roughness: 0.35,
    });

    const ringMat = new THREE.MeshBasicMaterial({
      color: '#52f0ff',
      transparent: true,
      opacity: 0.4,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    const markerMat = new THREE.MeshBasicMaterial({
      color: '#63f5b5',
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
    });

    // Bottom pipe assembly
    const bottomGroup = new THREE.Group();
    const bottomBody = new THREE.Mesh(this.bodyGeo, this.bodyMat);
    bottomBody.position.y = -this.pipeHeight * 0.5 - this.capHeight * 0.5;
    bottomBody.castShadow = true;
    bottomBody.receiveShadow = true;
    bottomGroup.add(bottomBody);

    const bottomCap = new THREE.Mesh(this.capGeo, this.capMat);
    bottomCap.position.y = -this.capHeight * 0.5;
    bottomCap.castShadow = true;
    bottomCap.receiveShadow = true;
    bottomGroup.add(bottomCap);

    const bottomTrim = new THREE.Mesh(this.trimGeo, rimMat);
    bottomTrim.position.y = -0.1;
    bottomGroup.add(bottomTrim);
    group.add(bottomGroup);

    // Top pipe assembly
    const topGroup = new THREE.Group();
    const topBody = new THREE.Mesh(this.bodyGeo, this.bodyMat);
    topBody.position.y = this.pipeHeight * 0.5 + this.capHeight * 0.5;
    topBody.castShadow = true;
    topBody.receiveShadow = true;
    topGroup.add(topBody);

    const topCap = new THREE.Mesh(this.capGeo, this.capMat);
    topCap.position.y = this.capHeight * 0.5;
    topCap.castShadow = true;
    topCap.receiveShadow = true;
    topGroup.add(topCap);

    const topTrim = new THREE.Mesh(this.trimGeo, rimMat);
    topTrim.position.y = 0.1;
    topGroup.add(topTrim);
    group.add(topGroup);

    // Translucent square voxel positioning frame + inner diamond reticle at gap center
    const reticleGroup = new THREE.Group();
    const outerFrameBox = new THREE.BoxGeometry(w - 0.35, GAME_CONFIG.pipeGap - 0.6, 0.08);
    const outerFrameGeo = new THREE.EdgesGeometry(outerFrameBox);
    outerFrameBox.dispose();
    const outerFrameMat = new THREE.LineBasicMaterial({
      color: '#52f0ff',
      transparent: true,
      opacity: 0.45,
    });
    const outerFrame = new THREE.LineSegments(outerFrameGeo, outerFrameMat);
    outerFrame.position.z = d * 0.5 + 0.38;
    reticleGroup.add(outerFrame);

    // Translucent pulsing center target ring (flat ring facing the player)
    const ringGeo = new THREE.RingGeometry(0.68, 0.92, 4); // 4 segments = voxel diamond ring!
    ringGeo.rotateZ(Math.PI / 4);
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.position.z = d * 0.5 + 0.42;
    reticleGroup.add(ringMesh);

    // Tiny glowing center dot to align eye line straight behind the bird
    const centerDotGeo = new THREE.BoxGeometry(0.24, 0.24, 0.08);
    const centerDot = new THREE.Mesh(centerDotGeo, ringMat);
    centerDot.position.z = d * 0.5 + 0.44;
    reticleGroup.add(centerDot);

    // Corner voxel ticks framing the safe gap entrance
    const tickOffsetX = w * 0.5 - 0.25;
    const tickOffsetY = halfGap - 0.32;
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        const tick = new THREE.Mesh(this.cornerTickGeo, rimMat);
        tick.position.set(sx * tickOffsetX, sy * tickOffsetY, d * 0.5 + 0.4);
        reticleGroup.add(tick);
      }
    }
    group.add(reticleGroup);

    // Ground distance marker right under the pipe gap
    const groundMarker = new THREE.Mesh(this.groundMarkerGeo, markerMat);
    groundMarker.position.set(0, GAME_CONFIG.groundY + 0.05, 0);
    group.add(groundMarker);

    // Wireframe AABB debug colliders (visible in 2D Debug mode)
    const debugBottom = new THREE.LineSegments(this.debugBottomGeo, this.debugMat);
    debugBottom.visible = false;
    group.add(debugBottom);

    const debugTop = new THREE.LineSegments(this.debugTopGeo, this.debugMat);
    debugTop.visible = false;
    group.add(debugTop);

    const entity: PipePairEntity = {
      group,
      z: initialZ,
      baseGapCenterY: initialGapY,
      gapCenterY: initialGapY,
      phase: 0,
      motionBlend: 0,
      scored: false,
      setGapCenterY: (gapCenterY: number) => {
        entity.gapCenterY = gapCenterY;
        bottomGroup.position.y = gapCenterY - halfGap;
        topGroup.position.y = gapCenterY + halfGap;
        reticleGroup.position.y = gapCenterY;

        debugBottom.position.y = gapCenterY - halfGap - this.pipeHeight * 0.5;
        debugTop.position.y = gapCenterY + halfGap + this.pipeHeight * 0.5;
      },
      configure: (z: number, gapCenterY: number, phase = 0, motionBlend = 0) => {
        entity.z = z;
        entity.baseGapCenterY = gapCenterY;
        entity.phase = phase;
        entity.motionBlend = motionBlend;
        entity.scored = false;

        group.position.set(0, 0, z);
        entity.setGapCenterY(gapCenterY);
      },
      updateVisuals: (elapsed: number, isNext: boolean, isAligned: boolean) => {
        const pulse = 0.5 + 0.5 * Math.sin(elapsed * 5.2);
        if (isNext) {
          if (isAligned) {
            // Crisp emerald lock-on when bird is safely inside the gap band!
            ringMat.color.set('#3dff8b');
            outerFrameMat.color.set('#3dff8b');
            rimMat.emissive.set('#22ff77');
            rimMat.emissiveIntensity = 0.85 + pulse * 0.45;
            markerMat.color.set('#3dff8b');
          } else {
            // Bright cyan-amber highlight guiding attention to upcoming gap
            ringMat.color.set('#ffe259');
            outerFrameMat.color.set('#ffe259');
            rimMat.emissive.set('#3ce0ff');
            rimMat.emissiveIntensity = 0.5 + pulse * 0.35;
            markerMat.color.set('#ffe259');
          }
          const scale = 0.96 + pulse * 0.12;
          ringMesh.scale.set(scale, scale, 1);
          ringMat.opacity = 0.55 + pulse * 0.25;
          outerFrameMat.opacity = 0.65 + pulse * 0.25;
          markerMat.opacity = 0.5 + pulse * 0.22;
        } else {
          // Further pipes stay subtle so the next pipe stands out immediately
          ringMat.color.set('#7eeeff');
          outerFrameMat.color.set('#7eeeff');
          rimMat.emissive.set('#1ea84d');
          rimMat.emissiveIntensity = 0.28 + pulse * 0.12;
          ringMesh.scale.set(0.9, 0.9, 1);
          ringMat.opacity = 0.2;
          outerFrameMat.opacity = 0.2;
          markerMat.color.set('#7ce8a6');
          markerMat.opacity = 0.18;
        }
      },
      setDebugVisible: (visible: boolean) => {
        debugBottom.visible = visible;
        debugTop.visible = visible;
      },
      dispose: () => {
        outerFrameGeo.dispose();
        ringGeo.dispose();
        centerDotGeo.dispose();
        rimMat.dispose();
        ringMat.dispose();
        outerFrameMat.dispose();
        markerMat.dispose();
      },
    };

    entity.configure(initialZ, initialGapY);
    return entity;
  }

  public dispose(): void {
    this.bodyGeo.dispose();
    this.capGeo.dispose();
    this.trimGeo.dispose();
    this.cornerTickGeo.dispose();
    this.groundMarkerGeo.dispose();
    this.debugTopGeo.dispose();
    this.debugBottomGeo.dispose();
    this.bodyMat.dispose();
    this.capMat.dispose();
    this.debugMat.dispose();
  }
}
