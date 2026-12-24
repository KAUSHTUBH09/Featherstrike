export interface FaceAnalysisResult {
  livePhotoDataUrl: string;
  matchScore: number;
  brightness: number;
  variance: number;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not load image for face verification.'));
    img.src = src;
  });
}

function computeCenterDescriptor(source: HTMLVideoElement | HTMLImageElement): {
  vector: number[];
  colorBalance: number[];
  brightness: number;
  variance: number;
  dataUrl: string;
} {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable.');

  const srcW = source instanceof HTMLVideoElement ? source.videoWidth : source.naturalWidth;
  const srcH = source instanceof HTMLVideoElement ? source.videoHeight : source.naturalHeight;
  const side = Math.min(srcW, srcH) * 0.86;
  const sx = Math.max(0, (srcW - side) / 2);
  const sy = Math.max(0, (srcH - side) / 2);

  ctx.drawImage(source, sx, sy, side, side, 0, 0, size, size);
  const imageData = ctx.getImageData(0, 0, size, size).data;

  // Luminance grid (16x16 blocks) + brightness/variance check
  const grid = 16;
  const block = size / grid;
  const vector: number[] = [];
  let sumLum = 0;
  let sumLumSq = 0;
  let rTotal = 0;
  let gTotal = 0;
  let bTotal = 0;
  const pixelCount = size * size;

  for (let i = 0; i < imageData.length; i += 4) {
    const r = imageData[i];
    const g = imageData[i + 1];
    const b = imageData[i + 2];
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    sumLum += lum;
    sumLumSq += lum * lum;
    rTotal += r;
    gTotal += g;
    bTotal += b;
  }

  const mean = sumLum / pixelCount;
  const variance = Math.sqrt(Math.max(0, sumLumSq / pixelCount - mean * mean));

  for (let gy = 0; gy < grid; gy++) {
    for (let gx = 0; gx < grid; gx++) {
      let acc = 0;
      for (let py = 0; py < block; py++) {
        for (let px = 0; px < block; px++) {
          const idx = ((gy * block + py) * size + (gx * block + px)) * 4;
          const lum =
            0.299 * imageData[idx] +
            0.587 * imageData[idx + 1] +
            0.114 * imageData[idx + 2];
          acc += lum;
        }
      }
      vector.push(acc / (block * block) - mean);
    }
  }

  const colorSum = rTotal + gTotal + bTotal || 1;
  const colorBalance = [rTotal / colorSum, gTotal / colorSum, bTotal / colorSum];

  // Produce crisp 200x200 JPEG snapshot
  const outCanvas = document.createElement('canvas');
  outCanvas.width = 200;
  outCanvas.height = 200;
  const outCtx = outCanvas.getContext('2d');
  if (outCtx) {
    outCtx.drawImage(source, sx, sy, side, side, 0, 0, 200, 200);
  }
  const dataUrl = outCanvas.toDataURL('image/jpeg', 0.72);

  return { vector, colorBalance, brightness: mean, variance, dataUrl };
}

function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

function colorSimilarity(a: number[], b: number[]): number {
  const dist =
    Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
  return Math.max(0, 1 - dist * 2.2);
}

export async function analyzeFaceAgainstReference(
  liveSource: HTMLVideoElement | HTMLImageElement,
  referencePhotoUrl: string
): Promise<FaceAnalysisResult> {
  const refImg = await loadImage(referencePhotoUrl);
  const refDesc = computeCenterDescriptor(refImg);
  const liveDesc = computeCenterDescriptor(liveSource);

  const rawCosine = (cosineSimilarity(liveDesc.vector, refDesc.vector) + 1) / 2;
  const colorSim = colorSimilarity(liveDesc.colorBalance, refDesc.colorBalance);

  // Blend structural luminance similarity with normalized color balance
  const matchScore = Math.max(0, Math.min(1, rawCosine * 0.65 + colorSim * 0.35));

  return {
    livePhotoDataUrl: liveDesc.dataUrl,
    matchScore,
    brightness: liveDesc.brightness,
    variance: liveDesc.variance,
  };
}
