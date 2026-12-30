import * as THREE from 'three';
import { GAME_CONFIG } from '../config';
import type { CharacterId } from '../types';

export interface ProjectileVisual {
  group: THREE.Group;
  colliderRadius: number;
  trailColor: string;
  updateVisual: (dt: number, elapsed: number) => void;
  setDebugVisible: (visible: boolean) => void;
  dispose: () => void;
}

const PROJECTILE_RADII: Record<CharacterId, number> = {
  mario: 0.62,
  luigi: 0.66,
  peach: 0.68,
  bowser: 0.82,
  yoshi: 0.6,
};

export function createVoxelProjectile(id: CharacterId): ProjectileVisual {
  const group = new THREE.Group();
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

  const addBox = (
    parent: THREE.Object3D,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  };

  const innerPivot = new THREE.Group();
  group.add(innerPivot);

  let trailColor = '#ff8b2e';
  let spinMode: 'fireball' | 'shell' | 'crown' | 'hammer' | 'egg' = 'fireball';

  if (id === 'mario') {
    // Glowing orange-red Fireball with bright yellow core
    spinMode = 'fireball';
    trailColor = '#ff7b1c';
    const coreMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#fff176',
        emissive: '#ffaa00',
        emissiveIntensity: 1.4,
        roughness: 0.25,
      })
    );
    const outerMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#ff511a',
        emissive: '#ff2f00',
        emissiveIntensity: 1.0,
        roughness: 0.3,
      })
    );
    addBox(innerPivot, 0.72, 0.72, 0.72, 0, 0, 0, coreMat);
    addBox(innerPivot, 0.94, 0.44, 0.44, 0, 0, 0, outerMat);
    addBox(innerPivot, 0.44, 0.94, 0.44, 0, 0, 0, outerMat);
    addBox(innerPivot, 0.44, 0.44, 0.94, 0, 0, 0, outerMat);
  } else if (id === 'luigi') {
    // Green Koopa Shell gliding/bouncing low
    spinMode = 'shell';
    trailColor = '#4cff6a';
    const greenMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#20c439',
        emissive: '#0c5e18',
        emissiveIntensity: 0.45,
        roughness: 0.45,
      })
    );
    const rimMat = trackMat(new THREE.MeshStandardMaterial({ color: '#f7fff4', roughness: 0.5 }));
    const bellyMat = trackMat(new THREE.MeshStandardMaterial({ color: '#f2e096', roughness: 0.65 }));
    addBox(innerPivot, 1.18, 0.32, 1.18, 0, -0.06, 0, rimMat);
    addBox(innerPivot, 1.04, 0.44, 1.04, 0, 0.22, 0, greenMat);
    addBox(innerPivot, 0.76, 0.2, 0.76, 0, 0.48, 0, greenMat);
    addBox(innerPivot, 0.94, 0.18, 0.94, 0, -0.24, 0, bellyMat);
  } else if (id === 'peach') {
    // Glowing pink energy ring with golden crown core
    spinMode = 'crown';
    trailColor = '#ff72df';
    const ringMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#ff66d4',
        emissive: '#ff1fb8',
        emissiveIntensity: 1.25,
        roughness: 0.25,
      })
    );
    const crownMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#ffe047',
        emissive: '#ffa600',
        emissiveIntensity: 0.85,
        roughness: 0.3,
      })
    );
    const ringGeo = trackGeo(new THREE.TorusGeometry(0.68, 0.14, 6, 8));
    const ring = new THREE.Mesh(ringGeo, ringMat);
    innerPivot.add(ring);
    addBox(innerPivot, 0.46, 0.22, 0.46, 0, -0.06, 0, crownMat);
    addBox(innerPivot, 0.14, 0.22, 0.14, -0.18, 0.16, 0, crownMat);
    addBox(innerPivot, 0.14, 0.28, 0.14, 0, 0.19, 0, crownMat);
    addBox(innerPivot, 0.14, 0.22, 0.14, 0.18, 0.16, 0, crownMat);
  } else if (id === 'bowser') {
    // Heavy spiked fire boulder / hammer
    spinMode = 'hammer';
    trailColor = '#ff6a1f';
    const rockMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#3a3430',
        emissive: '#a62608',
        emissiveIntensity: 0.5,
        roughness: 0.85,
      })
    );
    const lavaMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#ff8a1f',
        emissive: '#ff4200',
        emissiveIntensity: 1.35,
        roughness: 0.25,
      })
    );
    const spikeMat = trackMat(new THREE.MeshStandardMaterial({ color: '#f2f2eb', roughness: 0.45 }));
    addBox(innerPivot, 1.18, 1.12, 1.18, 0, 0, 0, rockMat);
    addBox(innerPivot, 1.24, 0.22, 1.24, 0, 0, 0, lavaMat);
    // 6 iron spikes
    addBox(innerPivot, 0.28, 0.36, 0.28, 0, 0.72, 0, spikeMat);
    addBox(innerPivot, 0.28, 0.36, 0.28, 0, -0.72, 0, spikeMat);
    addBox(innerPivot, 0.36, 0.28, 0.28, 0.72, 0, 0, spikeMat);
    addBox(innerPivot, 0.36, 0.28, 0.28, -0.72, 0, 0, spikeMat);
    addBox(innerPivot, 0.28, 0.28, 0.36, 0, 0, 0.72, spikeMat);
    addBox(innerPivot, 0.28, 0.28, 0.36, 0, 0, -0.72, spikeMat);
  } else {
    // Yoshi Egg (white voxel egg with green spots)
    spinMode = 'egg';
    trailColor = '#66f25c';
    const whiteMat = trackMat(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.48 }));
    const spotMat = trackMat(new THREE.MeshStandardMaterial({ color: '#3ed437', roughness: 0.55 }));
    addBox(innerPivot, 0.88, 1.08, 0.88, 0, 0, 0, whiteMat);
    addBox(innerPivot, 0.68, 0.22, 0.68, 0, 0.56, 0, whiteMat);
    // Green spots on all 4 sides
    addBox(innerPivot, 0.32, 0.32, 0.94, 0.16, 0.12, 0, spotMat);
    addBox(innerPivot, 0.28, 0.28, 0.94, -0.18, -0.22, 0, spotMat);
    addBox(innerPivot, 0.94, 0.3, 0.3, 0, 0.1, -0.16, spotMat);
    addBox(innerPivot, 0.94, 0.26, 0.26, 0, -0.24, 0.18, spotMat);
  }

  const colliderRadius = PROJECTILE_RADII[id] * GAME_CONFIG.projectileHitRadiusScale;

  // Wireframe collider sphere (visible only in 2D debug camera mode)
  const debugSphereGeo = trackGeo(new THREE.SphereGeometry(colliderRadius, 10, 8));
  const debugEdgesGeo = trackGeo(new THREE.EdgesGeometry(debugSphereGeo));
  const debugMat = trackMat(
    new THREE.LineBasicMaterial({
      color: '#ffeb3b',
      transparent: true,
      opacity: 0.9,
    })
  );
  const debugWire = new THREE.LineSegments(debugEdgesGeo, debugMat);
  debugWire.visible = false;
  group.add(debugWire);

  const updateVisual = (dt: number, elapsed: number): void => {
    if (spinMode === 'fireball') {
      innerPivot.rotation.x += dt * 9.5;
      innerPivot.rotation.y += dt * 11.0;
      const pulse = 0.94 + Math.sin(elapsed * 22) * 0.1;
      innerPivot.scale.setScalar(pulse);
    } else if (spinMode === 'shell') {
      innerPivot.rotation.y += dt * 16.0;
    } else if (spinMode === 'crown') {
      innerPivot.rotation.z += dt * 5.5;
      innerPivot.rotation.y += dt * 3.2;
      const pulse = 0.95 + Math.sin(elapsed * 14) * 0.08;
      innerPivot.scale.setScalar(pulse);
    } else if (spinMode === 'hammer') {
      innerPivot.rotation.x += dt * 7.2;
      innerPivot.rotation.z += dt * 6.0;
    } else {
      innerPivot.rotation.x += dt * 5.8;
      innerPivot.rotation.z += dt * 4.2;
    }
  };

  const setDebugVisible = (visible: boolean): void => {
    debugWire.visible = visible;
  };

  const dispose = (): void => {
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
  };

  return { group, colliderRadius, trailColor, updateVisual, setDebugVisible, dispose };
}
