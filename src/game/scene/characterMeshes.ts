import * as THREE from 'three';
import type { CharacterId } from '../types';

export interface VoxelCharacterRig {
  id: CharacterId;
  root: THREE.Group;
  bodyPivot: THREE.Group;
  headPivot: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  throwOriginLocal: THREE.Vector3;
  setTelegraphIntensity: (amount: number) => void;
  setWindupPose: (progress: number) => void;
  setReleasePose: (progress: number) => void;
  setIdlePose: (time: number) => void;
  setCelebratePose: (time: number, phaseOffset: number) => void;
  dispose: () => void;
}

const CHARACTER_ACCENT: Record<CharacterId, string> = {
  mario: '#ff5233',
  luigi: '#38e357',
  peach: '#ff70d9',
  bowser: '#ff8a1f',
  yoshi: '#62f24b',
};

function createBaseRigBuilder(id: CharacterId) {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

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

  const mat = (color: string, roughness = 0.72, emissive = '#000000', emissiveIntensity = 0) =>
    trackMat(
      new THREE.MeshStandardMaterial({
        color,
        roughness,
        metalness: 0.04,
        emissive,
        emissiveIntensity,
      })
    );

  const box = (
    parent: THREE.Object3D,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    material: THREE.Material,
    castShadow = true
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  // Telegraph ring/aura hovering at character feet & upper chest (flashes during ~0.4s throw windup)
  const haloMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: CHARACTER_ACCENT[id],
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const haloGeo = trackGeo(new THREE.RingGeometry(1.15, 1.55, 8));
  haloGeo.rotateX(-Math.PI / 2);
  const floorHalo = new THREE.Mesh(haloGeo, haloMat);
  floorHalo.position.y = 0.08;
  root.add(floorHalo);

  const chargeOrbMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: CHARACTER_ACCENT[id],
      transparent: true,
      opacity: 0,
      depthWrite: false,
    })
  );
  const chargeOrb = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.65, 0.65, 0.65)), chargeOrbMat);
  chargeOrb.position.set(0.95, 2.35, 0.35);
  bodyPivot.add(chargeOrb);

  const headPivot = new THREE.Group();
  const leftArmPivot = new THREE.Group();
  const rightArmPivot = new THREE.Group();
  const leftLegPivot = new THREE.Group();
  const rightLegPivot = new THREE.Group();

  const finalize = (throwOriginLocal: THREE.Vector3): VoxelCharacterRig => {
    chargeOrb.position.copy(throwOriginLocal);

    const setTelegraphIntensity = (amount: number): void => {
      const clamped = Math.max(0, Math.min(1, amount));
      haloMat.opacity = clamped * 0.85;
      const hs = 0.9 + clamped * 0.45;
      floorHalo.scale.set(hs, hs, 1);

      chargeOrbMat.opacity = clamped * 0.85;
      const os = 0.55 + clamped * 0.85;
      chargeOrb.scale.set(os, os, os);
      chargeOrb.rotation.y += 0.25 * clamped;
      chargeOrb.rotation.x += 0.18 * clamped;
    };

    const setIdlePose = (time: number): void => {
      bodyPivot.position.y = Math.abs(Math.sin(time * 3.0)) * 0.08;
      bodyPivot.rotation.set(0, 0, 0);
      headPivot.rotation.set(Math.sin(time * 2.2) * 0.06, 0, 0);
      leftArmPivot.rotation.set(Math.sin(time * 2.5) * 0.18, 0, 0.1);
      rightArmPivot.rotation.set(-Math.sin(time * 2.5) * 0.18, 0, -0.1);
      leftLegPivot.rotation.set(0, 0, 0);
      rightLegPivot.rotation.set(0, 0, 0);
    };

    const setWindupPose = (progress: number): void => {
      const p = Math.max(0, Math.min(1, progress));
      // Lean back & raise throwing arm high with subtle anticipation tremble
      const wobble = Math.sin(p * Math.PI * 10) * 0.06 * p;
      bodyPivot.rotation.x = -0.22 * p;
      bodyPivot.rotation.y = -0.35 * p;
      bodyPivot.rotation.z = wobble;
      bodyPivot.position.y = -0.1 * Math.sin(p * Math.PI);
      rightArmPivot.rotation.x = -2.2 * p;
      rightArmPivot.rotation.z = -0.45 * p;
      leftArmPivot.rotation.x = 0.55 * p;
      leftArmPivot.rotation.z = 0.28 * p;
      headPivot.rotation.x = 0.12 * p;
    };

    const setReleasePose = (progress: number): void => {
      const p = Math.max(0, Math.min(1, progress));
      const snap = Math.sin(Math.min(1, p * 2.4) * Math.PI * 0.5);
      bodyPivot.rotation.x = -0.22 + 0.58 * snap;
      bodyPivot.rotation.y = -0.35 + 0.72 * snap;
      bodyPivot.rotation.z = 0;
      rightArmPivot.rotation.x = -2.2 + 3.15 * snap;
      rightArmPivot.rotation.z = -0.45 * (1 - snap);
      leftArmPivot.rotation.x = 0.55 - 0.8 * snap;
      headPivot.rotation.x = 0.12 - 0.18 * snap;
    };

    const setCelebratePose = (time: number, phaseOffset: number): void => {
      const t = time * 6.2 + phaseOffset;
      const bounce = Math.abs(Math.sin(t));
      bodyPivot.position.y = bounce * 0.95;
      bodyPivot.rotation.x = 0;
      bodyPivot.rotation.y = Math.sin(t * 0.5) * 0.22;
      bodyPivot.rotation.z = Math.sin(t) * 0.08;
      // Happy waving arms overhead
      leftArmPivot.rotation.x = -2.65 + Math.sin(t * 1.6) * 0.35;
      leftArmPivot.rotation.z = 0.4 + Math.cos(t * 1.6) * 0.22;
      rightArmPivot.rotation.x = -2.65 - Math.sin(t * 1.6) * 0.35;
      rightArmPivot.rotation.z = -0.4 - Math.cos(t * 1.6) * 0.22;
      // Little kick legs on jump
      leftLegPivot.rotation.x = Math.sin(t) * 0.45;
      rightLegPivot.rotation.x = -Math.sin(t) * 0.45;
      headPivot.rotation.x = -0.1 + Math.sin(t * 2) * 0.08;
      setTelegraphIntensity(0);
    };

    const dispose = (): void => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    };

    return {
      id,
      root,
      bodyPivot,
      headPivot,
      leftArmPivot,
      rightArmPivot,
      leftLegPivot,
      rightLegPivot,
      throwOriginLocal,
      setTelegraphIntensity,
      setWindupPose,
      setReleasePose,
      setIdlePose,
      setCelebratePose,
      dispose,
    };
  };

  return {
    root,
    bodyPivot,
    headPivot,
    leftArmPivot,
    rightArmPivot,
    leftLegPivot,
    rightLegPivot,
    mat,
    box,
    finalize,
  };
}

