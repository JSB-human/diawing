import * as THREE from 'three';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

export function createWaveTexture(baseHex: string, rippleHex: string, repeat = 26): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  // Soft cartoon wave arcs
  ctx.strokeStyle = rippleHex;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.globalAlpha = 0.35;
  for (let y = 24; y < 256; y += 48) {
    for (let x = 0; x < 256; x += 64) {
      const ox = (y % 96 === 24 ? 0 : 32) + x;
      ctx.beginPath();
      ctx.arc(ox, y, 22, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    }
  }
  // Sparkling sun glints
  ctx.fillStyle = '#ffffff';
  ctx.globalAlpha = 0.25;
  for (let i = 0; i < 18; i++) {
    ctx.beginPath();
    ctx.ellipse((i * 47) % 250, (i * 83) % 250, 7, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  return tex;
}

export function createGrassTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#4ade80';
  ctx.fillRect(0, 0, 256, 256);

  // Soft painterly patches
  for (let i = 0; i < 65; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#22c55e' : '#86efac';
    ctx.globalAlpha = 0.28;
    ctx.beginPath();
    ctx.arc((i * 59) % 256, (i * 97) % 256, 10 + (i % 14), 0, Math.PI * 2);
    ctx.fill();
  }
  // Tiny cute meadow flowers
  const flowerCols = ['#fef08a', '#ffffff', '#fbcfe8'];
  ctx.globalAlpha = 0.85;
  for (let i = 0; i < 24; i++) {
    ctx.fillStyle = flowerCols[i % flowerCols.length];
    ctx.beginPath();
    ctx.arc((i * 73 + 11) % 256, (i * 41 + 19) % 256, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  return tex;
}

export function createWoodFloorTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#f3be83';
  ctx.fillRect(0, 0, 256, 256);

  const plankH = 32;
  for (let row = 0; row < 8; row++) {
    ctx.fillStyle = row % 2 === 0 ? '#f6c891' : '#eab274';
    ctx.fillRect(0, row * plankH, 256, plankH - 2);
    ctx.fillStyle = '#c28547';
    ctx.fillRect(0, (row + 1) * plankH - 2, 256, 2);
    const joint = ((row * 97) % 180) + 32;
    ctx.fillRect(joint, row * plankH, 2, plankH);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 14);
  return tex;
}

export function createNurseryWallpaperTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#c5eaff';
  ctx.fillRect(0, 0, 256, 256);

  // Vertical soft pastel stripes
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  for (let x = 0; x < 256; x += 32) {
    ctx.fillRect(x, 0, 14, 256);
  }

  // Cute golden stars & tiny clouds
  ctx.fillStyle = '#fde047';
  const starPts = [
    [48, 56], [176, 48], [112, 144], [220, 192], [44, 208],
  ];
  for (const [sx, sy] of starPts) {
    ctx.beginPath();
    ctx.arc(sx, sy, 7, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  for (const [cx, cy] of [[120, 72], [60, 150], [190, 130]]) {
    ctx.beginPath();
    ctx.arc(cx, cy, 14, 0, Math.PI * 2);
    ctx.arc(cx + 12, cy - 4, 12, 0, Math.PI * 2);
    ctx.arc(cx + 22, cy, 13, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 2);
  return tex;
}

export function createABCBlockTexture(letter: string, frameColor: string): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = frameColor;
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = '#fffbeb';
  ctx.fillRect(26, 26, 204, 204);

  ctx.strokeStyle = frameColor;
  ctx.lineWidth = 8;
  ctx.strokeRect(36, 36, 184, 184);

  ctx.fillStyle = frameColor;
  ctx.font = '900 140px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(letter, 128, 136);

  return new THREE.CanvasTexture(canvas);
}

export function createQuiltTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const cols = ['#93c5fd', '#bfdbfe', '#fbcfe8', '#fef08a'];
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      ctx.fillStyle = cols[(r + c) % cols.length];
      ctx.fillRect(c * 64, r * 64, 64, 64);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

export function createRunwayTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 512);
  ctx.fillStyle = '#475569';
  ctx.fillRect(0, 0, 128, 512);

  // Side borders
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(6, 0, 5, 512);
  ctx.fillRect(117, 0, 5, 512);

  // Center dashed line
  ctx.fillStyle = '#fde047';
  for (let y = 24; y < 490; y += 56) {
    ctx.fillRect(60, y, 8, 30);
  }
  return new THREE.CanvasTexture(canvas);
}

export function createConcreteTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#9ca3af';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 120; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#6b7280' : '#d1d5db';
    ctx.globalAlpha = 0.25;
    ctx.fillRect((i * 43) % 250, (i * 71) % 250, 16, 12);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}
