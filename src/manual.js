// Extrait le résumé et les options du texte d'un manuel (sortie de « man »).
(function (root) {
  const indentOf = (line) => /^\s*/.exec(line)[0].length;
  const OPTION = /^(\s+)(?:[○•·]\s+)?(-{1,2}[\w?#@[].*)$/;

  // Première phrase, pour garder une explication courte.
  function firstSentence(text) {
    const clean = text.replace(/\s+/g, ' ').trim();
    const end = /[.;](?=\s+[A-ZÀ-Ý(])/.exec(clean.slice(15));
    const short = end ? clean.slice(0, 15 + end.index) : clean.replace(/\.$/, '');
    return short.length > 200 ? `${short.slice(0, 200).replace(/\s\S*$/, '')}…` : short;
  }

  // « -s, --signal=SIGNAL » donne les options et indique si une valeur est attendue.
  function parseSpec(spec) {
    const flags = [];
    let value = false;
    let optional = false;
    for (const piece of spec.replace(/:$/, '').split(/,\s*(?=-)|\s*\|\s*(?=-)|\s+(?:or|ou)\s+(?=-)|\s+(?=--?\w)/)) {
      const m = /^(--?)(\[no-\])?([\w?#@][\w.+-]*)(.*)$/.exec(piece.trim());
      if (!m) continue;
      flags.push(m[1] + m[3]);
      if (m[2]) flags.push(`${m[1]}no-${m[3]}`);
      const rest = m[4].trim();
      if (/^=?\[/.test(rest)) optional = true;
      else if (/^[=<\w"'{]/.test(rest)) value = true;
    }
    return { flags, value, optional };
  }

  function parseManual(text) {
    const lines = text.replace(/.\x08/g, '').replace(/[‐−]/g, '-').split('\n');
    const section = (names) => {
      const at = lines.findIndex((l) => names.test(l.trim()) && indentOf(l) < 4);
      if (at < 0) return '';
      const stop = lines.findIndex((l, i) => i > at && /^\S/.test(l));
      return lines.slice(at + 1, stop < 0 ? undefined : stop).join('\n');
    };
    const name = section(/^(NAME|NOM)$/i).trim().split(/\n\s*\n/)[0].replace(/\s+/g, ' ');
    const dash = / [-–—]+ /.exec(name);
    const options = new Map();

    for (let i = 0; i < lines.length; i++) {
      let m = OPTION.exec(lines[i]);
      if (!m || /\\$/.test(lines[i])) continue; // ligne d'exemple
      const indent = m[1].length;
      const found = { flags: [], value: false, optional: false };
      let inline = '';
      // Plusieurs lignes d'options peuvent partager la même explication.
      for (;;) {
        const [spec, ...desc] = m[2].split(/\s{2,}/);
        const part = parseSpec(spec);
        found.flags.push(...part.flags);
        found.value ||= part.value;
        found.optional ||= part.optional;
        inline = desc.join(' ');
        const next = !inline && OPTION.exec(lines[i + 1] || '');
        if (!next || next[1].length !== indent) break;
        m = next;
        i++;
      }
      let desc = inline;
      for (let j = i + 1; j < lines.length && desc.length < 400; j++) {
        if (!lines[j].trim()) continue;
        if (indentOf(lines[j]) <= indent) break;
        if (desc && OPTION.test(lines[j])) break;
        desc += ` ${lines[j].trim()}`;
      }
      const flags = found.flags.filter((f) => !options.has(f));
      if (!flags.length || !desc.trim() || /^\s*-/.test(desc)) continue; // simple liste d'options
      const option = { flags, desc: firstSentence(desc) };
      if (found.value) option.value = { label: '', placeholder: '' };
      else if (found.optional) option.attached = true;
      flags.forEach((f) => options.set(f, option));
    }
    return {
      summary: dash ? firstSentence(name.slice(dash.index + dash[0].length)) : '',
      options: [...new Set(options.values())],
      runs: /\b(command|commande|program|programme)\b/i.test(section(/^SYNOPSIS$/i)), // lance une autre commande
    };
  }

  if (typeof module === 'object' && module.exports) module.exports = { parseManual };
  else root.BashHelpManual = { parseManual };
})(globalThis);
