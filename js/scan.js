// Reads a bill photo. On Android the phone's own Google text reader is used, on the website a reader that runs in the page.
// Either way the photo is read on the device, not sent to a reading service.
import { prepareBill } from './scan-image.js';
import { parseBill } from './scan-parse.js';
import { native } from './native.js';

// Different looks at the same photo. Reading stops as soon as the bill's own sums agree.
const LOOKS = [{ size: 1000, soft: 2 }, { size: 1400, soft: 1, ink: true }, { size: 800, soft: 1 }, { size: 1200, soft: 2, ink: true }, { size: 1000, soft: 1 }];

// file: the original photo, not the smaller copy that is uploaded. Small print needs every pixel.
export async function readBill(file, step = () => {}) {
  const im = await createImageBitmap(file), k = Math.min(1, 2600 / Math.max(im.width, im.height));
  const c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, c.width, c.height); im.close();
  const photo = x.getImageData(0, 0, c.width, c.height), readings = [];
  const reader = native.on ? nativeReader() : await webReader();
  let best = null;
  try {
    for (const [i, look] of LOOKS.entries()) {
      step(i + 1, LOOKS.length); await new Promise(r => setTimeout(r, 30));
      const p = prepareBill(photo, look), id = new ImageData(p.width, p.height);
      for (let k = 0, q = 0; k < p.data.length; k++, q += 4) { id.data[q] = id.data[q + 1] = id.data[q + 2] = p.data[k]; id.data[q + 3] = 255; }
      c.width = p.width; c.height = p.height; c.getContext('2d').putImageData(id, 0, 0);
      readings.push({ height: p.height, words: await reader.read(c) });
      best = parseBill(readings); if (best.checked) break;
    }
  } finally { await reader.close(); }
  return best;
}

function nativeReader() { return { read: async c => JSON.parse(await native.readText(c.toDataURL('image/jpeg', 0.92).split(',')[1])), close() {} }; }

async function webReader() {
  const base = new URL('../vendor/ocr/', import.meta.url).href; let w;
  try {
    const T = (await import('../vendor/ocr/tesseract.esm.min.js')).default;
    w = await T.createWorker('eng', 1, { workerPath: base + 'worker.min.js', corePath: base + 'tesseract-core-simd-lstm.wasm.js', langPath: base.slice(0, -1), workerBlobURL: false, cacheMethod: 'none' });
    await w.setParameters({ tessedit_pageseg_mode: '6', preserve_interword_spaces: '1' });
  } catch (e) { console.error(e); throw new Error('The bill reader could not load. It needs internet the first time (about 7 MB).'); }
  return {
    close: () => w.terminate(),
    async read(c) {
      const { data } = await w.recognize(c, {}, { blocks: true }), out = [];
      for (const b of data.blocks ?? []) for (const p of b.paragraphs) for (const l of p.lines) for (const q of l.words) out.push({ t: q.text, ...q.bbox, c: Math.round(q.confidence) });
      return out;
    },
  };
}
