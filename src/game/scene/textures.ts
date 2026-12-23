import * as THREE from 'three';

export interface VoxelTextureSet {
  grassTop: THREE.CanvasTexture;
  grassLane: THREE.CanvasTexture;
  grassSide: THREE.CanvasTexture;
  dirt: THREE.CanvasTexture;
  pipeBody: THREE.CanvasTexture;
  pipeCap: THREE.CanvasTexture;
  leaves: THREE.CanvasTexture;
  bark: THREE.CanvasTexture;
  skyDome: THREE.CanvasTexture;
  dispose: () => void;
}

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function makePixelCanvas(
  size: number,
  draw: (ctx: CanvasRenderingContext2D, size: number) => void,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;

  if (repeatX !== 1 || repeatY !== 1) {
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(repeatX, repeatY);
  } else {
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
  }

  texture.needsUpdate = true;
  return texture;
}

function fillNoisePixels(
  ctx: CanvasRenderingContext2D,
  size: number,
  palette: string[],
  seed: number
): void {
  const rand = seededRand(seed);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      ctx.fillStyle = palette[Math.floor(rand() * palette.length)];
      ctx.fillRect(x, y, 1, 1);
    }
  }
}

export function createVoxelTextures(): VoxelTextureSet {
  // Bright Minecraft meadow grass
  const grassTop = makePixelCanvas(16, (ctx, size) => {
    fillNoisePixels(ctx, size, ['#5ca839', '#67b442', '#529731', '#70bf49', '#5ea63b'], 101);
  });

  // Slightly brighter central flight lane grass with subtle pixel borders
  const grassLane = makePixelCanvas(16, (ctx, size) => {
    fillNoisePixels(ctx, size, ['#68ba42', '#73c44d', '#5fae39', '#79cb53'], 202);
    // Faint stepping-stone / path highlights
    ctx.fillStyle = '#85d65c';
    ctx.fillRect(0, 0, size, 1);
    ctx.fillRect(0, size - 1, size, 1);
  });

  // Classic grass-over-dirt side face
  const grassSide = makePixelCanvas(16, (ctx, size) => {
    const rand = seededRand(303);
    const dirtPalette = ['#8c6239', '#7a522d', '#9a6e44', '#6f4a28'];
    const grassPalette = ['#5ca839', '#69b844', '#4e912e'];

    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const overhang = 3 + ((x * 7 + 3) % 3); // Jagged overhang like Minecraft
        if (y < overhang) {
          ctx.fillStyle = grassPalette[Math.floor(rand() * grassPalette.length)];
        } else {
          ctx.fillStyle = dirtPalette[Math.floor(rand() * dirtPalette.length)];
        }
        ctx.fillRect(x, y, 1, 1);
      }
    }
  });

  const dirt = makePixelCanvas(16, (ctx, size) => {
    fillNoisePixels(ctx, size, ['#8a5f38', '#78502c', '#986b42', '#6d4726', '#835a34'], 404);
  });

  // Classic Flappy Bird green voxel pipe with subtle vertical sheen & block seam
  const pipeBody = makePixelCanvas(16, (ctx, size) => {
    const rand = seededRand(505);
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const jitter = rand() * 0.08;
        let color = '#4cb335';
        if (x === 0 || x === size - 1 || y === 0 || y === size - 1) {
          color = '#2f7a1f';
        } else if (x >= 2 && x <= 4) {
          color = jitter > 0.04 ? '#80e557' : '#6fd648';
        } else if (x >= 11 && x <= 14) {
          color = jitter > 0.04 ? '#368a24' : '#3d9929';
        } else if (y === 8) {
          color = '#3b9427';
        } else {
          color = jitter > 0.05 ? '#57c23d' : '#4ab033';
        }
        ctx.fillStyle = color;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  });

  // Pipe lip/collar cap texture with darker beveled border
  const pipeCap = makePixelCanvas(16, (ctx, size) => {
    const rand = seededRand(606);
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const onEdge = x === 0 || x === size - 1 || y === 0 || y === size - 1;
        const onInnerBevel = x === 1 || x === size - 2 || y === 1 || y === size - 2;
        if (onEdge) {
          ctx.fillStyle = '#245e17';
        } else if (onInnerBevel) {
          ctx.fillStyle = x < size / 2 && y < size / 2 ? '#8cf065' : '#368c23';
        } else if (x >= 3 && x <= 5) {
          ctx.fillStyle = rand() > 0.4 ? '#84e85c' : '#6dd448';
        } else if (x >= 11) {
          ctx.fillStyle = '#389025';
        } else {
          ctx.fillStyle = rand() > 0.5 ? '#55c23c' : '#47ad30';
        }
        ctx.fillRect(x, y, 1, 1);
      }
    }
  });

  const leaves = makePixelCanvas(16, (ctx, size) => {
    fillNoisePixels(ctx, size, ['#3c8d2f', '#4aa33b', '#2e7223', '#56b546', '#367f2a'], 707);
  });

  const bark = makePixelCanvas(16, (ctx, size) => {
    const rand = seededRand(808);
    const palette = ['#6e4c2e', '#5c3e24', '#7d5736', '#4f341d'];
    for (let x = 0; x < size; x += 1) {
      const base = palette[x % 2 === 0 ? 0 : 1];
      for (let y = 0; y < size; y += 1) {
        ctx.fillStyle = rand() > 0.35 ? base : palette[Math.floor(rand() * palette.length)];
        ctx.fillRect(x, y, 1, 1);
      }
    }
  });

  // Smooth vertical sky gradient texture (equirectangular-like dome / backdrop sphere)
  const skyCanvas = document.createElement('canvas');
  skyCanvas.width = 4;
  skyCanvas.height = 256;
  const sCtx = skyCanvas.getContext('2d')!;
  const grad = sCtx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, '#2e7de1');
  grad.addColorStop(0.32, '#5aa9fa');
  grad.addColorStop(0.52, '#a9d7ff');
  grad.addColorStop(0.62, '#d9eeff');
  grad.addColorStop(1.0, '#d9eeff');
  sCtx.fillStyle = grad;
  sCtx.fillRect(0, 0, 4, 256);

  const skyDome = new THREE.CanvasTexture(skyCanvas);
  skyDome.colorSpace = THREE.SRGBColorSpace;
  skyDome.needsUpdate = true;

  return {
    grassTop,
    grassLane,
    grassSide,
    dirt,
    pipeBody,
    pipeCap,
    leaves,
    bark,
    skyDome,
    dispose: () => {
      grassTop.dispose();
      grassLane.dispose();
      grassSide.dispose();
      dirt.dispose();
      pipeBody.dispose();
      pipeCap.dispose();
      leaves.dispose();
      bark.dispose();
      skyDome.dispose();
    },
  };
}
