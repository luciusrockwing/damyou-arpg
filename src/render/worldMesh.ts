import * as THREE from 'three';
import { CIRCLE_OBSTACLES, WORLD_CONSTANTS } from '../sim/worldLayout';
import type { QualityPreset } from '../sim/types';
import type { ProceduralTextureSet } from './textures';

export interface WorldVisualHandles {
  root: THREE.Group;
  shrineFlameGroup: THREE.Group;
  shrineLight: THREE.PointLight;
  altarRelicGroup: THREE.Group;
  altarLight: THREE.PointLight;
  foliageMeshes: THREE.Object3D[];
  setWorldDetail: (detail: QualityPreset) => void;
  setShadowsEnabled: (enabled: boolean) => void;
  update: (elapsed: number, shrineLit: boolean, altarClaimed: boolean, nightFactor: number) => void;
  dispose: () => void;
}

function seeded(n: number): number {
  const s = Math.sin(n * 91.3458) * 47453.5453;
  return s - Math.floor(s);
}

export function buildProceduralWorld(textures: ProceduralTextureSet): WorldVisualHandles {
  const root = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const foliageMeshes: THREE.Object3D[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // ---- Shared Materials ----
  const tileMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe6dfd0,
      map: textures.stoneTileMap,
      bumpMap: textures.stoneTileBump,
      bumpScale: 0.055,
      roughness: 0.88,
      metalness: 0.04,
    }),
  );

  const wallMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe3dccb,
      map: textures.wallStoneMap,
      bumpMap: textures.wallStoneBump,
      bumpScale: 0.065,
      roughness: 0.89,
      metalness: 0.04,
    }),
  );

  const boulderMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x767468,
      bumpMap: textures.forestGroundBump,
      bumpScale: 0.09,
      roughness: 0.94,
      metalness: 0.02,
    }),
  );

  const forestGroundMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdad4c2,
      map: textures.forestGroundMap,
      bumpMap: textures.forestGroundBump,
      bumpScale: 0.075,
      roughness: 0.95,
      metalness: 0.0,
    }),
  );

  const dirtTrailMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x7e6847,
      bumpMap: textures.forestGroundBump,
      bumpScale: 0.05,
      roughness: 0.95,
      metalness: 0.0,
    }),
  );

  const barkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x6f5946,
      map: textures.barkMap,
      roughness: 0.93,
      metalness: 0.02,
    }),
  );

  const foliageMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b4d27,
      roughness: 0.88,
      metalness: 0.0,
    }),
  );

  const mossMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x374723,
      roughness: 0.93,
      metalness: 0.0,
    }),
  );

  const darkIronMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2c2b29,
      roughness: 0.42,
      metalness: 0.85,
    }),
  );

  const relicGoldMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd9b35b,
      emissive: 0x704910,
      emissiveIntensity: 0.55,
      roughness: 0.25,
      metalness: 0.9,
    }),
  );

  // ---- 1. Extended Forest Terrain Base (never a floating courtyard in void!) ----
  const terrainGeo = trackGeo(new THREE.PlaneGeometry(130, 130, 1, 1));
  terrainGeo.rotateX(-Math.PI / 2);
  const terrainMesh = new THREE.Mesh(terrainGeo, forestGroundMat);
  terrainMesh.position.set(0, -0.04, 10);
  terrainMesh.receiveShadow = true;
  root.add(terrainMesh);

  // Winding dirt trail leading from the courtyard stone arch (-4, 14) to Pilgrim's Rest (-1.5, 29.5)
  const trailGeo = trackGeo(new THREE.PlaneGeometry(6.2, 24, 8, 16));
  trailGeo.rotateX(-Math.PI / 2);
  const trailPos = trailGeo.attributes.position;
  for (let i = 0; i < trailPos.count; i++) {
    const z = trailPos.getZ(i);
    const t = (z + 12) / 24; // 0 at arch, 1 near shrine
    const curveOffset = Math.sin(t * Math.PI * 0.85) * 1.4;
    trailPos.setX(i, trailPos.getX(i) + curveOffset);
  }
  trailGeo.computeVertexNormals();
  const trailMesh = new THREE.Mesh(trailGeo, dirtTrailMat);
  trailMesh.position.set(-3.2, -0.015, 25.0);
  trailMesh.receiveShadow = true;
  root.add(trailMesh);

  // ---- 2. Courtyard Flagstone Tiles (InstancedMesh: 14x14 = 196 tiles) ----
  const tileSize = 2.0;
  const gridN = 14;
  const tileGeo = trackGeo(new THREE.BoxGeometry(tileSize - 0.04, 0.14, tileSize - 0.04));
  const tileInst = new THREE.InstancedMesh(tileGeo, tileMat, gridN * gridN);
  tileInst.receiveShadow = true;
  tileInst.castShadow = false;

  const dummy = new THREE.Object3D();
  const tmpColor = new THREE.Color();
  let tIdx = 0;
  for (let gx = 0; gx < gridN; gx++) {
    for (let gz = 0; gz < gridN; gz++) {
      const wx = -13 + gx * tileSize;
      const wz = -13 + gz * tileSize;
      const jitterY = (seeded(tIdx * 3 + 1) - 0.5) * 0.025;
      dummy.position.set(wx, -0.04 + jitterY, wz);
      dummy.rotation.set(
        (seeded(tIdx * 7 + 2) - 0.5) * 0.014,
        Math.floor(seeded(tIdx * 5) * 4) * (Math.PI / 2),
        (seeded(tIdx * 11 + 3) - 0.5) * 0.014,
      );
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      tileInst.setMatrixAt(tIdx, dummy.matrix);

      const tint = 0.9 + seeded(tIdx * 13 + 7) * 0.16;
      tmpColor.setRGB(tint, tint * 0.99, tint * 0.95);
      tileInst.setColorAt(tIdx, tmpColor);
      tIdx++;
    }
  }
  tileInst.instanceMatrix.needsUpdate = true;
  if (tileInst.instanceColor) tileInst.instanceColor.needsUpdate = true;
  tileInst.computeBoundingSphere();
  root.add(tileInst);

  // ---- 3. Forest Stepping-Stone Slabs (InstancedMesh) ----
  const slabGeo = trackGeo(new THREE.BoxGeometry(1.55, 0.12, 1.05));
  const slabCount = 16;
  const slabInst = new THREE.InstancedMesh(slabGeo, tileMat, slabCount);
  slabInst.receiveShadow = true;
  for (let i = 0; i < slabCount; i++) {
    const t = i / (slabCount - 1);
    const sz = 14.5 + t * 14.0;
    const sx = -4.0 + Math.sin(t * Math.PI * 0.85) * 1.65 + (seeded(i * 19) - 0.5) * 0.8;
    dummy.position.set(sx, 0.02, sz);
    dummy.rotation.set(0, (seeded(i * 23) - 0.5) * 0.35, 0);
    dummy.scale.set(0.88 + seeded(i * 29) * 0.25, 1, 0.88 + seeded(i * 31) * 0.25);
    dummy.updateMatrix();
    slabInst.setMatrixAt(i, dummy.matrix);
    const tint = 0.82 + seeded(i * 37) * 0.16;
    tmpColor.setRGB(tint, tint * 0.98, tint * 0.92);
    slabInst.setColorAt(i, tmpColor);
  }
  slabInst.instanceMatrix.needsUpdate = true;
  if (slabInst.instanceColor) slabInst.instanceColor.needsUpdate = true;
  slabInst.computeBoundingSphere();
  root.add(slabInst);

  // ---- 4. Perimeter Ashlar Courtyard Walls (InstancedMesh) ----
  const blockPositions: Array<{ x: number; y: number; z: number; ry: number; sx: number; sy: number; sz: number }> = [];

  const pushWallLine = (
    x0: number,
    z0: number,
    x1: number,
    z1: number,
    horizontal: boolean,
  ) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const segs = Math.max(1, Math.round(len / 1.8));
    for (let i = 0; i < segs; i++) {
      const t = (i + 0.5) / segs;
      const wx = x0 + (x1 - x0) * t;
      const wz = z0 + (z1 - z0) * t;
      const layers = 2 + (seeded(wx * 13 + wz * 7) > 0.38 ? 1 : 0);
      for (let l = 0; l < layers; l++) {
        blockPositions.push({
          x: wx,
          y: 0.72 + l * 1.38,
          z: wz,
          ry: horizontal ? 0 : Math.PI / 2,
          sx: 1.76,
          sy: 1.36,
          sz: 1.25,
        });
      }
    }
  };

  pushWallLine(-14.0, -14.0, 14.0, -14.0, true); // North wall
  pushWallLine(-14.0, -14.0, -14.0, 14.0, false); // West wall
  pushWallLine(14.0, -14.0, 14.0, 14.0, false); // East wall
  pushWallLine(-14.0, 14.0, -6.5, 14.0, true); // South-West segment
  pushWallLine(-1.5, 14.0, 14.0, 14.0, true); // South-East segment

  const wallBlockGeo = trackGeo(new THREE.BoxGeometry(1, 1, 1));
  const wallInst = new THREE.InstancedMesh(wallBlockGeo, wallMat, blockPositions.length);
  wallInst.castShadow = true;
  wallInst.receiveShadow = true;

  blockPositions.forEach((b, idx) => {
    dummy.position.set(b.x, b.y, b.z);
    dummy.rotation.set(0, b.ry, 0);
    dummy.scale.set(b.sx, b.sy, b.sz);
    dummy.updateMatrix();
    wallInst.setMatrixAt(idx, dummy.matrix);
    const v = 0.88 + seeded(idx * 17) * 0.16;
    tmpColor.setRGB(v, v * 0.99, v * 0.95);
    wallInst.setColorAt(idx, tmpColor);
  });
  wallInst.instanceMatrix.needsUpdate = true;
  if (wallInst.instanceColor) wallInst.instanceColor.needsUpdate = true;
  wallInst.computeBoundingSphere();
  root.add(wallInst);

  // ---- 5. Composite Stone Archway at (-4.0, 14.0) ----
  const archGroup = new THREE.Group();
  archGroup.position.set(WORLD_CONSTANTS.ARCH_CENTER_X, 0, 14.0);
  const pierGeo = trackGeo(new THREE.BoxGeometry(1.35, 3.6, 1.5));
  const capGeo = trackGeo(new THREE.BoxGeometry(1.65, 0.35, 1.75));
  for (const side of [-1, 1]) {
    const pier = new THREE.Mesh(pierGeo, wallMat);
    pier.position.set(side * 2.2, 1.8, 0);
    pier.castShadow = true;
    pier.receiveShadow = true;
    archGroup.add(pier);

    const cap = new THREE.Mesh(capGeo, tileMat);
    cap.position.set(side * 2.2, 3.65, 0);
    cap.castShadow = true;
    archGroup.add(cap);
  }
  const voussoirGeo = trackGeo(new THREE.BoxGeometry(0.72, 0.92, 1.45));
  const archCount = 9;
  for (let i = 0; i < archCount; i++) {
    const t = i / (archCount - 1);
    const angle = Math.PI * (1 - t);
    const vx = Math.cos(angle) * 2.2;
    const vy = 3.7 + Math.sin(angle) * 2.1;
    const vMesh = new THREE.Mesh(voussoirGeo, wallMat);
    vMesh.position.set(vx, vy, 0);
    vMesh.rotation.z = angle - Math.PI / 2;
    vMesh.castShadow = true;
    vMesh.receiveShadow = true;
    archGroup.add(vMesh);
  }
  root.add(archGroup);

  // ---- 6. Four Composite Cracked Stone Pillars ----
  const pillarBaseGeo = trackGeo(new THREE.BoxGeometry(1.65, 0.42, 1.65));
  const pillarShaftGeo = trackGeo(new THREE.CylinderGeometry(0.62, 0.68, 3.4, 10));
  const pillarCapGeo = trackGeo(new THREE.CylinderGeometry(0.74, 0.62, 0.5, 10));
  const pillarMossGeo = trackGeo(new THREE.DodecahedronGeometry(0.45, 0));

  for (const obs of CIRCLE_OBSTACLES) {
    if (!obs.id.startsWith('pillar-')) continue;
    const g = new THREE.Group();
    g.position.set(obs.x, 0, obs.z);

    const base = new THREE.Mesh(pillarBaseGeo, tileMat);
    base.position.y = 0.21;
    base.castShadow = true;
    base.receiveShadow = true;
    g.add(base);

    const heightScale = obs.id === 'pillar-ne' ? 0.72 : 1.0;
    const shaft = new THREE.Mesh(pillarShaftGeo, wallMat);
    shaft.scale.y = heightScale;
    shaft.position.y = 0.42 + (3.4 * heightScale) / 2;
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    g.add(shaft);

    const cap = new THREE.Mesh(pillarCapGeo, tileMat);
    cap.position.y = 0.42 + 3.4 * heightScale + 0.15;
    cap.rotation.z = obs.id === 'pillar-ne' ? 0.18 : 0.04;
    cap.castShadow = true;
    g.add(cap);

    const moss = new THREE.Mesh(pillarMossGeo, mossMat);
    moss.position.set(0.55, 0.45, 0.45);
    moss.scale.set(1.1, 0.45, 0.9);
    g.add(moss);

    root.add(g);
  }

  // ---- 7. Fallen Sun Sarcophagus / Altar at (7.5, -7.5) ----
  const altarGroup = new THREE.Group();
  altarGroup.position.set(WORLD_CONSTANTS.ALTAR_X, 0, WORLD_CONSTANTS.ALTAR_Z);
  const altarStep = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.4, 0.28, 3.0)), tileMat);
  altarStep.position.y = 0.14;
  altarStep.receiveShadow = true;
  altarStep.castShadow = true;
  altarGroup.add(altarStep);

  const altarBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.5, 0.85, 1.55)), wallMat);
  altarBase.position.y = 0.7;
  altarBase.castShadow = true;
  altarBase.receiveShadow = true;
  altarGroup.add(altarBase);

  const altarLid = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.7, 0.28, 1.72)), tileMat);
  altarLid.position.y = 1.24;
  altarLid.castShadow = true;
  altarGroup.add(altarLid);

  const altarRelicGroup = new THREE.Group();
  altarRelicGroup.position.set(0, 1.78, 0);
  const relicRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.32, 0.07, 10, 20)), relicGoldMat);
  const relicCore = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.18, 0)), relicGoldMat);
  altarRelicGroup.add(relicRing, relicCore);
  altarGroup.add(altarRelicGroup);

  const altarLight = new THREE.PointLight(0xffbe55, 1.4, 8, 1.8);
  altarLight.position.set(0, 2.0, 0);
  altarGroup.add(altarLight);
  root.add(altarGroup);

  // ---- 8. Pilgrim's Rest Brazier Shrine at (-1.5, 29.5) ----
  const shrineGroup = new THREE.Group();
  shrineGroup.position.set(WORLD_CONSTANTS.SHRINE_X, 0, WORLD_CONSTANTS.SHRINE_Z);
  const shrineStep = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.75, 1.95, 0.24, 8)), tileMat);
  shrineStep.position.y = 0.12;
  shrineStep.receiveShadow = true;
  shrineGroup.add(shrineStep);

  const shrinePedestal = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.75, 0.92, 0.65, 8)), wallMat);
  shrinePedestal.position.y = 0.55;
  shrinePedestal.castShadow = true;
  shrineGroup.add(shrinePedestal);

  const shrineBowl = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.85, 0.42, 0.38, 8)), darkIronMat);
  shrineBowl.position.y = 1.04;
  shrineBowl.castShadow = true;
  shrineGroup.add(shrineBowl);

  const shrineFlameGroup = new THREE.Group();
  shrineFlameGroup.position.set(0, 1.32, 0);
  const flameMatOuter = trackMat(
    new THREE.MeshBasicMaterial({ color: 0xff8a24, transparent: true, opacity: 0.88 }),
  );
  const flameMatInner = trackMat(
    new THREE.MeshBasicMaterial({ color: 0xffe48a, transparent: true, opacity: 0.95 }),
  );
  const f1 = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.32, 0.9, 6)), flameMatOuter);
  const f2 = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.18, 0.6, 6)), flameMatInner);
  f2.position.y = -0.1;
  shrineFlameGroup.add(f1, f2);
  shrineGroup.add(shrineFlameGroup);

  const shrineLight = new THREE.PointLight(0xff9b3a, 3.2, 16, 1.5);
  shrineLight.position.set(0, 2.0, 0);
  shrineGroup.add(shrineLight);
  root.add(shrineGroup);

  // ---- 9. Boulders & Composite Forest Trees (InstancedMesh) ----
  const boulderGeo = trackGeo(new THREE.DodecahedronGeometry(1.0, 0));
  const boulderCoords: Array<[number, number, number]> = [
    [-8.2, 21.0, 1.1],
    [3.4, 22.8, 1.15],
    [4.0, 31.0, 1.0],
    [-11.2, 17.5, 1.6],
    [7.2, 18.0, 1.7],
    [-9.5, 29.5, 1.5],
    [6.5, 27.5, 1.55],
    [-4.5, 36.2, 1.8],
    [2.5, 36.0, 1.6],
  ];
  const boulderInst = new THREE.InstancedMesh(boulderGeo, boulderMat, boulderCoords.length);
  boulderInst.castShadow = true;
  boulderInst.receiveShadow = true;
  boulderCoords.forEach(([bx, bz, r], i) => {
    dummy.position.set(bx, r * 0.42, bz);
    dummy.rotation.set(seeded(i * 11), seeded(i * 17), seeded(i * 23));
    dummy.scale.set(r, r * 0.72, r * 0.92);
    dummy.updateMatrix();
    boulderInst.setMatrixAt(i, dummy.matrix);
    const v = 0.65 + seeded(i * 29) * 0.22;
    tmpColor.setRGB(v * 0.95, v, v * 0.88);
    boulderInst.setColorAt(i, tmpColor);
  });
  boulderInst.instanceMatrix.needsUpdate = true;
  if (boulderInst.instanceColor) boulderInst.instanceColor.needsUpdate = true;
  boulderInst.computeBoundingSphere();
  root.add(boulderInst);

  // Composite Instanced Trees around the forest shrine path & outer perimeter
  const treeSpecs: Array<[number, number, number]> = [
    [-10.8, 16.5, 1.1],
    [-11.5, 23.0, 1.25],
    [-10.2, 27.5, 1.0],
    [-8.8, 33.8, 1.3],
    [-3.5, 37.5, 1.2],
    [3.2, 37.0, 1.15],
    [7.5, 32.5, 1.35],
    [6.8, 25.0, 1.1],
    [8.2, 19.5, 1.25],
    [11.2, 16.0, 1.2],
    [-17.5, 4.0, 1.3],
    [-18.0, -7.5, 1.25],
    [17.5, -5.0, 1.35],
    [18.0, 7.0, 1.2],
    [-6.0, -18.5, 1.3],
    [8.5, -18.0, 1.25],
    // Secondary outer ring
    [-15.5, 29.0, 1.4],
    [12.5, 29.0, 1.4],
    [-15.0, 20.0, 1.3],
    [13.5, 21.0, 1.3],
    [0.0, 41.0, 1.45],
    [-11.0, 40.5, 1.35],
    [11.0, 40.5, 1.35],
  ];

  const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.22, 0.44, 4.6, 7));
  const crownGeo = trackGeo(new THREE.DodecahedronGeometry(1.42, 0));
  const trunkInst = new THREE.InstancedMesh(trunkGeo, barkMat, treeSpecs.length);
  const crownInst = new THREE.InstancedMesh(crownGeo, foliageMat, treeSpecs.length * 5);
  trunkInst.castShadow = true;
  trunkInst.receiveShadow = true;
  crownInst.castShadow = true;
  crownInst.receiveShadow = true;

  let cIdx = 0;
  treeSpecs.forEach(([tx, tz, sc], i) => {
    dummy.position.set(tx, 2.2 * sc, tz);
    dummy.rotation.set((seeded(i * 7) - 0.5) * 0.08, seeded(i * 13) * Math.PI * 2, (seeded(i * 19) - 0.5) * 0.08);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(i, dummy.matrix);

    // 5 irregular faceted foliage clusters per tree for natural dark-fantasy oak/bough silhouette
    const offsets: Array<[number, number, number, number, number]> = [
      [0, 5.1, 0, 0.92, 0.72],
      [1.05, 4.25, 0.55, 0.76, 0.62],
      [-0.95, 4.35, -0.58, 0.80, 0.64],
      [0.45, 4.05, -0.95, 0.72, 0.58],
      [-0.55, 3.85, 0.85, 0.70, 0.56],
    ];
    for (const [ox, oy, oz, cs, sy] of offsets) {
      dummy.position.set(tx + ox * sc, oy * sc, tz + oz * sc);
      dummy.rotation.set(seeded(cIdx * 5) * 2.2, seeded(cIdx * 11) * 3.1, seeded(cIdx * 17) * 2.2);
      dummy.scale.set(sc * cs * 1.18, sc * sy, sc * cs * 1.12);
      dummy.updateMatrix();
      crownInst.setMatrixAt(cIdx, dummy.matrix);
      const shade = 0.78 + seeded(cIdx * 23) * 0.36;
      tmpColor.setRGB(shade * 0.88, shade * 1.04, shade * 0.72);
      crownInst.setColorAt(cIdx, tmpColor);
      cIdx++;
    }
  });
  trunkInst.instanceMatrix.needsUpdate = true;
  crownInst.instanceMatrix.needsUpdate = true;
  if (crownInst.instanceColor) crownInst.instanceColor.needsUpdate = true;
  trunkInst.computeBoundingSphere();
  crownInst.computeBoundingSphere();
  root.add(trunkInst, crownInst);
  foliageMeshes.push(crownInst);

  // Subtle low forest fern/shrub clusters (InstancedMesh)
  const tuftGeo = trackGeo(new THREE.DodecahedronGeometry(0.42, 0));
  const tuftCount = 64;
  const tuftInst = new THREE.InstancedMesh(tuftGeo, mossMat, tuftCount);
  for (let i = 0; i < tuftCount; i++) {
    const angle = seeded(i * 41) * Math.PI * 2;
    const tx = -4 + Math.cos(angle) * (4.2 + seeded(i * 43) * 9.5);
    const tz = 15 + seeded(i * 47) * 21;
    dummy.position.set(tx, 0.14, tz);
    dummy.rotation.set(seeded(i * 19) * 0.4, seeded(i * 53) * Math.PI, seeded(i * 29) * 0.4);
    const s = 0.7 + seeded(i * 59) * 0.7;
    dummy.scale.set(s * 1.2, s * 0.42, s * 1.05);
    dummy.updateMatrix();
    tuftInst.setMatrixAt(i, dummy.matrix);
    const g = 0.72 + seeded(i * 61) * 0.38;
    tmpColor.setRGB(g * 0.82, g, g * 0.65);
    tuftInst.setColorAt(i, tmpColor);
  }
  tuftInst.instanceMatrix.needsUpdate = true;
  if (tuftInst.instanceColor) tuftInst.instanceColor.needsUpdate = true;
  tuftInst.computeBoundingSphere();
  root.add(tuftInst);
  foliageMeshes.push(tuftInst);

  return {
    root,
    shrineFlameGroup,
    shrineLight,
    altarRelicGroup,
    altarLight,
    foliageMeshes,
    setWorldDetail(detail: QualityPreset) {
      tuftInst.visible = detail !== 'low';
      crownInst.visible = true;
      boulderInst.visible = detail !== 'low';
    },
    setShadowsEnabled(enabled: boolean) {
      wallInst.castShadow = enabled;
      trunkInst.castShadow = enabled;
      crownInst.castShadow = enabled;
      boulderInst.castShadow = enabled;
      tileInst.receiveShadow = enabled;
      terrainMesh.receiveShadow = enabled;
      trailMesh.receiveShadow = enabled;
    },
    update(elapsed: number, shrineLit: boolean, altarClaimed: boolean, nightFactor: number) {
      const flicker = 1 + Math.sin(elapsed * 9.5) * 0.08 + Math.sin(elapsed * 16.2) * 0.05;
      shrineFlameGroup.scale.set(1, flicker * (shrineLit ? 1.25 : 0.9), 1);
      shrineFlameGroup.rotation.y = elapsed * 1.4;
      shrineLight.intensity = (shrineLit ? 4.2 : 2.6) * flicker * (1 + nightFactor * 1.1);

      altarRelicGroup.visible = !altarClaimed;
      altarLight.visible = !altarClaimed;
      if (!altarClaimed) {
        altarRelicGroup.rotation.y = elapsed * 1.1;
        altarRelicGroup.position.y = 1.78 + Math.sin(elapsed * 2.2) * 0.08;
        altarLight.intensity = (1.3 + Math.sin(elapsed * 3.0) * 0.25) * (1 + nightFactor * 0.8);
      }
    },
    dispose() {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
