// Recense tous les textes affichés, pour vérifier que chacun est traduit.
const fs = require('node:fs');
const path = require('node:path');
const { commands } = require('../src/engine.js');
const { source: recipes } = require('../src/recipes.js');

const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const unescape = (s) => s.replace(/\\(.)/g, '$1');

module.exports = function keys() {
  const out = new Set();
  const add = (...list) => list.filter(Boolean).forEach((x) => out.add(x));
  for (const c of commands.filter((x) => x.shell === 'bash')) {
    add(c.category, c.summary, c.keywords, c.format && c.name);
    for (const x of [...c.options, ...c.args]) {
      add(x.desc, x.label, x.warn, c.format && x.flags && x.flags[0]);
      const v = x.value || x;
      for (const [, label] of [...(v.choices || []), ...(v.suggestions || [])]) add(label);
    }
    for (const n of c.needs || []) add(n.msg);
  }
  for (const r of recipes) {
    add(r.name, r.keywords);
    for (const [text, command] of r.steps) add(text, ...[...command.matchAll(/\{\{(.+?)\}\}/g)].map((m) => m[1]));
  }
  for (const [title, texts] of require('../src/help.js').guide) add(title, ...texts);
  add(...Object.values(require('../src/help.js').forWindows));
  for (const f of ['commands', 'linux', 'dev', 'engine', 'app']) {
    // Les commandes PowerShell, en pause, ne sont pas traduites.
    const code = read(`src/${f}.js`).replace(/const powershell = \[[\s\S]*?\n  \];/, '').replace(/^\s*\/\/.*$/gm, '');
    for (const m of code.matchAll(/(?:tr|danger|warn|lost)\('((?:\\.|[^'\\])*)'/g)) add(unescape(m[1]));
    for (const m of code.matchAll(/'((?:\\.|[^'\\\n])*)'/g)) {
      if ((f === 'engine' || f === 'app') && /[a-zà-ÿ]/.test(m[1]) && /^[A-ZÀ-Ý←]/.test(m[1])) add(unescape(m[1]));
    }
    // Modèles tr`...` : les ${...} deviennent {0}, {1}…
    for (let at = code.indexOf('tr`'); at >= 0; at = code.indexOf('tr`', at + 3)) {
      let key = '';
      let n = 0;
      for (let i = at + 3; code[i] !== '`'; i++) {
        if (!code.startsWith('${', i)) { key += code[i]; continue; }
        key += `{${n++}}`;
        let depth = 0;
        do { if (code[i] === '{') depth++; if (code[i] === '}') depth--; i++; } while (depth || code[i - 1] === '$');
        i--;
      }
      add(key);
    }
  }
  const html = read('index.html').replace(/<head>[\s\S]*<\/head>/, '');
  for (const m of html.matchAll(/>([^<>]*\S[^<>]*)</g)) add(m[1].trim());
  for (const m of html.matchAll(/(?:placeholder|aria-label)="([^"]+)"/g)) add(m[1]);
  return [...out];
};
