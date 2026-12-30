// Draws a QR with its title as one picture, ready for WhatsApp or printing.
import qrcode from '../vendor/qrcode.js';

export async function poster({ title, lead, qr, big, foot }) {
  await Promise.all(['700 60px Baloo', '600 40px Mukta', '400 40px Mukta'].map(f => document.fonts.load(f, title + lead + big + '₹').catch(() => {})));
  const W = 1080, H = 1440, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  const line = (text, y, font, color, max = W - 120) => { let size = +font.match(/(\d+)px/)[1]; do { x.font = font.replace(/\d+px/, size + 'px'); size -= 2; } while (x.measureText(text).width > max && size > 26); let t = text; while (x.measureText(t).width > max) t = t.slice(0, -2).trimEnd() + '…'; x.fillStyle = color; x.fillText(t, W / 2, y); };
  x.fillStyle = '#0b6470'; x.fillRect(0, 0, W, H); x.textAlign = 'center'; x.textBaseline = 'middle';
  line(title, 104, '700 76px Baloo, Mukta, sans-serif', '#fff'); line(lead, 186, '600 46px Mukta, sans-serif', '#dcebeb');
  x.fillStyle = '#fff'; x.beginPath(); x.roundRect(60, 250, W - 120, H - 330, 44); x.fill();
  const top = big ? 440 : 345; if (big) line(big, 345, '700 116px Baloo, Mukta, sans-serif', '#14262b');
  const q = qrcode(0, 'M'); q.addData(unescape(encodeURIComponent(qr))); q.make();
  // Whole pixels per square and a clear white margin, so cameras read it easily.
  const n = q.getModuleCount(), s = Math.floor((big ? 700 : 850) / n), left = Math.round((W - s * n) / 2); x.fillStyle = '#000';
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (q.isDark(i, j)) x.fillRect(left + j * s, top + i * s, s, s);
  const y = top + s * n; foot.forEach((t, i) => line(t, y + 72 + i * 56, i ? '400 38px Mukta, sans-serif' : '600 44px Mukta, sans-serif', i ? '#54686d' : '#14262b', W - 200));
  line('SplitContri', H - 40, '700 38px Baloo, sans-serif', '#f4bc1c');
  return c.toDataURL('image/png');
}
