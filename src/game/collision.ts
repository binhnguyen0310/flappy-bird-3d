import { GAME_CONFIG } from './config';
import type { AABB, PipeBounds, Sphere } from './types';

/**
 * Computes the exact top and bottom AABB colliders for a pipe pair at a given z and gap center Y.
 * Slightly inset horizontally/depth-wise by default to feel fair on grazing corners.
 */
export function computePipeBounds(
  z: number,
  gapCenterY: number,
  pipeGap: number = GAME_CONFIG.pipeGap,
  pipeWidth: number = GAME_CONFIG.pipeWidth,
  pipeDepth: number = GAME_CONFIG.pipeDepth
): PipeBounds {
  const halfW = pipeWidth * 0.5;
  const halfD = pipeDepth * 0.5;
  const halfGap = pipeGap * 0.5;

  const bottomTopY = gapCenterY - halfGap;
  const topBottomY = gapCenterY + halfGap;

  return {
    bottom: {
      minX: -halfW,
      maxX: halfW,
      minY: GAME_CONFIG.groundY - 2,
      maxY: bottomTopY,
      minZ: z - halfD,
      maxZ: z + halfD,
    },
    top: {
      minX: -halfW,
      maxX: halfW,
      minY: topBottomY,
      maxY: GAME_CONFIG.ceilingY + 14,
      minZ: z - halfD,
      maxZ: z + halfD,
    },
  };
}

/**
 * Exact Sphere vs Axis-Aligned Bounding Box (AABB) intersection test.
 */
export function sphereIntersectsAABB(sphere: Sphere, box: AABB): boolean {
  const closestX = Math.max(box.minX, Math.min(sphere.x, box.maxX));
  const closestY = Math.max(box.minY, Math.min(sphere.y, box.maxY));
  const closestZ = Math.max(box.minZ, Math.min(sphere.z, box.maxZ));

  const dx = sphere.x - closestX;
  const dy = sphere.y - closestY;
  const dz = sphere.z - closestZ;

  return dx * dx + dy * dy + dz * dz <= sphere.radius * sphere.radius;
}

/**
 * Returns true if the bird sphere touches or sinks into the ground plane.
 */
export function isGroundCollision(birdY: number, birdRadius: number = GAME_CONFIG.birdRadius): boolean {
  return birdY - birdRadius <= GAME_CONFIG.groundY;
}

/**
 * Checks whether the bird is vertically aligned within the safe opening of a pipe gap.
 */
export function isAlignedWithGap(
  birdY: number,
  gapCenterY: number,
  pipeGap: number = GAME_CONFIG.pipeGap,
  birdRadius: number = GAME_CONFIG.birdRadius
): boolean {
  const safeHalf = Math.max(0.25, pipeGap * 0.5 - birdRadius * 0.95);
  return Math.abs(birdY - gapCenterY) <= safeHalf;
}

/**
 * Exact Sphere vs Sphere intersection test for projectile hitboxes.
 */
export function sphereIntersectsSphere(a: Sphere, b: Sphere): boolean {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const dz = a.z - b.z;
  const radiusSum = a.radius + b.radius;
  return dx * dx + dy * dy + dz * dz <= radiusSum * radiusSum;
}