function buildMarioOrLuigi(isLuigi: boolean): VoxelCharacterRig {
  const b = createBaseRigBuilder(isLuigi ? 'luigi' : 'mario');
  const heightScale = isLuigi ? 1.12 : 1.0;

  const shirtColor = isLuigi ? '#22b83f' : '#e52b2b';
  const overallColor = isLuigi ? '#163175' : '#2458d6';
  const capColor = shirtColor;
  const skinMat = b.mat('#ffd1a6', 0.72);
  const shirtMat = b.mat(shirtColor, 0.7);
  const overallMat = b.mat(overallColor, 0.72);
  const capMat = b.mat(capColor, 0.68);
  const hairMat = b.mat(isLuigi ? '#3f2614' : '#573318', 0.8);
  const gloveMat = b.mat('#ffffff', 0.65);
  const shoeMat = b.mat('#613618', 0.8);
  const buttonMat = b.mat('#ffe03b', 0.45);
  const eyeMat = b.mat('#181d26', 0.3);
  const whiteMat = b.mat('#ffffff', 0.45);

  // Legs
  b.leftLegPivot.position.set(-0.34, 0.85, 0);
  b.box(b.leftLegPivot, 0.44, 0.62, 0.48, 0, -0.31, 0, overallMat);
  b.box(b.leftLegPivot, 0.48, 0.28, 0.62, 0, -0.72, 0.08, shoeMat);
  b.bodyPivot.add(b.leftLegPivot);

  b.rightLegPivot.position.set(0.34, 0.85, 0);
  b.box(b.rightLegPivot, 0.44, 0.62, 0.48, 0, -0.31, 0, overallMat);
  b.box(b.rightLegPivot, 0.48, 0.28, 0.62, 0, -0.72, 0.08, shoeMat);
  b.bodyPivot.add(b.rightLegPivot);

  // Torso (shirt + blue overalls + golden buttons)
  b.box(b.bodyPivot, 1.15, 0.96, 0.78, 0, 1.32, 0, shirtMat);
  b.box(b.bodyPivot, 1.18, 0.56, 0.82, 0, 1.1, 0, overallMat);
  b.box(b.bodyPivot, 0.2, 0.44, 0.84, -0.32, 1.48, 0, overallMat);
  b.box(b.bodyPivot, 0.2, 0.44, 0.84, 0.32, 1.48, 0, overallMat);
  b.box(b.bodyPivot, 0.14, 0.14, 0.1, -0.32, 1.42, 0.44, buttonMat);
  b.box(b.bodyPivot, 0.14, 0.14, 0.1, 0.32, 1.42, 0.44, buttonMat);

  // Head & iconic cap (facing +Z locally so lookAt() aims directly at player/bird)
  b.headPivot.position.set(0, 1.85, 0);
  b.box(b.headPivot, 1.02, 0.92, 0.96, 0, 0.46, 0, skinMat);
  // Hair back/sides
  b.box(b.headPivot, 1.06, 0.5, 0.36, 0, 0.52, -0.36, hairMat);
  // Nose
  b.box(b.headPivot, 0.28, 0.24, 0.26, 0, 0.38, 0.54, skinMat);
  // Chunky mustache
  b.box(b.headPivot, 0.64, 0.16, 0.18, 0, 0.24, 0.52, hairMat);
  // Eyes
  for (const s of [-1, 1]) {
    b.box(b.headPivot, 0.18, 0.22, 0.08, s * 0.24, 0.52, 0.48, whiteMat, false);
    b.box(b.headPivot, 0.11, 0.16, 0.1, s * 0.24, 0.52, 0.5, eyeMat, false);
  }
  // Cap crown + brim + emblem
  b.box(b.headPivot, 1.12, 0.44, 1.08, 0, 0.98, 0.02, capMat);
  b.box(b.headPivot, 1.06, 0.14, 0.55, 0, 0.84, 0.56, capMat);
  b.box(b.headPivot, 0.34, 0.26, 0.08, 0, 1.0, 0.58, whiteMat, false);
  b.bodyPivot.add(b.headPivot);

  // Arms
  b.leftArmPivot.position.set(-0.74, 1.68, 0);
  b.box(b.leftArmPivot, 0.34, 0.62, 0.34, 0, -0.25, 0, shirtMat);
  b.box(b.leftArmPivot, 0.38, 0.34, 0.38, 0, -0.68, 0, gloveMat);
  b.bodyPivot.add(b.leftArmPivot);

  b.rightArmPivot.position.set(0.74, 1.68, 0);
  b.box(b.rightArmPivot, 0.34, 0.62, 0.34, 0, -0.25, 0, shirtMat);
  b.box(b.rightArmPivot, 0.38, 0.34, 0.38, 0, -0.68, 0, gloveMat);
  b.bodyPivot.add(b.rightArmPivot);

  b.bodyPivot.scale.set(isLuigi ? 0.96 : 1.0, heightScale, isLuigi ? 0.96 : 1.0);
  return b.finalize(new THREE.Vector3(0.82, 2.25 * heightScale, 0.55));
}

