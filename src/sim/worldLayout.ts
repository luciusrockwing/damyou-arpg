export interface AabbObstacle {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface CircleObstacle {
  id: string;
  x: number;
  z: number;
  radius: number;
}

export const WORLD_CONSTANTS = {
  COURTYARD_HALF: 14,
  ARCH_CENTER_X: -4.0,
  ARCH_HALF_WIDTH: 2.2,
  SHRINE_X: -1.5,
  SHRINE_Z: 29.5,
  ALTAR_X: 7.5,
  ALTAR_Z: -7.5,
  COURTYARD_SPAWN_X: -3.8,
  COURTYARD_SPAWN_Z: 7.2,
  BOSS_SPAWN_X: 3.4,
  BOSS_SPAWN_Z: -1.6,
  INTERACT_RANGE: 3.1,
} as const;

// Solid rectangular bounds for courtyard walls (leaving a 4.4m doorway around x=-4, z=14)
export const WALL_AABBS: readonly AabbObstacle[] = [
  // North courtyard wall
  { id: 'wall-north', minX: -14.8, maxX: 14.8, minZ: -14.8, maxZ: -13.3 },
  // West courtyard wall
  { id: 'wall-west', minX: -14.8, maxX: -13.3, minZ: -14.8, maxZ: 14.8 },
  // East courtyard wall
  { id: 'wall-east', minX: 13.3, maxX: 14.8, minZ: -14.8, maxZ: 14.8 },
  // South-West wall segment (left of arch)
  { id: 'wall-south-west', minX: -14.8, maxX: -6.2, minZ: 13.3, maxZ: 14.8 },
  // South-East wall segment (right of arch)
  { id: 'wall-south-east', minX: -1.8, maxX: 14.8, minZ: 13.3, maxZ: 14.8 },
  // Courtyard Fallen Sun Altar / Sarcophagus plinth
  { id: 'altar-plinth', minX: 5.8, maxX: 9.2, minZ: -9.0, maxZ: -6.0 },
  // Forest perimeter barriers (natural cliffs/groves flanking the path)
  { id: 'forest-west-bound', minX: -14.0, maxX: -9.8, minZ: 14.5, maxZ: 38.0 },
  { id: 'forest-east-bound', minX: 5.5, maxX: 12.0, minZ: 14.5, maxZ: 38.0 },
  { id: 'forest-south-bound', minX: -14.0, maxX: 12.0, minZ: 34.8, maxZ: 38.0 },
];

export const CIRCLE_OBSTACLES: readonly CircleObstacle[] = [
  // Four cracked stone pillars inside courtyard (generous > 5m lanes around each)
  { id: 'pillar-nw', x: -7.5, z: -7.5, radius: 0.95 },
  { id: 'pillar-ne', x: 1.5, z: -8.0, radius: 0.95 },
  { id: 'pillar-sw', x: -8.5, z: 6.5, radius: 0.95 },
  { id: 'pillar-se', x: 7.8, z: 7.2, radius: 0.95 },
  // Archway stone piers
  { id: 'arch-pier-l', x: -6.2, z: 14.0, radius: 0.72 },
  { id: 'arch-pier-r', x: -1.8, z: 14.0, radius: 0.72 },
  // Pilgrim's Rest brazier pedestal in the forest clearing
  { id: 'shrine-brazier', x: WORLD_CONSTANTS.SHRINE_X, z: WORLD_CONSTANTS.SHRINE_Z, radius: 1.05 },
  // Natural mossy boulders flanking forest path
  { id: 'boulder-1', x: -8.2, z: 21.0, radius: 1.1 },
  { id: 'boulder-2', x: 3.4, z: 22.8, radius: 1.15 },
  { id: 'boulder-3', x: 4.0, z: 31.0, radius: 1.0 },
];

export function resolveWorldCollisions(
  x: number,
  z: number,
  radius: number,
  restrictToCourtyard = false,
): { x: number; z: number } {
  let rx = x;
  let rz = z;

  const minBoundX = -13.1 + radius;
  const maxBoundX = 13.1 - radius;
  const minBoundZ = -13.1 + radius;
  const maxBoundZ = restrictToCourtyard ? 12.9 - radius : 34.5 - radius;

  if (rx < minBoundX) rx = minBoundX;
  if (rx > maxBoundX) rx = maxBoundX;
  if (rz < minBoundZ) rz = minBoundZ;
  if (rz > maxBoundZ) rz = maxBoundZ;

  for (let pass = 0; pass < 2; pass++) {
    for (const box of WALL_AABBS) {
      const closestX = Math.max(box.minX, Math.min(rx, box.maxX));
      const closestZ = Math.max(box.minZ, Math.min(rz, box.maxZ));
      const dx = rx - closestX;
      const dz = rz - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < radius * radius) {
        if (distSq > 1e-6) {
          const dist = Math.sqrt(distSq);
          const push = radius - dist;
          rx += (dx / dist) * push;
          rz += (dz / dist) * push;
        } else {
          // Center inside AABB: push out along nearest edge
          const penLeft = Math.abs(rx - box.minX);
          const penRight = Math.abs(box.maxX - rx);
          const penTop = Math.abs(rz - box.minZ);
          const penBot = Math.abs(box.maxZ - rz);
          const minPen = Math.min(penLeft, penRight, penTop, penBot);
          if (minPen === penLeft) rx = box.minX - radius;
          else if (minPen === penRight) rx = box.maxX + radius;
          else if (minPen === penTop) rz = box.minZ - radius;
          else rz = box.maxZ + radius;
        }
      }
    }

    for (const circle of CIRCLE_OBSTACLES) {
      const dx = rx - circle.x;
      const dz = rz - circle.z;
      const minDist = radius + circle.radius;
      const distSq = dx * dx + dz * dz;
      if (distSq < minDist * minDist) {
        const dist = Math.sqrt(distSq) || 0.001;
        const push = minDist - dist;
        rx += (dx / dist) * push;
        rz += (dz / dist) * push;
      }
    }
  }

  return { x: rx, z: rz };
}

export function distance2D(ax: number, az: number, bx: number, bz: number): number {
  return Math.hypot(bx - ax, bz - az);
}

export function isNearShrine(x: number, z: number): boolean {
  return distance2D(x, z, WORLD_CONSTANTS.SHRINE_X, WORLD_CONSTANTS.SHRINE_Z) <= WORLD_CONSTANTS.INTERACT_RANGE;
}

export function isNearAltar(x: number, z: number): boolean {
  return distance2D(x, z, WORLD_CONSTANTS.ALTAR_X, WORLD_CONSTANTS.ALTAR_Z) <= WORLD_CONSTANTS.INTERACT_RANGE + 0.6;
}
