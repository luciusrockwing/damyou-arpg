import * as THREE from 'three';

export interface ProceduralTextureSet {
  stoneTileMap: THREE.CanvasTexture;
  stoneTileBump: THREE.CanvasTexture;
  wallStoneMap: THREE.CanvasTexture;
  wallStoneBump: THREE.CanvasTexture;
  forestGroundMap: THREE.CanvasTexture;
  forestGroundBump: THREE.CanvasTexture;
  barkMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  resolution: 256 | 512;
  generationMs: number;
  dispose: () => void;
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextureSet(
  resolution: 256 | 512,
  maxAnisotropy: number,
): ProceduralTextureSet {
  const t0 = performance.now();
  const S = resolution;
  const rand = seededRand(40291);

  // 1. Courtyard Flagstone Tile Albedo + Bump
  const [tileC, tileCtx] = makeCanvas(S);
  const [tileBC, tileBCtx] = makeCanvas(S);

  tileCtx.fillStyle = '#a7a08d';
  tileCtx.fillRect(0, 0, S, S);
  tileBCtx.fillStyle = '#9a9a9a';
  tileBCtx.fillRect(0, 0, S, S);

  // Mottled limestone grain
  for (let i = 0; i < S * 4; i++) {
    const x = rand() * S;
    const y = rand() * S;
    const r = (2 + rand() * 8) * (S / 256);
    const v = 135 + Math.floor(rand() * 44);
    tileCtx.fillStyle = `rgba(${v}, ${v - 5}, ${v - 16}, 0.16)`;
    tileCtx.beginPath();
    tileCtx.arc(x, y, r, 0, Math.PI * 2);
    tileCtx.fill();

    const bv = 115 + Math.floor(rand() * 65);
    tileBCtx.fillStyle = `rgba(${bv}, ${bv}, ${bv}, 0.2)`;
    tileBCtx.beginPath();
    tileBCtx.arc(x, y, r, 0, Math.PI * 2);
    tileBCtx.fill();
  }

  // Subtle weathered stone cracks & beveled tile margin
  const pad = Math.round(S * 0.045);
  tileCtx.strokeStyle = 'rgba(54, 50, 40, 0.55)';
  tileCtx.lineWidth = Math.max(2, Math.round(S * 0.024));
  tileCtx.strokeRect(pad * 0.5, pad * 0.5, S - pad, S - pad);

  tileBCtx.strokeStyle = 'rgba(35, 35, 35, 0.85)';
  tileBCtx.lineWidth = Math.max(2, Math.round(S * 0.03));
  tileBCtx.strokeRect(pad * 0.5, pad * 0.5, S - pad, S - pad);

  // Faint moss speckles along joints
  for (let i = 0; i < 45; i++) {
    const alongEdge = rand() > 0.3;
    const x = alongEdge ? (rand() > 0.5 ? rand() * pad * 2 : S - rand() * pad * 2) : rand() * S;
    const y = rand() * S;
    const r = (1.5 + rand() * 4) * (S / 256);
    tileCtx.fillStyle = `rgba(82, 96, 62, ${0.18 + rand() * 0.22})`;
    tileCtx.beginPath();
    tileCtx.arc(x, y, r, 0, Math.PI * 2);
    tileCtx.fill();
  }

  // Diagonal hairline fracture on tile
  tileCtx.strokeStyle = 'rgba(62, 58, 48, 0.36)';
  tileCtx.lineWidth = Math.max(1, S / 256);
  tileCtx.beginPath();
  tileCtx.moveTo(S * 0.2, S * 0.14);
  tileCtx.lineTo(S * 0.44, S * 0.38);
  tileCtx.lineTo(S * 0.56, S * 0.62);
  tileCtx.stroke();

  // 2. Ashlar Wall Stone Albedo + Bump
  const [wallC, wallCtx] = makeCanvas(S);
  const [wallBC, wallBCtx] = makeCanvas(S);
  wallCtx.fillStyle = '#8b8575';
  wallCtx.fillRect(0, 0, S, S);
  wallBCtx.fillStyle = '#808080';
  wallBCtx.fillRect(0, 0, S, S);

  const rows = 4;
  const rowH = S / rows;
  for (let r = 0; r < rows; r++) {
    const cols = 3;
    const offset = (r % 2) * (S / (cols * 2));
    for (let c = -1; c <= cols; c++) {
      const bx = c * (S / cols) + offset;
      const by = r * rowH;
      const bw = S / cols;
      const shade = 122 + Math.floor(rand() * 34);
      wallCtx.fillStyle = `rgb(${shade}, ${shade - 5}, ${shade - 15})`;
      wallCtx.fillRect(bx + 2, by + 2, bw - 4, rowH - 4);
      wallCtx.strokeStyle = 'rgba(42, 39, 32, 0.65)';
      wallCtx.lineWidth = Math.max(2, S / 128);
      wallCtx.strokeRect(bx + 1, by + 1, bw - 2, rowH - 2);

      const bShade = 140 + Math.floor(rand() * 50);
      wallBCtx.fillStyle = `rgb(${bShade}, ${bShade}, ${bShade})`;
      wallBCtx.fillRect(bx + 3, by + 3, bw - 6, rowH - 6);
      wallBCtx.strokeStyle = 'rgb(30, 30, 30)';
      wallBCtx.lineWidth = Math.max(2, S / 96);
      wallBCtx.strokeRect(bx + 1, by + 1, bw - 2, rowH - 2);
    }
  }

  // 3. Forest Moss & Dirt Trail Albedo + Bump
  const [forestC, forestCtx] = makeCanvas(S);
  const [forestBC, forestBCtx] = makeCanvas(S);
  forestCtx.fillStyle = '#4e5538';
  forestCtx.fillRect(0, 0, S, S);
  forestBCtx.fillStyle = '#757575';
  forestBCtx.fillRect(0, 0, S, S);

  for (let i = 0; i < S * 6; i++) {
    const x = rand() * S;
    const y = rand() * S;
    const rad = (2 + rand() * 11) * (S / 256);
    const isDirt = rand() > 0.55;
    if (isDirt) {
      const v = 90 + Math.floor(rand() * 38);
      forestCtx.fillStyle = `rgba(${v + 18}, ${v + 4}, ${v - 20}, 0.24)`;
    } else {
      const g = 75 + Math.floor(rand() * 35);
      forestCtx.fillStyle = `rgba(${g - 14}, ${g + 8}, ${g - 28}, 0.22)`;
    }
    forestCtx.beginPath();
    forestCtx.arc(x, y, rad, 0, Math.PI * 2);
    forestCtx.fill();

    const bv = 80 + Math.floor(rand() * 90);
    forestBCtx.fillStyle = `rgba(${bv}, ${bv}, ${bv}, 0.22)`;
    forestBCtx.beginPath();
    forestBCtx.arc(x, y, rad * 0.7, 0, Math.PI * 2);
    forestBCtx.fill();
  }

  // 4. Bark Texture
  const [barkC, barkCtx] = makeCanvas(S);
  barkCtx.fillStyle = '#3b2e23';
  barkCtx.fillRect(0, 0, S, S);
  for (let i = 0; i < S; i++) {
    const x = rand() * S;
    const w = (1.5 + rand() * 3.5) * (S / 256);
    const v = 35 + Math.floor(rand() * 45);
    barkCtx.fillStyle = `rgba(${v + 12}, ${v}, ${v - 8}, 0.45)`;
    barkCtx.fillRect(x, 0, w, S);
  }

  // 5. Soft Radial Contact Shadow Disc (128x128)
  const [shadC, shadCtx] = makeCanvas(128);
  const grad = shadCtx.createRadialGradient(64, 64, 6, 64, 64, 62);
  grad.addColorStop(0, 'rgba(8, 10, 8, 0.85)');
  grad.addColorStop(0.55, 'rgba(8, 10, 8, 0.42)');
  grad.addColorStop(1, 'rgba(8, 10, 8, 0.0)');
  shadCtx.fillStyle = grad;
  shadCtx.fillRect(0, 0, 128, 128);

  const stoneTileMap = finalizeTexture(tileC, true, maxAnisotropy, 1, 1);
  const stoneTileBump = finalizeTexture(tileBC, false, maxAnisotropy, 1, 1);
  const wallStoneMap = finalizeTexture(wallC, true, maxAnisotropy, 1, 1);
  const wallStoneBump = finalizeTexture(wallBC, false, maxAnisotropy, 1, 1);
  const forestGroundMap = finalizeTexture(forestC, true, maxAnisotropy, 14, 14);
  const forestGroundBump = finalizeTexture(forestBC, false, maxAnisotropy, 14, 14);
  const barkMap = finalizeTexture(barkC, true, maxAnisotropy, 2, 3);
  const contactShadowMap = finalizeTexture(shadC, true, 1, 1, 1);
  contactShadowMap.wrapS = THREE.ClampToEdgeWrapping;
  contactShadowMap.wrapT = THREE.ClampToEdgeWrapping;

  const generationMs = performance.now() - t0;

  return {
    stoneTileMap,
    stoneTileBump,
    wallStoneMap,
    wallStoneBump,
    forestGroundMap,
    forestGroundBump,
    barkMap,
    contactShadowMap,
    resolution,
    generationMs,
    dispose() {
      stoneTileMap.dispose();
      stoneTileBump.dispose();
      wallStoneMap.dispose();
      wallStoneBump.dispose();
      forestGroundMap.dispose();
      forestGroundBump.dispose();
      barkMap.dispose();
      contactShadowMap.dispose();
    },
  };
}