function buildPeach(): VoxelCharacterRig {
  const b = createBaseRigBuilder('peach');

  const dressMat = b.mat('#ff77b7', 0.66);
  const dressTrimMat = b.mat('#ff3f96', 0.62);
  const skinMat = b.mat('#ffd8bd', 0.72);
  const hairMat = b.mat('#ffd847', 0.62);
  const crownMat = b.mat('#ffce1c', 0.32, '#ffb300', 0.2);
  const gemRedMat = b.mat('#ff2e4c', 0.28);
  const gemBlueMat = b.mat('#2dbbff', 0.28);
  const gloveMat = b.mat('#fff5fa', 0.62);
  const eyeMat = b.mat('#1f75cc', 0.3);
  const whiteMat = b.mat('#ffffff', 0.45);

  // Legs hidden slightly under skirt but kick happily when celebrating
  b.leftLegPivot.position.set(-0.28, 0.5, 0);
  b.box(b.leftLegPivot, 0.3, 0.46, 0.34, 0, -0.24, 0, dressTrimMat);
  b.bodyPivot.add(b.leftLegPivot);

  b.rightLegPivot.position.set(0.28, 0.5, 0);
  b.box(b.rightLegPivot, 0.3, 0.46, 0.34, 0, -0.24, 0, dressTrimMat);
  b.bodyPivot.add(b.rightLegPivot);

  // Tiered pink voxel gown
  b.box(b.bodyPivot, 1.56, 0.56, 1.38, 0, 0.52, 0, dressTrimMat);
  b.box(b.bodyPivot, 1.24, 0.62, 1.06, 0, 1.06, 0, dressMat);
  b.box(b.bodyPivot, 0.88, 0.62, 0.74, 0, 1.62, 0, dressMat);
  // Blue brooch gem on chest
  b.box(b.bodyPivot, 0.24, 0.24, 0.14, 0, 1.72, 0.4, gemBlueMat, false);

  // Head + blonde hair + golden crown
  b.headPivot.position.set(0, 1.98, 0);
  b.box(b.headPivot, 0.96, 0.9, 0.92, 0, 0.48, 0, skinMat);
  // Hair framing & long back flow
  b.box(b.headPivot, 1.12, 0.36, 1.06, 0, 0.88, -0.04, hairMat);
  b.box(b.headPivot, 1.14, 1.15, 0.38, 0, 0.28, -0.44, hairMat);
  b.box(b.headPivot, 0.24, 0.62, 0.34, -0.52, 0.48, 0.18, hairMat);
  b.box(b.headPivot, 0.24, 0.62, 0.34, 0.52, 0.48, 0.18, hairMat);
  // Eyes
  for (const s of [-1, 1]) {
    b.box(b.headPivot, 0.17, 0.22, 0.08, s * 0.22, 0.5, 0.46, whiteMat, false);
    b.box(b.headPivot, 0.11, 0.16, 0.1, s * 0.22, 0.5, 0.48, eyeMat, false);
  }
  // Golden crown + tiny gems
  b.box(b.headPivot, 0.64, 0.22, 0.64, 0, 1.14, 0, crownMat);
  b.box(b.headPivot, 0.16, 0.26, 0.16, 0, 1.34, 0.24, crownMat);
  b.box(b.headPivot, 0.14, 0.22, 0.14, -0.24, 1.32, 0, crownMat);
  b.box(b.headPivot, 0.14, 0.22, 0.14, 0.24, 1.32, 0, crownMat);
  b.box(b.headPivot, 0.1, 0.1, 0.08, 0, 1.18, 0.34, gemRedMat, false);
  b.bodyPivot.add(b.headPivot);

  // Arms with puffed pink sleeves + white gloves
  b.leftArmPivot.position.set(-0.62, 1.84, 0);
  b.box(b.leftArmPivot, 0.32, 0.32, 0.32, 0, -0.06, 0, dressTrimMat);
  b.box(b.leftArmPivot, 0.24, 0.58, 0.24, 0, -0.46, 0, gloveMat);
  b.bodyPivot.add(b.leftArmPivot);

  b.rightArmPivot.position.set(0.62, 1.84, 0);
  b.box(b.rightArmPivot, 0.32, 0.32, 0.32, 0, -0.06, 0, dressTrimMat);
  b.box(b.rightArmPivot, 0.24, 0.58, 0.24, 0, -0.46, 0, gloveMat);
  b.bodyPivot.add(b.rightArmPivot);

  return b.finalize(new THREE.Vector3(0.75, 2.35, 0.55));
}

