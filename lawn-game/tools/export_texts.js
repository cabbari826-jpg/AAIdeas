// tools/export_texts.js — every player-facing text in az/ru/en as one Markdown file for review.
// node tools/export_texts.js out.md
const fs = require('fs'), path = require('path');
const B = {}; eval(fs.readFileSync(path.join(__dirname, '../src/ui/strings.js'), 'utf8'));
const L = ['en', 'ru'], S = B.STRINGS;
const flat = (o, pre, out) => { for (const [k, v] of Object.entries(o || {})) { const p = pre ? pre + '.' + k : k; if (v && typeof v === 'object') flat(v, p, out); else if (typeof v === 'string') out[p] = v; } return out; };
const F = {}; for (const l of L) F[l] = flat(S[l], '', {});
const keys = [...new Set(L.flatMap(l => Object.keys(F[l])))];
const groups = [
  ['1. Letters (Walter, Mum, Dad, clients, kitten, new features)', k => k.startsWith('story.letters.')],
  ['2. Story: Walter talking, notes, finale (story.*)', k => k.startsWith('story.')],
  ['3. Names (who.*, districts.*)', k => k.startsWith('who.') || k.startsWith('districts.')],
  ['4. Everything else: menus, buttons, board, receipts, hints', () => true],
];
const seen = new Set(); let md = '# Lawn Seasons: all texts for review\n\nEach entry: where it is used (key), then EN / RU (Azerbaijani is off). `{kit}` = kitten name, `{d}` = district, `{n}` = number, `{co}` = company name.\n';
for (const [title, f] of groups) {
  const ks = keys.filter(k => !seen.has(k) && f(k)); if (!ks.length) continue;
  md += '\n## ' + title + '\n';
  for (const k of ks) { seen.add(k); md += '\n**' + k + '**\n' + L.map(l => '- ' + l.toUpperCase() + ': ' + (F[l][k] != null ? F[l][k].replace(/\n/g, ' / ') : '*(missing)*')).join('\n') + '\n'; }
}
fs.writeFileSync(process.argv[2] || 'texts.md', md);
console.log(keys.length, 'keys');
