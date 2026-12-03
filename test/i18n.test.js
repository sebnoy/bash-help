const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const english = require('../src/en.js');

test('chaque texte affiché a sa traduction anglaise', () => {
  assert.deepEqual(require('./keys.js')().filter((k) => !Object.hasOwn(english, k)), []);
});

test('la version affichée est celle du paquet', () => {
  const { version } = require('../package.json');
  assert.equal(require('../src/help.js').version, version);
  assert.ok(require('node:fs').readFileSync(path.join(__dirname, '../src-tauri/Cargo.toml'), 'utf8').includes(`version = "${version}"`));
});

test('en anglais, aucune explication ne reste en français', () => {
  const script = `
    const { explain, search, complete, commands, build } = require('./src/engine.js');
    const { recipes } = require('./src/recipes.js');
    const { tr } = require('./src/i18n.js');
    const texts = [];
    const visit = (p) => { texts.push(p.summary, p.desc); (p.items || []).forEach((x) => texts.push(x.desc)); (p.nested || []).forEach((n) => { texts.push(n.label); n.parts.forEach(visit); }); };
    const look = (s) => { const r = explain(s, 'bash'); r.warnings.forEach((w) => texts.push(w.text)); r.parts.forEach(visit); const c = complete(s); if (c) { texts.push(c.hint); c.items.forEach((x) => texts.push(x.desc)); } };
    for (const c of commands.filter((x) => x.shell === 'bash')) { look(c.name + ' '); look(c.name + ' -'); texts.push(...build(c, {}).missing); }
    for (const r of recipes) for (const [, c] of r.steps) look(c);
    ['chmod 755 a', 'chmod u+x,g-w a', "sed '3,$d' f", "sed 's/a/b/' f", "awk '{print $2, $NF}' f", 'ufw allow 22:30/tcp', 'scp a b:c', 'rsync a/ b:c', 'sudo rm -rf / > f 2> g',
     '30 8 * * 1-5 /a', '*/5 */2 1,15 * * /a', '0 0 1-5 jan * /a', '5 1-3 */2 * */2 /a', '99 * * * * /a', 'dig @1.1.1.1 x.fr MX', 'ip link set eth0 down', 'foo', 'ls --x', 'tar -f', 'ls "'].forEach(look);
    console.log(JSON.stringify({
      texts: [...new Set(texts.filter(Boolean).map((x) => tr(x)))],
      found: ['delete', 'copy', 'current directory', 'open port', 'install'].map((q) => search(q).map((c) => c.name)),
      cron: explain('30 8 * * 1-5 /a', 'bash').parts[0].summary,
      recipe: recipes.find((r) => r.name === 'Trouver les gros fichiers').steps[0][1],
    }));`;
  const out = JSON.parse(execFileSync('node', ['-e', script], { cwd: path.join(__dirname, '..'), env: { ...process.env, BASH_HELP_LANG: 'en' }, encoding: 'utf8' }));
  const french = /[àâçéèêëîïôùûœ«»]|\b(le|la|les|des|du|une|avec|sans|dans|pour|fichiers?|dossiers?|sur|aussi|et|ou)\b/i;
  assert.deepEqual(out.texts.filter((x) => french.test(x)), []);
  out.found.forEach((names, i) => assert.ok(names.includes(['rm', 'cp', 'pwd', 'ufw allow', 'apt install'][i]), names.join()));
  assert.equal(out.cron, 'From Monday to Friday, at 8:30');
  assert.equal(out.recipe, 'find {{folder}} -type f -size +100M');
});