function buildBowser(): VoxelCharacterRig {
  const b = createBaseRigBuilder('bowser');

  const bodyMat = b.mat('#d9b533', 0.72);
  const bellyMat = b.mat('#f4df86', 0.78);
  const shellMat = b.mat('#276b2c', 0.72);
  const shellRimMat = b.mat('#f2e5bd', 0.72);
  const spikeMat = b.mat('#fffdf5', 0.52);
  const maneMat = b.mat('#ff5f1a', 0.65);
  const hornMat = b.mat('#fff4cf', 0.6);
  const cuffMat = b.mat('#22262e', 0.5);
  const eyeMat = b.mat('#d6241a', 0.32);

  // Heavy stompy legs
  b.leftLegPivot.position.set(-0.56, 0.92, 0);
  b.box(b.leftLegPivot, 0.62, 0.72, 0.66, 0, -0.36, 0, bodyMat);
  b.box(b.leftLegPivot, 0.68, 0.26, 0.82, 0, -0.78, 0.14, cuffMat);
  b.bodyPivot.add(b.leftLegPivot);

  b.rightLegPivot.position.set(0.56, 0.92, 0);
  b.box(b.rightLegPivot, 0.62, 0.72, 0.66, 0, -0.36, 0, bodyMat);
  b.box(b.rightLegPivot, 0.68, 0.26, 0.82, 0, -0.78, 0.14, cuffMat);
  b.bodyPivot.add(b.rightLegPivot);

  // Massive torso + cream segmented belly
  b.box(b.bodyPivot, 1.85, 1.56, 1.28, 0, 1.55, 0, bodyMat);
  b.box(b.bodyPivot, 1.28, 1.24, 0.24, 0, 1.48, 0.64, bellyMat);

  // Big green spiked shell on the back
  b.box(b.bodyPivot, 1.98, 1.66, 0.76, 0, 1.62, -0.78, shellRimMat);
  b.box(b.bodyPivot, 1.72, 1.44, 0.86, 0, 1.66, -0.92, shellMat);
  for (const sx of [-0.5, 0.5]) {
    for (const sy of [1.28, 2.02]) {
      b.box(b.bodyPivot, 0.28, 0.28, 0.44, sx, sy, -1.45, spikeMat);
    }
  }
  b.box(b.bodyPivot, 0.3, 0.3, 0.48, 0, 1.65, -1.52, spikeMat);

  // Fierce Bowser head + orange mane + horns
  b.headPivot.position.set(0, 2.38, 0.12);
  b.box(b.headPivot, 1.38, 1.06, 1.18, 0, 0.46, 0.08, bodyMat);
  b.box(b.headPivot, 1.12, 0.48, 0.56, 0, 0.26, 0.76, bellyMat);
  // Orange spiky mane & brows
  b.box(b.headPivot, 0.68, 0.48, 0.62, 0, 1.12, -0.02, maneMat);
  b.box(b.headPivot, 0.38, 0.22, 0.18, -0.38, 0.76, 0.68, maneMat, false);
  b.box(b.headPivot, 0.38, 0.22, 0.18, 0.38, 0.76, 0.68, maneMat, false);
  // Fierce eyes
  b.box(b.headPivot, 0.22, 0.2, 0.1, -0.36, 0.58, 0.68, eyeMat, false);
  b.box(b.headPivot, 0.22, 0.2, 0.1, 0.36, 0.58, 0.68, eyeMat, false);
  // Curved horns
  b.box(b.headPivot, 0.24, 0.46, 0.24, -0.62, 1.04, 0.04, hornMat);
  b.box(b.headPivot, 0.24, 0.46, 0.24, 0.62, 1.04, 0.04, hornMat);
  b.bodyPivot.add(b.headPivot);

  // Muscular arms with dark spiked cuffs
  b.leftArmPivot.position.set(-1.12, 2.02, 0.08);
  b.box(b.leftArmPivot, 0.52, 0.88, 0.52, 0, -0.34, 0, bodyMat);
  b.box(b.leftArmPivot, 0.58, 0.22, 0.58, 0, -0.66, 0, cuffMat);
  b.bodyPivot.add(b.leftArmPivot);

  b.rightArmPivot.position.set(1.12, 2.02, 0.08);
  b.box(b.rightArmPivot, 0.52, 0.88, 0.52, 0, -0.34, 0, bodyMat);
  b.box(b.rightArmPivot, 0.58, 0.22, 0.58, 0, -0.66, 0, cuffMat);
  b.bodyPivot.add(b.rightArmPivot);

  b.bodyPivot.scale.setScalar(1.08);
  return b.finalize(new THREE.Vector3(1.22, 2.75, 0.72));
}

