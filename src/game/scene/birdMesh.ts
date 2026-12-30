import * as THREE from 'three';
import { GAME_CONFIG } from '../config';

export interface VoxelBird {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  leftWingPivot: THREE.Group;
  rightWingPivot: THREE.Group;
  tailPivot: THREE.Group;
  debugSphere: THREE.LineSegments;
  groundShadow: THREE.Mesh;
  updateAnimation: (
    dt: number,
    elapsed: number,
    velocityY: number,
    flapTimer: number,
    isPlaying: boolean,
    isDead: boolean,
    birdY: number
  ) => void;
  setDebugVisible: (visible: boolean) => void;
  setInvincible: (active: boolean, elapsed: number) => void;
  reset: (y: number) => void;
  dispose: () => void;
}

export function createVoxelBird(): VoxelBird {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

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

  // Voxel color palette (iconic chunky golden Flappy Bird in Minecraft style)
  const yellowMat = trackMat(new THREE.MeshStandardMaterial({ color: '#ffd426', roughness: 0.72, metalness: 0.02 }));
  const brightYellowMat = trackMat(new THREE.MeshStandardMaterial({ color: '#ffe65c', roughness: 0.7, metalness: 0.02 }));
  const bellyMat = trackMat(new THREE.MeshStandardMaterial({ color: '#fff3b8', roughness: 0.78 }));
  const wingMat = trackMat(new THREE.MeshStandardMaterial({ color: '#f5be18', roughness: 0.74 }));
  const wingTipMat = trackMat(new THREE.MeshStandardMaterial({ color: '#fff5c7', roughness: 0.74 }));
  const beakTopMat = trackMat(new THREE.MeshStandardMaterial({ color: '#ff7b1f', roughness: 0.65 }));
  const beakBottomMat = trackMat(new THREE.MeshStandardMaterial({ color: '#e65b10', roughness: 0.65 }));
  const crestMat = trackMat(new THREE.MeshStandardMaterial({ color: '#e84135', roughness: 0.72 }));
  const tailMat = trackMat(new THREE.MeshStandardMaterial({ color: '#f5a614', roughness: 0.72 }));
  const eyeWhiteMat = trackMat(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.4 }));
  const pupilMat = trackMat(new THREE.MeshStandardMaterial({ color: '#1b1d24', roughness: 0.35 }));
  const browMat = trackMat(new THREE.MeshStandardMaterial({ color: '#8f470c', roughness: 0.8 }));

  const addBox = (
    parent: THREE.Object3D,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    castShadow = true
  ): THREE.Mesh => {
    const geo = trackGeo(new THREE.BoxGeometry(w, h, d));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  // Main chunky body (facing -Z)
  addBox(bodyGroup, 0.96, 0.86, 1.06, 0, 0, 0, yellowMat);
  // Subtle rounded-voxel top crown & belly step
  addBox(bodyGroup, 0.82, 0.16, 0.86, 0, 0.48, -0.02, brightYellowMat);
  addBox(bodyGroup, 0.78, 0.18, 0.84, 0, -0.44, 0.02, bellyMat);

  // Cute Minecraft-style red crest feathers on top
  addBox(bodyGroup, 0.2, 0.2, 0.22, 0, 0.64, -0.1, crestMat);
  addBox(bodyGroup, 0.18, 0.14, 0.2, 0, 0.59, 0.14, crestMat);

  // Beak pointing forward (-Z)
  addBox(bodyGroup, 0.42, 0.18, 0.38, 0, -0.04, -0.68, beakTopMat);
  addBox(bodyGroup, 0.36, 0.12, 0.3, 0, -0.17, -0.62, beakBottomMat);

  // Eyes (front corners + side visibility for 2D debug view)
  for (const side of [-1, 1]) {
    addBox(bodyGroup, 0.18, 0.26, 0.26, side * 0.44, 0.18, -0.34, eyeWhiteMat, false);
    addBox(bodyGroup, 0.2, 0.13, 0.13, side * 0.45, 0.18, -0.43, pupilMat, false);
    // Tiny expressive brow above eye
    addBox(bodyGroup, 0.2, 0.06, 0.26, side * 0.44, 0.34, -0.34, browMat, false);
    // Tiny tucked orange feet
    addBox(bodyGroup, 0.16, 0.12, 0.24, side * 0.24, -0.56, 0.14, beakBottomMat);
  }

  // Left wing pivot (-X shoulder)
  const leftWingPivot = new THREE.Group();
  leftWingPivot.position.set(-0.48, 0.06, 0.02);
  addBox(leftWingPivot, 0.56, 0.16, 0.58, -0.28, 0, 0, wingMat);
  addBox(leftWingPivot, 0.22, 0.14, 0.44, -0.64, -0.02, 0.05, wingTipMat);
  bodyGroup.add(leftWingPivot);

  // Right wing pivot (+X shoulder)
  const rightWingPivot = new THREE.Group();
  rightWingPivot.position.set(0.48, 0.06, 0.02);
  addBox(rightWingPivot, 0.56, 0.16, 0.58, 0.28, 0, 0, wingMat);
  addBox(rightWingPivot, 0.22, 0.14, 0.44, 0.64, -0.02, 0.05, wingTipMat);
  bodyGroup.add(rightWingPivot);

  // Tail fan pivot (+Z rear — clearly visible in 3rd-person view!)
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.04, 0.52);
  addBox(tailPivot, 0.52, 0.14, 0.38, 0, 0.02, 0.18, tailMat);
  addBox(tailPivot, 0.34, 0.12, 0.28, 0, 0.14, 0.24, brightYellowMat);
  addBox(tailPivot, 0.28, 0.1, 0.24, 0, -0.08, 0.22, crestMat);
  bodyGroup.add(tailPivot);

  // Crisp blocky ground shadow directly under the bird (huge depth-perception aid!)
  const shadowGeo = trackGeo(new THREE.PlaneGeometry(1.5, 1.5));
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#1b3812',
      transparent: true,
      opacity: 0.4,
      depthWrite: false,
    })
  );
  const groundShadow = new THREE.Mesh(shadowGeo, shadowMat);
  groundShadow.position.set(0, GAME_CONFIG.groundY + 0.04, 0);

  // Wireframe collision sphere (visible in 2D Debug mode)
  const sphereGeo = trackGeo(new THREE.SphereGeometry(GAME_CONFIG.birdRadius, 12, 10));
  const edgesGeo = trackGeo(new THREE.EdgesGeometry(sphereGeo));
  const debugMat = trackMat(
    new THREE.LineBasicMaterial({
      color: '#00f0ff',
      transparent: true,
      opacity: 0.9,
    })
  );
  const debugSphere = new THREE.LineSegments(edgesGeo, debugMat);
  debugSphere.visible = false;
  root.add(debugSphere);

  // Glowing translucent shield shell displayed during revive invincibility
  const shieldGeo = trackGeo(new THREE.BoxGeometry(1.52, 1.48, 1.62));
  const shieldMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#5efaff',
      transparent: true,
      opacity: 0,
      depthWrite: false,
    })
  );
  const shieldShell = new THREE.Mesh(shieldGeo, shieldMat);
  shieldShell.visible = false;
  root.add(shieldShell);

  const shieldEdgeGeo = trackGeo(new THREE.EdgesGeometry(shieldGeo));
  const shieldEdgeMat = trackMat(
    new THREE.LineBasicMaterial({
      color: '#fff176',
      transparent: true,
      opacity: 0,
    })
  );
  const shieldEdges = new THREE.LineSegments(shieldEdgeGeo, shieldEdgeMat);
  shieldEdges.visible = false;
  root.add(shieldEdges);

  // Track bird body standard materials for crisp blinking during invincibility
  const birdBodyMaterials: THREE.MeshStandardMaterial[] = [];
  bodyGroup.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial) {
      if (!birdBodyMaterials.includes(obj.material)) {
        birdBodyMaterials.push(obj.material);
      }
    }
  });

  let currentPitch = 0;
  let currentRoll = 0;
  let wingPhase = 0;
  let wasInvincible = false;

  const updateAnimation = (
    dt: number,
    elapsed: number,
    velocityY: number,
    flapTimer: number,
    isPlaying: boolean,
    isDead: boolean,
    birdY: number
  ): void => {
    // Update shadow size & opacity based on height above ground
    const heightAboveGround = Math.max(0, birdY - GAME_CONFIG.groundY);
    const heightFactor = Math.max(0.4, 1 - heightAboveGround / 22);
    groundShadow.position.set(0, GAME_CONFIG.groundY + 0.045, 0);
    groundShadow.scale.set(heightFactor * 1.15, 1, heightFactor * 1.15);
    shadowMat.opacity = 0.42 * heightFactor;

    if (isDead) {
      // Dramatic tumble pitch on death
      const targetPitch = -1.25;
      currentPitch += (targetPitch - currentPitch) * (1 - Math.exp(-8 * dt));
      currentRoll += dt * 3.8;
      bodyGroup.rotation.set(currentPitch, 0, Math.sin(currentRoll) * 0.45);
      // Wings frozen slightly splayed
      leftWingPivot.rotation.z = -0.55;
      rightWingPivot.rotation.z = 0.55;
      return;
    }

    if (!isPlaying) {
      // Idle gentle bobbing & relaxed flapping on Start screen
      const flap = Math.sin(elapsed * 7.5) * 0.42 + 0.1;
      leftWingPivot.rotation.z = -flap;
      rightWingPivot.rotation.z = flap;
      bodyGroup.rotation.x = Math.sin(elapsed * 3.2) * 0.08;
      bodyGroup.rotation.z = Math.sin(elapsed * 2.1) * 0.05;
      tailPivot.rotation.x = Math.sin(elapsed * 7.5) * 0.12;
      return;
    }

    // Active flight: pitch smoothly follows vertical velocity
    // (+rotation.x raises the -Z nose UP, -rotation.x pitches nose DOWN)
    const normalizedVy = Math.max(-1, Math.min(1, velocityY / 11));
    const targetPitch = normalizedVy * 0.58;
    const pitchSmooth = 1 - Math.exp(-11 * dt);
    currentPitch += (targetPitch - currentPitch) * pitchSmooth;

    // Subtle natural roll sway & tiny banking during flaps
    const targetRoll = Math.sin(elapsed * 3.6) * 0.045 + (flapTimer > 0 ? Math.sin(elapsed * 28) * 0.06 : 0);
    currentRoll += (targetRoll - currentRoll) * (1 - Math.exp(-10 * dt));

    bodyGroup.rotation.set(currentPitch, 0, currentRoll);

    // Wing flap speed scales with upward velocity and active flap burst
    let wingAngle: number;
    if (flapTimer > 0) {
      // Fast crisp downward power stroke right on flap
      const t = 1 - flapTimer / 0.24;
      wingAngle = Math.sin(t * Math.PI * 2.2) * 0.92;
    } else if (velocityY > 0.5) {
      wingPhase += dt * 16;
      wingAngle = Math.sin(wingPhase) * 0.62 + 0.08;
    } else {
      // Falling: wings lift up slightly and flutter weakly in the slipstream
      const fallRatio = Math.min(1, Math.abs(velocityY) / 14);
      wingPhase += dt * (8 + fallRatio * 5);
      wingAngle = 0.26 + fallRatio * 0.34 + Math.sin(wingPhase) * 0.12;
    }

    // For right wing (+X), +rotation.z lifts wing UP; for left wing (-X), -rotation.z lifts wing UP
    rightWingPivot.rotation.z = wingAngle;
    leftWingPivot.rotation.z = -wingAngle;

    // Tail counter-pitches subtly for life-like feel
    tailPivot.rotation.x = -normalizedVy * 0.22 + Math.sin(wingPhase) * 0.06;
  };

  const setDebugVisible = (visible: boolean): void => {
    debugSphere.visible = visible;
  };

  const setInvincible = (active: boolean, elapsed: number): void => {
    if (!active) {
      if (wasInvincible) {
        wasInvincible = false;
        shieldShell.visible = false;
        shieldEdges.visible = false;
        shieldMat.opacity = 0;
        shieldEdgeMat.opacity = 0;
        for (let i = 0; i < birdBodyMaterials.length; i += 1) {
          birdBodyMaterials[i].transparent = false;
          birdBodyMaterials[i].opacity = 1;
          birdBodyMaterials[i].emissive.set('#000000');
          birdBodyMaterials[i].emissiveIntensity = 0;
        }
      }
      return;
    }

    wasInvincible = true;
    const pulse = 0.5 + 0.5 * Math.sin(elapsed * 22);
    const shieldScale = 0.98 + pulse * 0.12;
    shieldShell.visible = true;
    shieldEdges.visible = true;
    shieldShell.scale.setScalar(shieldScale);
    shieldEdges.scale.setScalar(shieldScale * 1.03);
    shieldShell.rotation.y = elapsed * 2.4;
    shieldEdges.rotation.y = -elapsed * 2.0;
    shieldMat.opacity = 0.14 + pulse * 0.14;
    shieldEdgeMat.opacity = 0.55 + pulse * 0.4;

    const blinkOpacity = 0.45 + 0.55 * pulse;
    for (let i = 0; i < birdBodyMaterials.length; i += 1) {
      birdBodyMaterials[i].transparent = true;
      birdBodyMaterials[i].opacity = blinkOpacity;
      birdBodyMaterials[i].emissive.set('#4ef2ff');
      birdBodyMaterials[i].emissiveIntensity = 0.22 + pulse * 0.35;
    }
  };

  const reset = (y: number): void => {
    root.position.set(0, y, 0);
    bodyGroup.rotation.set(0, 0, 0);
    leftWingPivot.rotation.set(0, 0, 0);
    rightWingPivot.rotation.set(0, 0, 0);
    tailPivot.rotation.set(0, 0, 0);
    currentPitch = 0;
    currentRoll = 0;
    wingPhase = 0;
    setInvincible(false, 0);
  };

  const dispose = (): void => {
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
  };

  return {
    root,
    bodyGroup,
    leftWingPivot,
    rightWingPivot,
    tailPivot,
    debugSphere,
    groundShadow,
    updateAnimation,
    setDebugVisible,
    setInvincible,
    reset,
    dispose,
  };
}
