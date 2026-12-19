// Compare matching full-resolution, single-frame captures from lighting.mjs.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { lab } from '../realism/metrics.js';

const [before, after] = process.argv.slice(2);
if (!before || !after) throw Error('Usage: node tools/perf/compare-lighting.mjs <before> <after>');
const linear = Float32Array.from({ length: 256 }, (_, i) => {
  const c = i / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
});

function load(path, w, h) {
  const png = readFileSync(path);
  if (png.readUInt32BE(16) !== w || png.readUInt32BE(20) !== h) throw Error('Unexpected PNG size in ' + path);
  const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', 'pipe:0', '-frames:v', '1', '-pix_fmt', 'rgb24', '-f', 'rawvideo', 'pipe:1'], {
    input: png, maxBuffer: w * h * 3 + 1024,
  });
  if (raw.length !== w * h * 3) throw Error('Incomplete image in ' + path);
  const rgb = new Float32Array(raw.length);
  for (let i = 0; i < raw.length; i++) rgb[i] = linear[raw[i]];
  return lab(rgb, w * h);
}

// Mean absolute contrast between horizontal and vertical neighbours, in L*.
function contrast(L, w) {
  let sum = 0;
  for (let i = 0; i < L.length; i++) {
    if (i % w) sum += Math.abs(L[i] - L[i - 1]);
    if (i >= w) sum += Math.abs(L[i] - L[i - w]);
  }
  return sum / (2 * L.length - w - L.length / w);
}

for (const [w, h] of [[3024, 1800], [1920, 1080]]) {
  for (const name of ['okraj', 'dedina', 'moj']) {
    const file = name + w + '.png';
    const a = load(join(before, file), w, h), b = load(join(after, file), w, h);
    let sum = 0, large = 0;
    for (let i = 0; i < w * h; i++) {
      const d = Math.sqrt((a.L[i] - b.L[i]) ** 2 + (a.A[i] - b.A[i]) ** 2 + (a.B[i] - b.B[i]) ** 2);
      sum += d;
      if (d > 5) large++;
    }
    const mean = sum / (w * h), ratio = contrast(b.L, w) / contrast(a.L, w);
    console.log(file, 'mean DE76', mean.toFixed(4), 'above 5', (100 * large / (w * h)).toFixed(3) + '%', 'contrast ratio', ratio.toFixed(5));
    if (!(mean < 2) || !Number.isFinite(ratio)) process.exitCode = 1;
  }
}