function buildYoshi(): VoxelCharacterRig {
  const b = createBaseRigBuilder('yoshi');

  const greenMat = b.mat('#47d936', 0.68);
  const darkGreenMat = b.mat('#2da822', 0.72);
  const whiteMat = b.mat('#f8fff7', 0.72);
  const redMat = b.mat('#e8362e', 0.62);
  const orangeMat = b.mat('#ff7d1f', 0.65);
  const bootMat = b.mat('#c4541c', 0.74);
  const eyeMat = b.mat('#1a1f24', 0.3);

  // Cute boots/legs
  b.leftLegPivot.position.set(-0.34, 0.8, 0);
  b.box(b.leftLegPivot, 0.38, 0.48, 0.42, 0, -0.24, 0, greenMat);
  b.box(b.leftLegPivot, 0.44, 0.3, 0.64, 0, -0.62, 0.12, bootMat);
  b.bodyPivot.add(b.leftLegPivot);

  b.rightLegPivot.position.set(0.34, 0.8, 0);
  b.box(b.rightLegPivot, 0.38, 0.48, 0.42, 0, -0.24, 0, greenMat);
  b.box(b.rightLegPivot, 0.44, 0.3, 0.64, 0, -0.62, 0.12, bootMat);
  b.bodyPivot.add(b.rightLegPivot);

  // Dino torso + white belly + red saddle shell + tail
  b.box(b.bodyPivot, 1.12, 1.06, 0.96, 0, 1.28, 0, greenMat);
  b.box(b.bodyPivot, 0.82, 0.84, 0.24, 0, 1.22, 0.48, whiteMat);
  b.box(b.bodyPivot, 0.94, 0.62, 0.34, 0, 1.44, -0.56, redMat);
  b.box(b.bodyPivot, 1.04, 0.14, 0.4, 0, 1.24, -0.56, whiteMat);
  // Wagging tail
  b.box(b.bodyPivot, 0.46, 0.4, 0.66, 0, 0.96, -0.78, greenMat);

  // Iconic Yoshi head with big snout & raised eyes
  b.headPivot.position.set(0, 1.88, 0.08);
  b.box(b.headPivot, 0.96, 0.82, 0.88, 0, 0.42, 0, greenMat);
  // Big cheerful green snout + white cheeks
  b.box(b.headPivot, 0.78, 0.6, 0.62, 0, 0.28, 0.68, greenMat);
  b.box(b.headPivot, 1.02, 0.34, 0.54, 0, 0.22, 0.2, whiteMat);
  // Raised eyes
  for (const s of [-1, 1]) {
    b.box(b.headPivot, 0.34, 0.44, 0.38, s * 0.24, 0.84, 0.22, whiteMat);
    b.box(b.headPivot, 0.16, 0.24, 0.12, s * 0.24, 0.84, 0.4, eyeMat, false);
  }
  // Red/orange dino spine plates down back of head
  b.box(b.headPivot, 0.22, 0.28, 0.26, 0, 0.86, -0.42, orangeMat);
  b.box(b.headPivot, 0.22, 0.26, 0.26, 0, 0.52, -0.52, orangeMat);
  b.bodyPivot.add(b.headPivot);

  // Short lively dino arms
  b.leftArmPivot.position.set(-0.68, 1.56, 0.14);
  b.box(b.leftArmPivot, 0.28, 0.54, 0.3, 0, -0.22, 0, darkGreenMat);
  b.bodyPivot.add(b.leftArmPivot);

  b.rightArmPivot.position.set(0.68, 1.56, 0.14);
  b.box(b.rightArmPivot, 0.28, 0.54, 0.3, 0, -0.22, 0, darkGreenMat);
  b.bodyPivot.add(b.rightArmPivot);

  return b.finalize(new THREE.Vector3(0.72, 2.08, 0.62));
}

export function createVoxelCharacter(id: CharacterId): VoxelCharacterRig {
  switch (id) {
    case 'mario':
      return buildMarioOrLuigi(false);
    case 'luigi':
      return buildMarioOrLuigi(true);
    case 'peach':
      return buildPeach();
    case 'bowser':
      return buildBowser();
    case 'yoshi':
      return buildYoshi();
  }
}
