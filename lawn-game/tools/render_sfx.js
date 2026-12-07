// Renders tools/sfx_synth.js into app/assets/sfx/*.ogg (mono Ogg Opus, 24 kbit/s; Opus headers are
// tiny, so a one-shot is ~1 KB). Run: node tools/render_sfx.js [names…] (all are rendered, in order,
// so the noise stays the same; only the named ones are written)
// A lossy codec smears the first and last few ms of a file, which would tick at a loop seam.
// So a loop file is [last PAD of the loop][the loop][first PAD of the loop] and the game plays
// it with loopStart = PAD, loopEnd = PAD + loop length (sound.js knows PAD).
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const root = path.join(__dirname, '..'), out = path.join(root, 'app/assets/sfx'), tmp = fs.mkdtempSync('/tmp/sfx-');
fs.mkdirSync(out, { recursive: true });
function wav(samples, sr) {
  const b = Buffer.alloc(44 + samples.length * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + samples.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write('data', 36); b.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((v, i) => b.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(v * 32767))), 44 + i * 2));
  return b;
}
(async () => {
  const br = await chromium.launch(), p = await br.newPage();
  await p.addScriptTag({ path: path.join(__dirname, 'sfx_synth.js') });
  const { names, SR, loops } = await p.evaluate(() => ({ names: SFX.names, SR: SFX.SR, loops: SFX.loops })), PAD = 0.05;
  const only = process.argv.slice(2);
  for (const n of names) {
    let s = await p.evaluate(n => SFX.render(n), n);
    if (only.length && !only.includes(n)) continue;
    if (loops.includes(n)) { const P = Math.round(PAD * SR); s = [...s.slice(s.length - P), ...s, ...s.slice(0, P)]; }
    const w = path.join(tmp, n + '.wav'); fs.writeFileSync(w, wav(s, SR));
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', w, '-c:a', 'libopus', '-b:a', '24k', path.join(out, n + '.ogg')]);
    console.log(n, s.length, fs.statSync(path.join(out, n + '.ogg')).size);
  }
  await br.close(); console.log('wavs in', tmp);
})();
