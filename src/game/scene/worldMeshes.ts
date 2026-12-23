import * as THREE from 'three';
import { GAME_CONFIG } from '../config';
import type { VoxelTextureSet } from './textures';

export interface VoxelWorld {
  group: THREE.Group;
  update: (dt: number, scrollSpeed: number) => void;
  reset: () => void;
  dispose: () => void;
}

const GROUND_TILE_LENGTH = 16;
const GROUND_TILE_COUNT = 10; // Total 160 units along Z
const GROUND_RECYCLE_Z = 32;
const CLOUD_COUNT = 16;
const CLOUD_MIN_Z = -115;
const CLOUD_MAX_Z = 28;

export function createVoxelWorld(textures: VoxelTextureSet): VoxelWorld {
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

  // === Sky Dome ===
  const skyGeo = trackGeo(new THREE.SphereGeometry(165, 20, 16));
  const skyMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: textures.skyDome,
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    })
  );
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  group.add(skyDome);

  // === Classic Square Minecraft Sun ===
  const sunGroup = new THREE.Group();
  const sunCore = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(11, 11, 1.5)),
    trackMat(new THREE.MeshBasicMaterial({ color: '#fff8c4', fog: false }))
  );
  const sunHalo = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(15.5, 15.5, 1.0)),
    trackMat(
      new THREE.MeshBasicMaterial({
        color: '#ffe073',
        transparent: true,
        opacity: 0.32,
        fog: false,
      })
    )
  );
  sunHalo.position.z = -0.6;
  sunGroup.add(sunCore, sunHalo);
  sunGroup.position.set(-22, 34, -125);
  group.add(sunGroup);

  // === Shared Materials for Scrolling Ground & Props ===
  const laneTopMat = trackMat(new THREE.MeshStandardMaterial({ map: textures.grassLane, roughness: 0.92 }));
  const grassTopMat = trackMat(new THREE.MeshStandardMaterial({ map: textures.grassTop, roughness: 0.95 }));
  const grassSideMat = trackMat(new THREE.MeshStandardMaterial({ map: textures.grassSide, roughness: 0.95 }));
  const dirtMat = trackMat(new THREE.MeshStandardMaterial({ map: textures.dirt, roughness: 0.98 }));
  const barkMat = trackMat(new THREE.MeshStandardMaterial({ map: textures.bark, roughness: 0.92 }));
  const leavesMat = trackMat(new THREE.MeshStandardMaterial({ map: textures.leaves, roughness: 0.88 }));
  const flowerYellowMat = trackMat(new THREE.MeshStandardMaterial({ color: '#ffde2e', roughness: 0.8 }));
  const flowerRedMat = trackMat(new THREE.MeshStandardMaterial({ color: '#ff4f4f', roughness: 0.8 }));
  const tuftMat = trackMat(new THREE.MeshStandardMaterial({ color: '#4ea130', roughness: 0.9 }));
  const cloudMat = trackMat(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.96, metalness: 0 }));

  // Shared repeating ground tile geometries
  const laneBoxGeo = trackGeo(new THREE.BoxGeometry(9.6, 2.2, GROUND_TILE_LENGTH));
  const flankBoxGeo = trackGeo(new THREE.BoxGeometry(58, 2.2, GROUND_TILE_LENGTH));
  const laneEdgeGeo = trackGeo(new THREE.BoxGeometry(0.42, 0.42, 0.42));
  const fencePostGeo = trackGeo(new THREE.BoxGeometry(0.32, 1.15, 0.32));
  const fenceRailGeo = trackGeo(new THREE.BoxGeometry(0.18, 0.2, GROUND_TILE_LENGTH));
  const trunkGeo = trackGeo(new THREE.BoxGeometry(1.1, 3.6, 1.1));
  const leafBottomGeo = trackGeo(new THREE.BoxGeometry(3.8, 1.9, 3.8));
  const leafTopGeo = trackGeo(new THREE.BoxGeometry(2.4, 1.4, 2.4));
  const hillGeo = trackGeo(new THREE.BoxGeometry(10, 4.5, 11));
  const flowerGeo = trackGeo(new THREE.BoxGeometry(0.36, 0.44, 0.36));
  const tuftGeo = trackGeo(new THREE.BoxGeometry(0.48, 0.42, 0.48));

  // Multi-material arrays: [right, left, top, bottom, front, back]
  const laneMats = [grassSideMat, grassSideMat, laneTopMat, dirtMat, grassSideMat, grassSideMat];
  const flankMats = [grassSideMat, grassSideMat, grassTopMat, dirtMat, grassSideMat, grassSideMat];

  // Configure textures on wide flanks so pixels stay crisp blocky scale
  textures.grassTop.repeat.set(16, 4);
  textures.grassLane.repeat.set(3, 5);
  textures.grassSide.repeat.set(4, 1);

  const groundTiles: THREE.Group[] = [];

  const createVoxelTree = (scale: number): THREE.Group => {
    const tree = new THREE.Group();
    const trunk = new THREE.Mesh(trunkGeo, barkMat);
    trunk.position.y = 1.8;
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    tree.add(trunk);

    const leavesLower = new THREE.Mesh(leafBottomGeo, leavesMat);
    leavesLower.position.y = 4.2;
    leavesLower.castShadow = true;
    leavesLower.receiveShadow = true;
    tree.add(leavesLower);

    const leavesUpper = new THREE.Mesh(leafTopGeo, leavesMat);
    leavesUpper.position.y = 5.6;
    leavesUpper.castShadow = true;
    tree.add(leavesUpper);

    tree.scale.setScalar(scale);
    return tree;
  };

  for (let i = 0; i < GROUND_TILE_COUNT; i += 1) {
    const tile = new THREE.Group();
    const startZ = GROUND_RECYCLE_Z - i * GROUND_TILE_LENGTH;

    // Central flight lane (slightly raised visual contrast for clean depth read)
    const lane = new THREE.Mesh(laneBoxGeo, laneMats);
    lane.position.set(0, GAME_CONFIG.groundY - 1.1, 0);
    lane.receiveShadow = true;
    tile.add(lane);

    // Left and right meadows
    for (const side of [-1, 1]) {
      const flank = new THREE.Mesh(flankBoxGeo, flankMats);
      flank.position.set(side * (9.6 * 0.5 + 29), GAME_CONFIG.groundY - 1.16, 0);
      flank.receiveShadow = true;
      tile.add(flank);

      // Wooden Minecraft fence railing along both sides of the flight lane (super strong speed cue!)
      const rail = new THREE.Mesh(fenceRailGeo, barkMat);
      rail.position.set(side * 5.2, GAME_CONFIG.groundY + 0.72, 0);
      rail.receiveShadow = true;
      tile.add(rail);

      for (const pz of [-6, 0, 6]) {
        const post = new THREE.Mesh(fencePostGeo, barkMat);
        post.position.set(side * 5.2, GAME_CONFIG.groundY + 0.56, pz);
        post.castShadow = true;
        post.receiveShadow = true;
        tile.add(post);
      }

      // Alternating blocky lane edge stepping blocks
      for (let b = -6; b <= 6; b += 4) {
        const stone = new THREE.Mesh(laneEdgeGeo, (i + b) % 2 === 0 ? tuftMat : dirtMat);
        stone.position.set(side * 4.5, GAME_CONFIG.groundY + 0.08, b);
        tile.add(stone);
      }

      // Trees & grass tufts scattered cleanly outside the pipe lane
      const treeOffsetX = side * (9.5 + ((i * 5 + (side > 0 ? 3 : 1)) % 14));
      const treeOffsetZ = ((i * 7 + (side > 0 ? 4 : -2)) % 10) - 5;
      const treeScale = 0.85 + ((i * 3 + (side > 0 ? 1 : 2)) % 4) * 0.16;
      const tree = createVoxelTree(treeScale);
      tree.position.set(treeOffsetX, GAME_CONFIG.groundY, treeOffsetZ);
      tile.add(tree);

      // Stepped voxel hill further out on alternating tiles
      if ((i + (side > 0 ? 1 : 0)) % 2 === 0) {
        const hill = new THREE.Mesh(hillGeo, flankMats);
        const hScale = 1 + (i % 3) * 0.38;
        hill.scale.set(1.1 + (i % 2) * 0.4, hScale, 1.0 + (i % 2) * 0.3);
        hill.position.set(side * (28 + (i % 3) * 6), GAME_CONFIG.groundY + (4.5 * hScale) * 0.42, (i % 2 === 0 ? -2 : 3));
        hill.receiveShadow = true;
        tile.add(hill);
      }

      // Small pixel flowers & tufts
      for (let f = 0; f < 3; f += 1) {
        const fx = side * (6.2 + ((i * 11 + f * 5) % 10));
        const fz = ((i * 9 + f * 5) % 14) - 7;
        const isFlower = (i + f) % 2 === 0;
        const deco = new THREE.Mesh(
          isFlower ? flowerGeo : tuftGeo,
          isFlower ? (f === 0 ? flowerYellowMat : flowerRedMat) : tuftMat
        );
        deco.position.set(fx, GAME_CONFIG.groundY + 0.18, fz);
        tile.add(deco);
      }
    }

    tile.position.z = startZ;
    group.add(tile);
    groundTiles.push(tile);
  }

  // === Floating Blocky Voxel Clouds ===
  const cloudGeoMain = trackGeo(new THREE.BoxGeometry(8.5, 1.6, 5.2));
  const cloudGeoTop = trackGeo(new THREE.BoxGeometry(5.2, 1.3, 3.6));
  const cloudGeoSide = trackGeo(new THREE.BoxGeometry(3.8, 1.2, 3.2));

  interface CloudItem {
    mesh: THREE.Group;
    speedFactor: number;
  }
  const clouds: CloudItem[] = [];

  for (let i = 0; i < CLOUD_COUNT; i += 1) {
    const cloud = new THREE.Group();
    const main = new THREE.Mesh(cloudGeoMain, cloudMat);
    const top = new THREE.Mesh(cloudGeoTop, cloudMat);
    top.position.set((i % 2 === 0 ? -1 : 1) * 1.1, 1.2, 0.2);
    const side = new THREE.Mesh(cloudGeoSide, cloudMat);
    side.position.set((i % 2 === 0 ? 1 : -1) * 4.2, -0.1, -0.6);
    cloud.add(main, top, side);

    const sideX = i % 2 === 0 ? -1 : 1;
    const x = sideX * (10 + ((i * 13) % 34)) + (i % 3 === 0 ? -sideX * 11 : 0);
    const y = 17.5 + ((i * 7) % 13);
    const z = CLOUD_MIN_Z + ((i * 17) % (CLOUD_MAX_Z - CLOUD_MIN_Z));
    cloud.position.set(x, y, z);
    const s = 0.8 + (i % 4) * 0.26;
    cloud.scale.set(s, s * 0.85, s);

    group.add(cloud);
    clouds.push({ mesh: cloud, speedFactor: 0.22 + (i % 3) * 0.08 });
  }

  const totalGroundSpan = GROUND_TILE_COUNT * GROUND_TILE_LENGTH;

  const update = (dt: number, scrollSpeed: number): void => {
    const dz = scrollSpeed * dt;
    for (let i = 0; i < groundTiles.length; i += 1) {
      const tile = groundTiles[i];
      tile.position.z += dz;
      if (tile.position.z > GROUND_RECYCLE_Z + GROUND_TILE_LENGTH) {
        tile.position.z -= totalGroundSpan;
      }
    }

    for (let i = 0; i < clouds.length; i += 1) {
      const cloud = clouds[i];
      cloud.mesh.position.z += dz * cloud.speedFactor;
      if (cloud.mesh.position.z > CLOUD_MAX_Z) {
        cloud.mesh.position.z = CLOUD_MIN_Z;
      }
    }
  };

  const reset = (): void => {
    for (let i = 0; i < groundTiles.length; i += 1) {
      groundTiles[i].position.z = GROUND_RECYCLE_Z - i * GROUND_TILE_LENGTH;
    }
  };

  const dispose = (): void => {
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
  };

  return { group, update, reset, dispose };
}
