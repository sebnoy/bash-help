// Génère src/licenses.js : la licence de bash-help et celles des composants intégrés à l'application.
// À relancer après un changement de dépendances : npm run licenses
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const cargo = (...args) => execFileSync('cargo', args, { cwd: 'src-tauri', encoding: 'utf8', maxBuffer: 1e9, stdio: ['ignore', 'pipe', 'ignore'] });
// Composants du .deb Linux et de l'exe Windows : la même page sert aux deux.
const used = new Set(['x86_64-unknown-linux-gnu', 'x86_64-pc-windows-msvc'].flatMap((target) => cargo('tree', '-e', 'normal', '--target', target, '--prefix', 'none', '-f', '{p}')
  .split('\n').map((l) => l.split(' ').slice(0, 2).join(' ').replace(' v', ' ')).filter(Boolean)));
const crates = JSON.parse(cargo('metadata', '--format-version', '1')).packages
  .filter((p) => p.name !== 'bash-help' && used.has(`${p.name} ${p.version}`));

const apache = (files) => files.find((f) => /apache/i.test(f));
const texts = new Map(); // texte de licence → composants
const without = [];
let apacheText = '';
for (const p of crates) {
  const dir = path.dirname(p.manifest_path);
  const files = fs.readdirSync(dir).filter((f) => /^(licen[cs]e|copying|copyright|notice|unlicense)/i.test(f) && fs.statSync(path.join(dir, f)).isFile());
  if (apache(files)) apacheText ||= fs.readFileSync(path.join(dir, apache(files)), 'utf8').trim();
  // Licence au choix : on retient MIT quand elle est proposée.
  const choice = /\bMIT\b/.test(p.license || '') && !/AND/.test(p.license) ? files.filter((f) => /mit|notice|copyright/i.test(f)) : [];
  const kept = choice.length ? choice : files;
  const label = `${p.name} ${p.version} (${p.license || 'voir le texte'})${p.repository ? ` ${p.repository}` : ''}`;
  if (!kept.length) without.push(`${label}${p.authors.length ? `\n  ${p.authors.join(', ')}` : ''}`);
  for (const f of kept) {
    const text = fs.readFileSync(path.join(dir, f), 'utf8').trim();
    texts.set(text, [...(texts.get(text) || []), label]);
  }
}
// Greffon ajouté au paquet .deb par Tauri.
texts.set(apacheText, [...(texts.get(apacheText) || []), 'tauri-gstreamer-plugin (Apache-2.0) https://github.com/tauri-apps/tauri-gstreamer-plugin']);

const line = '-'.repeat(60);
const thirdParty = [
  ...[...texts].map(([text, names]) => `${names.join('\n')}\n\n${text}`),
  `Components whose package contains no license file:\n\n${without.join('\n')}`,
].join(`\n\n${line}\n\n`);
fs.writeFileSync('src/licenses.js', `// Fichier généré par licenses.js\nglobalThis.BashHelpLicenses = ${JSON.stringify({ license: fs.readFileSync('LICENSE.md', 'utf8'), thirdParty }, null, 1)};\n`);
console.log(`${crates.length} composants, ${without.length} sans fichier de licence, ${Math.round(thirdParty.length / 1024)} Ko`);
console.log(without.join('\n'));
