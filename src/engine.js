// Explique une commande existante et en construit de nouvelles. N'exécute jamais rien.
(function (root) {
  const { tr } = typeof module === 'object' && module.exports ? require('./i18n.js') : root.BashHelpI18n;
  const { commands, cronNames } = typeof module === 'object' && module.exports ? require('./dev.js') : root.BashHelpData;

  const { parseManual } = typeof module === 'object' && module.exports ? require('./manual.js') : root.BashHelpManual;

  const bashByName = new Map();
  const psByName = new Map();
  for (const c of commands) {
    if (c.shell === 'bash') [c.name, ...(c.aliases || []), ...(c.bareAliases || [])].forEach((n) => bashByName.set(n, c));
    else [c.name, ...c.aliases].forEach((n) => psByName.set(n.toLowerCase(), c));
  }

  // ---------- Découpage en mots et opérateurs ----------

  const SYNTAX = {
    bash: {
      esc: '\\', end: /[\s;|&()<>]/,
      redir: /(?:&>>?|\d*(?:>&[\d-]|<&[\d-]|>>|>\||<<<|<<-?|<>|>|<))/y,
      control: /(?:&&|\|\||\|&|;;|[;|&()\n])/y,
    },
    powershell: {
      esc: '`', end: /[\s;|&>]/,
      redir: /[\d*]?(?:>&1|>>|>)/y,
      control: /(?:&&|\|\||[;|&\n])/y,
    },
  };
  const CLOSE = { '(': ')', '{': '}' };

  function matchAt(re, s, i) {
    re.lastIndex = i;
    const m = re.exec(s);
    return m && m[0];
  }

  function tokenize(src, shell) {
    const { esc, end, redir, control } = SYNTAX[shell];
    const ps = shell === 'powershell';
    const tokens = [];
    let i = 0;
    let unclosed = false;

    // Position après la parenthèse ou l'accolade qui ferme celle située en `start`.
    function skipBlock(start) {
      const open = src[start];
      let depth = 0;
      let quote = '';
      for (let j = start; j < src.length; j++) {
        const ch = src[j];
        if (ch === esc && quote !== "'") j++;
        else if (quote) { if (ch === quote) quote = ''; }
        else if (ch === '"' || ch === "'") quote = ch;
        else if (ch === open) depth++;
        else if (ch === CLOSE[open] && --depth === 0) return j + 1;
      }
      unclosed = true;
      return src.length;
    }

    // Lit un bloc $(...), (...), {...} et retient son contenu pour l'expliquer aussi.
    function readBlock(word, prefix, isCode = true) {
      const start = i + prefix;
      const stop = skipBlock(start);
      if (isCode) word.subs.push(src.slice(start + 1, stop - (src[stop - 1] === CLOSE[src[start]] ? 1 : 0)));
      word.value += src.slice(i, stop);
      i = stop;
    }

    function readDollarParen(word) {
      readBlock(word, 1, ps || src[i + 2] !== '('); // $((...)) est un calcul
    }

    function readBacktick(word) {
      let stop = i + 1;
      while (stop < src.length && src[stop] !== '`') stop += src[stop] === '\\' ? 2 : 1;
      if (stop >= src.length) unclosed = true;
      word.subs.push(src.slice(i + 1, stop));
      word.value += src.slice(i, stop + 1);
      i = stop + 1;
    }

    function readQuote(word) {
      const q = src[i++];
      word.quoted = true;
      while (i < src.length) {
        if (src[i] === q) {
          if (ps && src[i + 1] === q) { word.value += q; i += 2; continue; }
          i++;
          return;
        }
        if (q === '"' && src[i] === esc) { word.value += src[i + 1] || ''; i += 2; }
        else if (q === '"' && src.startsWith('$(', i)) readDollarParen(word);
        else if (q === '"' && !ps && src[i] === '`') readBacktick(word);
        else word.value += src[i++];
      }
      unclosed = true;
    }

    while (i < src.length) {
      if (src[i] === esc && /^\r?\n/.test(src.slice(i + 1, i + 3))) { i += src[i + 1] === '\r' ? 3 : 2; continue; }
      if (src[i] !== '\n' && /\s/.test(src[i])) { i++; continue; }
      if (src[i] === '#') { while (i < src.length && src[i] !== '\n') i++; continue; }

      const procSub = !ps && /^[<>]\(/.test(src.slice(i, i + 2));
      const r = !procSub && matchAt(redir, src, i);
      if (r) { tokens.push({ type: 'redir', raw: r, start: i }); i += r.length; continue; }
      const op = !procSub && matchAt(control, src, i);
      if (op) { tokens.push({ type: 'op', raw: op }); i += op.length; continue; }

      const word = { type: 'word', value: '', subs: [], quoted: false };
      const start = i;
      if (procSub) readBlock(word, 1);
      while (i < src.length) {
        const ch = src[i];
        if (ps && ch === ',') { // tableau PowerShell : « a, b » est une seule valeur
          word.value += ch;
          i++;
          while (src[i] === ' ') i++;
        } else if (end.test(ch) && !(ps && ch === '(')) break;
        else if (ch === esc) {
          if (src[i + 1] !== '\n') word.value += src[i + 1] || '';
          i += 2;
        } else if (ch === '"' || ch === "'") readQuote(word);
        else if (src.startsWith('$(', i)) readDollarParen(word);
        else if (!ps && ch === '`') readBacktick(word);
        else if (ps && (ch === '(' || ch === '{')) readBlock(word, 0, !/[@$]$/.test(word.value) || ch === '(');
        else { word.value += ch; i++; }
      }
      i = Math.min(i, src.length);
      word.raw = src.slice(start, i);
      word.start = start;
      word.end = i;
      tokens.push(word);
    }
    return { tokens, unclosed };
  }

  // ---------- Reconnaissance du shell ----------

  function detectShell(src) {
    const s = src.trim();
    const first = (/^\S+/.exec(s) || [''])[0].toLowerCase();
    if (/^(dir|del|copy|move|erase|rd|rmdir|md|xcopy|robocopy|type)$/.test(first) && /\s\/[a-z?](?=\s|$|:|\/)/i.test(s)) return 'cmd';
    if (/(^|[|;&({=]\s*)[a-z]{2,}-[a-z]{3,}\b/i.test(s) && /(^|[|;&({=]\s*)(get|set|new|remove|copy|move|select|stop|start|where|foreach|out|write|test|import|export|format|sort|invoke|rename|add|clear|measure)-[a-z]+/i.test(s)) return 'powershell';
    if (psByName.has(first) && !bashByName.has(first) && first !== 'rmdir') return 'powershell';
    if (psByName.has(first) && /\s-(recurse|force|path|filter|include|exclude|name|literalpath|destination|whatif|directory|file|id)\b/i.test(s)) return 'powershell';
    return 'bash';
  }

  // ---------- Explication ----------

  const OPERATORS = {
    '|': 'Envoie le résultat à la commande suivante', '|&': 'Envoie le résultat et les erreurs à la commande suivante',
    '&&': 'Puis, seulement si tout s\'est bien passé', '||': 'Sinon, en cas d\'échec',
    ';': 'Puis', ';;': 'Fin du cas', '\n': 'Puis', '&': 'En arrière-plan', '(': 'Début d\'un groupe', ')': 'Fin d\'un groupe',
  };
  const KEYWORDS = new Set(['if', 'then', 'elif', 'else', 'fi', 'while', 'until', 'do', 'done', '{', '}', '!']);
  // Commandes qui en lancent une autre ; `takes` : leurs options suivies d'une valeur.
  const WRAPPERS = {
    sudo: { desc: 'Lance la suite avec les droits d\'administrateur', takes: /^-[ugpCDhRrTt]$/ },
    time: { desc: 'Mesure la durée de la commande', takes: /^-[fo]$/ },
  };
  const DISK_TOOLS = /^(\/(usr\/)?s?bin\/)?(dd|mkfs(\.\w+)?|fdisk|sfdisk|parted|wipefs|shred)$/;
  const COMMON_BASH = [
    { flags: ['--help'], desc: 'Affiche l\'aide de la commande' },
    { flags: ['--version'], desc: 'Affiche la version' },
  ];
  const COMMON_PS = [
    { flags: ['-Verbose', '-vb'], desc: 'Affiche le détail des opérations' },
    { flags: ['-Debug', '-db'], desc: 'Affiche les informations de débogage' },
    { flags: ['-ErrorAction', '-ea'], desc: 'Que faire en cas d\'erreur', value: { label: 'action' } },
    { flags: ['-WarningAction', '-wa'], desc: 'Que faire en cas d\'avertissement', value: { label: 'action' } },
    { flags: ['-ErrorVariable', '-ev'], desc: 'Variable où stocker les erreurs', value: { label: 'variable' } },
    { flags: ['-OutVariable', '-ov'], desc: 'Variable où stocker le résultat', value: { label: 'variable' } },
  ];
  const UNKNOWN_OPTION = 'Option absente de la base';

  function describeValue(option, value) {
    const choice = option.value && option.value.choices && option.value.choices.find(([v]) => v === value);
    return tr(option.desc) + (choice ? tr(' : ') + tr(choice[1]) : '');
  }

  // Répartit les arguments sans option entre les rôles attendus (source, destination…).
  function assignRoles(roles, words) {
    const many = roles.findIndex((r) => r.many);
    return words.map((_, i) => {
      if (many < 0 || i < many) return roles[i];
      const after = roles.length - many - 1;
      const fromEnd = words.length - 1 - i;
      return fromEnd < after && i > many ? roles[roles.length - 1 - fromEnd] : roles[many];
    });
  }

  // Options suivies d'une valeur, placées avant la sous-commande : « git -C dossier status ».
  const COMPOSE = { '-f': 'Fichier compose à utiliser', '--file': 'Fichier compose à utiliser', '-p': 'Nom du projet', '--project-name': 'Nom du projet', '--env-file': 'Fichier de variables' };
  const GLOBALS = {
    git: { '-C': 'Se place d\'abord dans ce dossier', '-c': 'Réglage pour cette commande seulement' },
    docker: { ...COMPOSE, '-H': 'Machine Docker à utiliser', '--context': 'Machine Docker à utiliser' },
    'docker-compose': COMPOSE,
  };

  // Trouve la commande Linux, sous-commande comprise : « apt -y install x » donne « apt install ».
  function lookupBash(name, rest) {
    let key = name.replace(/^\/(usr\/)?(local\/)?s?bin\//, '');
    let best = bashByName.get(key) && { cmd: bashByName.get(key), used: [] };
    const used = [];
    const globals = [];
    const skipped = new Set();
    const known = GLOBALS[key] || {};
    for (let i = 0; i < rest.length && used.length < 3; i++) {
      if (known[rest[i].value] && rest[i + 1] && !(best && best.used.length)) {
        globals.push({ raw: `${rest[i].raw} ${rest[i + 1].raw}`, desc: known[rest[i].value] });
        skipped.add(i).add(i + 1);
        i++;
        continue;
      }
      if (rest[i].value.startsWith('-')) continue;
      key += ` ${rest[i].value}`;
      used.push(i);
      const cmd = bashByName.get(key);
      if (!cmd) continue;
      const bare = (cmd.bareAliases || []).includes(key);
      if (!bare || !rest.slice(i + 1).some((w) => !w.value.startsWith('-'))) best = { cmd, used: [...used] };
    }
    return best && { cmd: best.cmd, globals, sub: best.used.map((i) => rest[i].value), rest: rest.filter((_, i) => !best.used.includes(i) && !skipped.has(i)) };
  }

  function newContext() {
    const opts = new Map();
    const args = new Map();
    const order = [];
    return {
      order,
      has: (k) => opts.has(k),
      allArgs: () => [...args].sort(([a], [b]) => (a < b ? -1 : 1)),
      args: (k) => args.get(k) || [],
      setOpt(option, value) { opts.set(option.flags[0], value); order.push(option.flags[0]); if (value !== undefined) this.addArg(option.flags[0], value); },
      addArg(k, v) { args.set(k, [...(args.get(k) || []), v]); },
    };
  }

  function parseBash(cmd, words, out) {
    const ctx = newContext();
    const items = out.items;
    const positional = [];
    const replaced = new Set();
    const find = (flag) => [...cmd.options, ...COMMON_BASH].find((x) => x.flags.includes(flag));
    let i = 0;

    function add(option, raw, value) {
      items.push({ raw, desc: describeValue(option, value), warn: option.warn });
      if (option.warn) out.warnings.push({ level: 'danger', text: option.warn });
      if (option.replaces) replaced.add(option.replaces);
      ctx.setOpt(option, value);
    }
    function unknown(raw) {
      items.push({ raw, desc: UNKNOWN_OPTION, unknown: true });
      out.complete = false;
    }
    function take(option, raw) { // valeur dans le mot suivant
      const next = words[i + 1];
      if (!next) {
        add(option, raw, '');
        out.pending = option;
        out.warnings.push({ level: 'warn', text: tr`Il manque une valeur après ${raw}.` });
        return;
      }
      i++;
      add(option, `${raw} ${next.raw}`, next.value);
      if (option.value.script) absorb(out, explain(next.value, 'bash'), 'Commande lancée');
    }

    if (cmd.bareFirst && words[0]) {
      const first = (cmd.same && cmd.same[words[0].value]) || words[0].value;
      const table = cmd.bare;
      const known = (c) => (table ? table[c] : find('-' + c));
      if (/^[A-Za-z]+$/.test(first) && [...first].every(known)) {
        if (table) ctx.order.push(first); // forme propre à ps, absente du formulaire
        for (const c of first) {
          if (table) items.push({ raw: c, desc: table[c] });
          else if (find('-' + c).value) take(find('-' + c), c);
          else add(find('-' + c), c);
        }
        i++;
      }
    }

    let onlyArgs = false;
    for (; i < words.length; i++) {
      const w = words[i];
      const v = w.value;
      const exact = !onlyArgs && find(v);
      const roleNow = cmd.args[positional.length];
      if (roleNow && roleNow.remote === 'exec') {
        const inner = words.slice(i);
        const isOption = v.startsWith('-');
        out.inner = inner;
        ctx.addArg(roleNow.name, inner.map((x) => x.raw).join(' '));
        items.push({ raw: inner.map((x) => x.raw).join(' '), desc: isOption ? 'Options transmises au programme du conteneur' : roleNow.label, unknown: isOption });
        if (isOption) out.complete = false;
        else absorb(out, parseCommand(inner, 'bash'), 'Dans le conteneur');
        break;
      }
      if (roleNow && roleNow.remote === 'local' && !exact && !/^-./.test(v)) { // xargs, nohup, watch… : commande lancée ici
        const inner = words.slice(i);
        const command = inner.map((x) => x.raw).join(' ');
        out.inner = inner;
        ctx.addArg(roleNow.name, command);
        items.push({ raw: command, desc: roleNow.label });
        // watch 'df -h' : la commande tient dans un seul mot entre guillemets.
        absorb(out, inner.length === 1 && /\s/.test(v) ? explain(v, 'bash') : parseCommand(inner, 'bash'), 'Commande lancée');
        break;
      }
      if (roleNow && roleNow.remote && !exact && !/^-./.test(v)) {
        items.push({ raw: words.slice(i).map((x) => x.raw).join(' '), desc: roleNow.label });
        out.inner = words.slice(i);
        const command = out.inner.map((x) => x.value).join(' ');
        ctx.addArg(roleNow.name, command);
        absorb(out, explain(command, 'bash'), 'Sur l\'autre machine');
        break;
      }
      if (cmd.runs && !exact && bashByName.has(v)) { // timeout 5 ls -l
        out.inner = words.slice(i);
        absorb(out, parseCommand(out.inner, 'bash'), 'Commande lancée');
        break;
      }
      if (!onlyArgs && !exact && cmd.number && /^-\d+$/.test(v)) {
        add(find(cmd.number), w.raw, v.slice(1));
        continue;
      }
      if (onlyArgs || (!exact && (!/^-./.test(v) || (cmd.positional && cmd.positional.test(v))))) {
        const item = { raw: w.raw };
        items.push(item);
        positional.push({ item, value: v });
      } else if (v === '--') {
        items.push({ raw: '--', desc: 'Fin des options : la suite est prise telle quelle' });
        onlyArgs = true;
        ctx.order.push('--');
      } else if (exact) {
        if (exact.value && exact.value.command) {
          let stop = i + 1;
          while (stop < words.length && words[stop].value !== ';' && !(words[stop].value === '+' && words[stop - 1].value === '{}')) stop++;
          add(exact, v);
          if (stop >= words.length) out.inner = words.slice(i + 1);
          const inner = parseCommand(words.slice(i + 1, stop), 'bash');
          absorb(out, inner, 'Commande lancée sur chaque résultat');
          if (words[stop]) items.push({ raw: words[stop].raw, desc: 'Fin de la commande à lancer' });
          i = stop;
        } else if (exact.value && !exact.value.optional) take(exact, v);
        else add(exact, w.raw);
      } else if (v.startsWith('--')) {
        const eq = v.indexOf('=');
        const option = eq > 0 && find(v.slice(0, eq));
        if (option && (option.value || option.attached)) add(option, w.raw, v.slice(eq + 1));
        else unknown(w.raw);
      } else if (cmd.exact) { // pas d'options groupées, mais une valeur collée reste possible : 7z x a.7z -ophotos
        const option = find(v.slice(0, 2));
        if (option && option.attached) add(option, w.raw, v.slice(2));
        else unknown(w.raw);
      } else { // options courtes groupées : -xzf
        for (let j = 1; j < v.length; j++) {
          const flag = '-' + v[j];
          const option = find(flag);
          if (!option) { unknown(flag); continue; }
          if (option.attached && v[j + 1]) { add(option, `-${v.slice(j)}`, v.slice(j + 1)); break; }
          if (!option.value || option.value.optional) { add(option, flag); continue; }
          const rest = v.slice(j + 1);
          if (rest) add(option, `${flag} ${rest}`, rest);
          else take(option, flag);
          break;
        }
      }
    }

    const roles = cmd.args.filter((a) => !replaced.has(a.name));
    assignRoles(roles, positional).forEach((role, k) => {
      const { item, value } = positional[k];
      if (!role) { item.desc = 'Argument en trop ?'; item.unknown = true; out.complete = false; return; }
      const detail = role.describe && role.describe(value);
      item.desc = tr(role.label) + (detail ? tr(' : ') + tr(detail) : '');
      ctx.addArg(role.name, value);
      const script = role.script && /^[^=]+=(.+)$/s.exec(value);
      if (script) absorb(out, explain(script[1], 'bash'), 'Commande du raccourci');
    });
    ctx.next = assignRoles(roles, [...positional, null]).pop();
    return ctx;
  }

  function parsePowerShell(cmd, words, out) {
    const ctx = newContext();
    const asOption = (a) => ({ flags: [a.flag], desc: a.label, value: { label: a.label }, arg: a.name });
    const params = [...cmd.options, ...cmd.args.map(asOption), ...COMMON_PS];
    const bound = new Set();
    const positional = [];

    function find(name) {
      const n = name.toLowerCase();
      const exact = params.find((p) => p.flags.some((f) => f.toLowerCase() === n));
      if (exact) return [exact];
      return params.filter((p) => p.flags[0].toLowerCase().startsWith(n));
    }
    function bind(p, raw, value) {
      out.items.push({ raw, desc: describeValue(p, value), warn: p.warn });
      if (p.warn) out.warnings.push({ level: 'danger', text: p.warn });
      bound.add(p.arg || p.flags[0]);
      if (p.replaces) bound.add(p.replaces);
      if (p.arg) value.split(',').forEach((v) => ctx.addArg(p.arg, v));
      else ctx.setOpt(p, value);
    }

    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      const m = !/^["']/.test(w.raw) && /^(-[A-Za-z]\w*)(?::(.*))?$/.exec(w.value);
      if (!m) {
        const item = { raw: w.raw };
        out.items.push(item);
        positional.push({ item, value: w.value });
        continue;
      }
      const found = find(m[1]);
      if (found.length !== 1) {
        out.items.push({ raw: w.raw, unknown: true, desc: found.length ? `Abréviation ambiguë : ${found.map((p) => p.flags[0]).join(' ou ')}` : UNKNOWN_OPTION });
        out.complete = false;
      } else if (!found[0].value) {
        if (/^\$false$/i.test(m[2] || '')) out.items.push({ raw: w.raw, desc: `Désactivé : ${found[0].desc}` });
        else bind(found[0], w.raw);
      } else if (m[2]) bind(found[0], w.raw, m[2]);
      else if (words[i + 1]) { i++; bind(found[0], `${w.raw} ${words[i].raw}`, words[i].value); }
      else { bind(found[0], w.raw, ''); out.warnings.push({ level: 'warn', text: tr`Il manque une valeur après ${w.raw}.` }); }
    }

    const free = cmd.positional.filter((k) => !bound.has(k));
    positional.forEach(({ item, value }, k) => {
      const arg = cmd.args.find((a) => a.name === free[k]);
      const option = cmd.options.find((x) => x.flags[0] === free[k]);
      if (arg) { item.desc = arg.label; value.split(',').forEach((v) => ctx.addArg(arg.name, v)); }
      else if (option) { item.desc = option.desc; ctx.setOpt(option, value); }
      else { item.desc = 'Argument en trop ?'; item.unknown = true; out.complete = false; }
    });
    return ctx;
  }

  // Rattache une commande imbriquée et fait remonter ses avertissements.
  function absorb(out, inner, label) {
    out.nested.push({ label, parts: inner.parts || [inner] });
    out.warnings.push(...inner.warnings);
    if (!inner.complete) out.complete = false;
  }

  // Passe les variables, mots de script et commandes comme sudo ; renvoie la position de la vraie commande.
  function readPrefix(words, items) {
    let i = 0;
    for (; i < words.length; i++) {
      const { raw, value } = words[i];
      const wrapper = WRAPPERS[value];
      if (/^[A-Za-z_]\w*\+?=/.test(raw)) items.push({ raw, desc: 'Définit une variable' });
      else if (KEYWORDS.has(raw)) items.push({ raw, desc: 'Structure de script' });
      else if (wrapper) {
        items.push({ raw, desc: wrapper.desc });
        while (words[i + 1] && /^-./.test(words[i + 1].value)) {
          i++;
          const withValue = wrapper.takes.test(words[i].value) && words[i + 1];
          items.push({ raw: words[i].raw + (withValue ? ` ${words[i + 1].raw}` : ''), desc: tr`Option de ${value}` });
          if (withValue) i++;
        }
      } else break;
    }
    return i;
  }

  function parseCommand(words, shell) {
    const out = { type: 'command', name: '', summary: '', known: true, complete: true, items: [], nested: [], warnings: [] };
    for (const w of words) for (const sub of w.subs) absorb(out, explain(sub, shell), 'Commande imbriquée');

    let i = 0;
    if (shell === 'bash') i = readPrefix(words, out.items);
    else if (words[1] && words[0].value.startsWith('$') && words[1].value === '=') {
      out.items.push({ raw: `${words[0].raw} =`, desc: 'Stocke le résultat dans une variable' });
      i = 2;
    }
    if (i >= words.length) { out.summary = out.items.map((x) => x.desc)[0] || ''; return out; }

    const head = words[i];
    const rest = words.slice(i + 1);
    out.name = head.value;
    const found = shell === 'bash' && lookupBash(head.value, rest);
    const cmd = shell === 'bash' ? found && found.cmd : psByName.get(head.value.toLowerCase());
    if (shell === 'bash' && DISK_TOOLS.test(head.value) && !(/fdisk$/.test(head.value) && rest.some((w) => /^(-l|--list)$/.test(w.value)))) out.warnings.push({ level: 'danger', text: tr`${head.value} peut effacer un disque entier.` });
    if (shell === 'bash' && (!cmd || cmd.fromManual)) {
      // Commande mal connue : une commande dangereuse peut se trouver dans ses arguments.
      rest.forEach((w, k) => {
        const inner = bashByName.get(w.value);
        if (inner && !inner.fromManual) out.warnings.push(...parseCommand(rest.slice(k), 'bash').warnings.filter((x) => x.level === 'danger'));
      });
    }
    if (!cmd) {
      const expression = shell === 'powershell' && !/^[A-Za-z]/.test(head.value);
      out.known = false;
      out.complete = false;
      if (shell === 'bash') {
        const name = head.value.split('/').pop();
        const sub = rest.find((w) => !w.value.startsWith('-'));
        out.manual = { pages: [...(sub ? [{ page: `${name}-${sub.value}`, key: `${name} ${sub.value}` }] : []), { page: name, key: name }] };
      }
      out.summary = expression ? 'Expression PowerShell, non détaillée.' : 'Commande absente de la base.';
      if (expression) out.name = words.slice(i).map((w) => w.raw).join(' ');
      else if (rest.length) out.items.push({ raw: rest.map((w) => w.raw).join(' '), desc: 'Non analysé', unknown: true });
      return out;
    }
    out.summary = cmd.summary;
    if (found) out.items.push(...found.globals);
    if (head.value.toLowerCase() !== cmd.name.toLowerCase() && shell === 'powershell') out.alias = cmd.name;
    const ctx = (shell === 'bash' ? parseBash : parsePowerShell)(cmd, found ? found.rest : rest, out);
    if (found && found.sub.length) out.name = [head.value, ...found.sub].join(' ');
    if (cmd.check) out.warnings.push(...cmd.check(ctx));
    if (cmd.fromManual) out.warnings.push({ level: 'warn', text: 'Explication tirée du manuel : bash-help ne vérifie pas les risques de cette commande.' });
    if (shell === 'bash' && out.items.some((x) => x.desc === UNKNOWN_OPTION)) {
      out.manual = { cmd, pages: (cmd.man || cmd.name.split(' ')[0]).split(' ').map((page) => ({ page })) };
    }
    out.parsed = { cmd, ctx, words, head: i, globals: found ? found.globals : [] };
    return out;
  }

  // ---------- Lignes crontab ----------

  const CRON_FIELD = '[\\d*][\\d*/,-]*|(?:[a-z]{3})(?:[-,][a-z]{3})*';
  const CRON_LINE = new RegExp(`^\\s*(@(?:reboot|hourly|daily|midnight|weekly|monthly|yearly|annually)|(?:(?:${CRON_FIELD})\\s+){4}(?:${CRON_FIELD}))\\s+(\\S.*)$`, 'i');
  const CRON_SHORT = {
    '@reboot': 'À chaque démarrage de la machine', '@hourly': 'Toutes les heures', '@daily': 'Tous les jours à minuit', '@midnight': 'Tous les jours à minuit',
    '@weekly': 'Tous les dimanches à minuit', '@monthly': 'Le 1 de chaque mois à minuit', '@yearly': 'Le 1 janvier à minuit', '@annually': 'Le 1 janvier à minuit',
  };
  const CRON_LIMITS = [[0, 59], [0, 23], [1, 31], [1, 12], [0, 7]];
  const CRON_NAMES = [null, null, null, 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' '), 'sun mon tue wed thu fri sat'.split(' ')];

  function describeCron(schedule) {
    if (schedule[0] === '@') return CRON_SHORT[schedule.toLowerCase()];
    const fields = schedule.split(/\s+/).map((f, i) => f.toLowerCase().replace(/[a-z]{3}/g, (n) => {
      const k = CRON_NAMES[i] ? CRON_NAMES[i].indexOf(n) : -1;
      return k < 0 ? 'x' : String(i === 3 ? k + 1 : k);
    }));
    const valid = fields.every((f, i) => f.split(',').every((p) => /^(\*|\d+(-\d+)?)(\/[1-9]\d*)?$/.test(p)
      && p.split('/')[0].split('-').every((n) => n === '*' || (+n >= CRON_LIMITS[i][0] && +n <= CRON_LIMITS[i][1]))));
    if (!valid) return null;
    const [min, hour, dom, month, dow] = fields;
    const isNumber = (f) => /^\d+$/.test(f);
    const words = (f, name, every, to = tr(' à ')) => f.split(',').map((p) => {
      const [range, step] = p.split('/');
      const text = range === '*' ? '' : range.split('-').map(name).join(to);
      return step ? `${tr(every)} ${step}${text && ` (${text})`}` : text;
    }).join(', ');

    let time;
    if (/^\d+(,\d+)*$/.test(hour) && isNumber(min)) time = tr`à ${hour.split(',').map((x) => tr`${+x} h ${min.padStart(2, '0')}`).join(', ')}`;
    else {
      const m = min === '*' ? tr('chaque minute') : /^\*\/\d+$/.test(min) ? tr`toutes les ${min.slice(2)} minutes` : tr`à la minute ${words(min, String, 'une sur')}`;
      const h = hour === '*' ? (min.includes('*') ? '' : tr(' de chaque heure')) : /^\*\/\d+$/.test(hour) ? tr`, toutes les ${hour.slice(2)} heures` : tr`, heures : ${words(hour, String, 'une sur')}`;
      time = m + h;
    }
    const days = [];
    const isRange = (f) => /^\d+-\d+$/.test(f);
    if (dom !== '*') {
      const text = words(dom, String, 'un sur', tr(' au '));
      days.push(/^\*\/\d+$/.test(dom) ? tr`un jour sur ${dom.slice(2)}` : isRange(dom) ? tr`du ${text} du mois` : tr`le ${text} du mois`);
    }
    if (dow !== '*') {
      const text = words(dow, (n) => tr(cronNames.DAYS[n]), 'un sur', tr(' au '));
      days.push(isRange(dow) ? tr`du ${text}` : tr`le ${text}`);
    }
    // Quand les deux jours sont précisés, cron lance la tâche si l'un OU l'autre correspond.
    const when = days.join(tr(' ou ')) || tr('tous les jours');
    const text = `${when}${month === '*' ? '' : tr`, en ${words(month, (n) => tr(cronNames.MONTHS[n - 1]), 'un mois sur')}`}, ${time}`;
    return text[0].toUpperCase() + text.slice(1);
  }

  function explainCron(src) {
    const lines = src.split('\n').filter((l) => l.trim() && !l.trim().startsWith('#')).map((l) => CRON_LINE.exec(l));
    if (!lines.length || lines.includes(null)) return null;
    const result = { shell: 'bash', parts: [], warnings: [], complete: true };
    for (const [, schedule, command] of lines) {
      const summary = describeCron(schedule);
      const part = { type: 'command', name: schedule, summary: summary || 'Horaire impossible : vérifiez les cinq valeurs.', known: true, complete: Boolean(summary), items: [], nested: [], warnings: [] };
      if (lines.length === 1) part.cron = { schedule, command };
      if (!summary) part.warnings.push({ level: 'danger', text: 'Cet horaire n\'est pas valable : la tâche ne sera pas lancée.' });
      if (/(^|[^\\])%/.test(command)) part.warnings.push({ level: 'warn', text: 'Dans crontab, « % » doit s\'écrire « \\% », sinon la commande est coupée.' });
      absorb(part, explain(command.replace(/\\%/g, '%'), 'bash'), 'Commande lancée');
      result.parts.push(part);
      result.warnings.push(...part.warnings);
      if (!part.complete) result.complete = false;
    }
    return result;
  }

  function explain(src, shell = 'auto') {
    const cron = shell !== 'powershell' && explainCron(src);
    if (cron) return cron;
    const used = shell === 'auto' ? detectShell(src) : shell;
    const result = { shell: used, parts: [], warnings: [], complete: true };
    if (used === 'cmd') {
      result.complete = false;
      result.warnings.push({ level: 'warn', text: 'Cette commande utilise la syntaxe CMD, pas encore prise en charge.' });
      return result;
    }
    const { tokens, unclosed } = tokenize(src, used);
    if (unclosed) {
      result.complete = false;
      result.warnings.push({ level: 'warn', text: 'Un guillemet ou une parenthèse n\'est pas fermé.' });
    }
    let words = [];
    let redirs = [];
    function flush() {
      if (!words.length && !redirs.length) return;
      const part = parseCommand(words, used);
      part.items.push(...redirs);
      result.parts.push(part);
      result.warnings.push(...part.warnings);
      if (!part.complete) result.complete = false;
      words = [];
      redirs = [];
    }
    for (let i = 0; i < tokens.length; i++) {
      const t = tokens[i];
      if (t.type === 'word') words.push(t);
      else if (t.type === 'op') {
        if (t.raw === '&' && used === 'powershell' && !words.length) continue; // opérateur d'appel
        flush();
        if (t.raw !== '\n' || (result.parts.length && i < tokens.length - 1)) result.parts.push({ type: 'op', raw: t.raw, desc: OPERATORS[t.raw] });
      } else if (/&[\d-]$/.test(t.raw)) {
        redirs.push({ raw: t.raw, desc: 'Redirige une sortie vers une autre (souvent les erreurs)', start: t.start });
      } else if (/<<-?$/.test(t.raw) && !t.raw.endsWith('<<<')) {
        redirs.push({ raw: t.raw, desc: 'Texte intégré à la commande, non analysé', unknown: true });
        result.complete = false;
        break;
      } else {
        const target = tokens[i + 1] && tokens[i + 1].type === 'word' ? tokens[++i] : null;
        const file = target ? target.value : '';
        const errors = /^2/.test(t.raw) ? tr('les erreurs') : tr('le résultat');
        let desc = tr`Écrit ${errors} dans ce fichier, en remplaçant son contenu`;
        if (t.raw.includes('<')) desc = 'Lit les données depuis cette source';
        else if (/^(\/dev\/null|\$null)$/i.test(file)) desc = tr`Ignore ${errors}`;
        else if (t.raw.endsWith('>>')) desc = tr`Ajoute ${errors} à la fin de ce fichier`;
        else if (/^\/dev\/(sd|nvme|hd|vd|mmcblk)/.test(file)) result.warnings.push({ level: 'danger', text: tr`Écrit directement sur le disque ${file} : ses données seront détruites.` });
        if (/^1?>\|?$/.test(t.raw) && /(^|\/)\.(bashrc|profile|bash_profile|bash_aliases|zshrc)$/.test(file)) result.warnings.push({ level: 'danger', text: tr`Efface tout le contenu de ${file}. Pour ajouter une ligne, utilisez « >> ».` });
        redirs.push({ raw: `${t.raw} ${target ? target.raw : ''}`.trim(), desc, start: t.start });
        if (target) {
          for (const sub of target.subs) {
            const inner = explain(sub, used);
            result.warnings.push(...inner.warnings);
            result.parts.push(...inner.parts);
            if (!inner.complete) result.complete = false;
          }
        }
      }
    }
    flush();
    result.parts.forEach((p, i) => {
      const before = result.parts[i - 2];
      if (/^(ba|z|da)?sh$/.test(p.name) && before && /^(curl|wget)$/.test(before.name) && result.parts[i - 1].raw.startsWith('|')) {
        result.warnings.push({ level: 'danger', text: 'Exécute directement un script téléchargé, sans que vous puissiez le lire avant.' });
      }
    });
    const seen = new Set();
    result.warnings = result.warnings.filter((w) => !seen.has(w.text) && seen.add(w.text));
    return result;
  }

  // ---------- Manuels installés (application seulement) ----------

  // Manuels qui permettraient de compléter cette explication.
  function missingManuals(result) {
    const list = [];
    const visit = (part) => {
      if (part.manual) list.push(part.manual);
      (part.nested || []).forEach((n) => n.parts.forEach(visit));
    };
    result.parts.forEach(visit);
    return list;
  }

  // Ajoute à la base ce que dit un manuel. Renvoie false s'il n'apporte rien.
  function learn(request, page, text) {
    const { summary, options, runs } = parseManual(text);
    options.forEach((x) => { x.manual = true; x.explainOnly = true; });
    const { cmd } = request;
    if (cmd) {
      const known = new Set(cmd.options.flatMap((x) => x.flags));
      const fresh = options.map((x) => ({ ...x, flags: x.flags.filter((f) => !known.has(f)) })).filter((x) => x.flags.length);
      cmd.options = [...cmd.options, ...fresh];
      return fresh.length > 0;
    }
    if (!summary && !options.length) return false;
    const { key } = request.pages.find((x) => x.page === page);
    const long = options.filter((x) => x.flags.some((f) => /^-\w{2,}/.test(f))).length;
    bashByName.set(key, {
      shell: 'bash', name: key, summary, keywords: '', category: '', options, runs, fromManual: true,
      exact: long > options.length / 3, // options comme « -resize », jamais groupées
      args: [{ name: 'args', label: 'Argument', many: true }],
    });
    return true;
  }

  // ---------- Construction ----------

  function quote(value, shell, glob) {
    if (shell === 'powershell') return /^[\w.\\/:*?~][\w.\\/:*?~-]*$/.test(value) ? value : `'${value.replace(/'/g, "''")}'`;
    if (/^[\w.,\/:=@%+-]+$/.test(value) || value === '~' || /^[\w.\/-]+~\d*$/.test(value)) return value;
    if (value.startsWith('~/')) return value.length > 2 ? `~/${quote(value.slice(2), shell, glob)}` : value;
    if (glob && /[*?]/.test(value)) return value.replace(/[^\w.,\/:=@%+*?[\]-]/g, '\\$&');
    return `'${value.replace(/'/g, "'\\''")}'`;
  }

  // values : { '-r': true, '--include': '*.py', files: ['a', 'b'] }
  function build(cmd, values) {
    const ps = cmd.shell === 'powershell';
    const get = (k) => {
      const v = values[k];
      return Array.isArray(v) ? v.filter((x) => x.trim()) : typeof v === 'string' ? v.trim() : v;
    };
    const filled = (k) => { const v = get(k); return Array.isArray(v) ? v.length > 0 : Boolean(v); };
    if (cmd.format) return { text: cmd.format(get), missing: cmd.args.filter((a) => a.required && !filled(a.name)).map((a) => tr(a.label).toLowerCase()) };
    // Une valeur reprise d'une commande existante garde son écriture d'origine ("$HOME/x").
    const write = (v, glob, expand) => (values.raws && values.raws.get(v))
      || (expand && /\$[\w{]/.test(v) ? `"${v.replace(/[\\"`]/g, '\\$&').replace(/(^|:)~(?=\/|:|$)/g, '$1$HOME')}"` : quote(v, cmd.shell, glob));
    // nom=valeur : seule la valeur est entre guillemets, comme on l'écrit à la main.
    const assign = (v, expand) => {
      const m = /^([\w.-]+=)(.+)$/s.exec(v);
      return m && !(values.raws && values.raws.has(v)) ? m[1] + write(m[2], false, expand) : write(v);
    };
    const replaced = new Set(cmd.options.filter((x) => x.replaces && filled(x.flags[0])).map((x) => x.replaces));
    const missing = [];
    let short = '';
    let last = '';
    const options = [];
    const tail = [];
    let before = '';
    let keep = false;
    const sudo = values.sudo ? 'sudo ' : '';
    for (const option of cmd.options) {
      const flag = option.flags[0];
      if (!filled(flag)) continue;
      if (option.persist) { keep = true; continue; }
      if (option.before) { before = `${sudo}${option.before} && `; continue; }
      if (option.tail) { tail.push(`${flag} ${write(get(flag))}`); continue; }
      if (!option.value || get(flag) === true) {
        if (!ps && !cmd.exact && /^-\w$/.test(flag)) short += flag[1];
        else options.push(flag);
        continue;
      }
      for (const v of [].concat(get(flag)).map((x) => write(x))) {
        if (cmd.mergeLast === flag) last = v;
        else options.push(flag.startsWith('--') ? `${flag}=${v}` : `${flag} ${v}`);
      }
    }
    if (last) options.unshift(`-${short}${cmd.mergeLast[1]} ${last}`);
    else if (short) options.unshift(`-${short}`);

    const args = [];
    let dashed = false;
    for (const arg of cmd.args) {
      if (replaced.has(arg.name)) continue;
      if (!filled(arg.name)) { if (arg.required) missing.push(tr(arg.label).toLowerCase()); continue; }
      const list = [].concat(get(arg.name));
      if (list.some((v) => /^-./.test(v) && !(cmd.positional instanceof RegExp && cmd.positional.test(v)))) dashed = true;
      const text = list.map((v) => (arg.raw ? v : arg.assign ? assign(v, arg.expand) : write(v, arg.glob))).join(ps ? ', ' : ' ');
      args.push(ps ? `${arg.flag} ${text}` : text);
    }
    if (dashed && !ps && !cmd.exact && !cmd.noDash) args.unshift('--');
    for (const need of cmd.needs || []) {
      if ((!need.when || filled(need.when)) && !need.any.some(filled)) missing.push(tr(need.msg));
    }
    const [main, ...sub] = cmd.name.split(' ');
    const body = cmd.preSub ? [...options, ...sub, ...args]
      : cmd.argsFirst || ps ? [...sub, ...args, ...options] : [...sub, ...options, ...args];
    const text = before + sudo + [main, ...body, ...tail].join(' ');
    if (!keep) return { text, missing };
    const line = text.includes("'") && !/["$`\\!]/.test(text) ? `"${text}"` : quote(text, 'bash');
    return { text: `${text} && echo ${line} >> ~/.bashrc`, missing };
  }

  // ---------- Modification d'une commande existante ----------

  // Renvoie { start, end, cmd, values } pour ouvrir `part` dans le formulaire, ou null si le
  // formulaire ne peut pas la représenter exactement.
  function edit(src, part) {
    if (part.cron) {
      const cmd = commands.find((c) => c.format);
      const [minute, heure, jour, mois, semaine] = part.cron.schedule.split(/\s+/);
      const values = { minute, heure, jour, mois: mois === '*' ? '' : mois, semaine: semaine === '*' ? '' : semaine, command: part.cron.command };
      const same = semaine && build(cmd, values).text === `${part.cron.schedule.replace(/\s+/g, ' ')} ${part.cron.command.trim()}`;
      return same ? { start: 0, end: src.length, cmd, values } : null;
    }
    const p = part.parsed;
    if (!p || p.globals.length || part.items.some((x) => x.unknown)) return null;
    const { cmd, ctx, words, head } = p;
    if (cmd.fromManual || cmd.options.some((x) => x.manual && ctx.has(x.flags[0]))) return null;
    if (cmd.shell !== 'bash' || (cmd.canEdit && !cmd.canEdit(ctx))) return null;
    const sudo = head > 0 && words[head - 1].value === 'sudo';
    const start = words[sudo ? head - 1 : head].start;
    const end = words[words.length - 1].end;
    if (part.items.some((x) => x.start < end)) return null; // redirection au milieu de la commande

    const values = { sudo, raws: new Map(words.map((w) => [w.value, w.raw])) };
    for (const flag of new Set(ctx.order)) {
      if (!cmd.options.some((x) => x.flags[0] === flag)) return null;
      const list = ctx.args(flag);
      values[flag] = list.length > 1 ? list : list.length ? list[0] : true;
    }
    for (const a of cmd.args) {
      const list = ctx.args(a.name);
      if (list.length && !(a.name in values)) values[a.name] = a.many ? list : list[0];
    }

    const { tokens } = tokenize(build(cmd, { ...values, sudo: false }).text, 'bash');
    if (tokens.some((t) => t.type !== 'word')) return null;
    const again = parseCommand(tokens, 'bash').parsed;
    const summary = (x) => JSON.stringify([cmd.ordered ? x.order : [...x.order].sort(), x.allArgs()]);
    const kept = words.slice(head).every((w) => !/[$`]/.test(w.raw) || tokens.some((t) => t.raw === w.raw));
    return again && again.cmd === cmd && kept && summary(again.ctx) === summary(ctx) ? { start, end, cmd, values } : null;
  }

  // ---------- Aide pendant la frappe ----------

  const plain = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const visible = commands.filter((c) => c.shell === 'bash' && !c.explainOnly); // PowerShell est en pause

  function matches(query, ...texts) {
    const text = plain(texts.map((x) => tr(x)).join(' '));
    // Les deux mots se valent.
    const all = text + (text.includes('dossier') ? ' repertoire' : '') + (text.includes('folder') ? ' directory' : '');
    return plain(query).split(/\s+/).filter(Boolean).every((t) => all.includes(t));
  }
  const search = (query) => visible.filter((c) => matches(query, c.name, ...(c.aliases || []), c.summary, c.keywords, c.category));

  function suggestCommands(cur) {
    if (!cur) return { hint: '', items: [] };
    const items = new Map();
    for (const c of visible) {
      const name = c.name.split(' ')[0];
      if (c.format || !name.startsWith(cur)) continue;
      if (c.name === name || !items.has(name)) items.set(name, { text: name, desc: c.name === name ? c.summary : c.category });
    }
    if (items.size) return { hint: '', items: [...items.values()] };
    const found = cur.length < 3 ? [] : search(cur).filter((c) => !c.format); // « décompresser » propose tar
    return { hint: '', items: found.map((c) => ({ text: c.name, desc: c.summary })) };
  }

  function suggest(words, cur) {
    const at = readPrefix(words, []);
    if (!words[at]) return suggestCommands(cur);
    const rest = words.slice(at + 1);
    const typed = `${[words[at], ...rest.filter((w) => !w.value.startsWith('-'))].map((w) => w.value).join(' ')} `;
    const subs = visible.filter((c) => c.name.startsWith(typed + cur)).map((c) => ({ text: c.name.slice(typed.length), desc: c.summary }));
    const found = lookupBash(words[at].value, rest);
    if (!found) return { hint: '', items: subs };

    const { cmd } = found;
    const out = { items: [], nested: [], warnings: [], complete: true };
    const ctx = parseBash(cmd, found.rest, out);
    if (out.inner) return suggest(out.inner, cur);
    const example = (x) => (x.placeholder ? tr` (ex. ${tr(x.placeholder)})` : '');
    const values = (x) => [...(x.choices || []), ...(x.suggestions || [])].filter(([v]) => v.startsWith(cur)).map(([text, desc]) => ({ text, desc }));
    if (out.pending) return { hint: tr(out.pending.desc) + example(out.pending.value), items: values(out.pending.value) };

    const { next } = ctx;
    const hint = next && cur[0] !== '-' ? tr(next.label) + example(next) : '';
    if (next && next.remote && cur && cur[0] !== '-') return { ...suggestCommands(cur), hint };
    const items = [...subs, ...(next ? values(next) : [])];
    if (ctx.order.includes('--')) return { hint, items };

    const usedGroups = new Set(cmd.options.filter((x) => ctx.has(x.flags[0]) && x.group).map((x) => x.group));
    const free = cmd.options
      .filter((x) => !x.before && !x.tail && !x.persist && !x.flags[0].includes(' ') && (x.value || !ctx.has(x.flags[0])) && !usedGroups.has(x.group))
      .sort((a, b) => Boolean(a.explainOnly) - Boolean(b.explainOnly));
    const item = (text, x) => ({ text, desc: x.desc, danger: Boolean(x.warn) });
    for (const x of free) {
      const flag = x.flags.find((f) => f.startsWith(cur));
      if (flag) items.push(item(flag, x));
    }
    // Options groupées : après « -x », propose « -xz ».
    const group = !cmd.exact && /^-\w+$/.test(cur) ? [...cur.slice(1)].map((l) => cmd.options.find((x) => x.flags.includes(`-${l}`))) : [];
    if (group.length && group.every(Boolean)) {
      const last = group[group.length - 1];
      if (last.value && !last.value.optional) return { hint: tr`Ensuite : ${tr(last.desc).toLowerCase()}` + example(last.value), items };
      for (const x of free) {
        const letter = x.flags.find((f) => /^-\w$/.test(f));
        if (letter && !group.includes(x) && !group.some((g) => g.group && g.group === x.group)) items.push(item(cur + letter[1], x));
      }
    }
    return { hint, items };
  }

  // Suggestions à l'endroit du curseur : { start, end, hint, items: [{ text, desc, danger }] } ou null.
  function complete(src, cursor = src.length) {
    const text = src.slice(0, cursor);
    const { tokens, unclosed } = tokenize(text, 'bash');
    if (unclosed) return null;
    let words = [];
    let file = false; // le prochain mot est le fichier d'une redirection
    let current = null;
    for (const t of tokens) {
      const atEnd = t.type === 'word' && t.end === text.length;
      if (t.type === 'redir') file = !/&[\d-]$/.test(t.raw);
      else if (t.type === 'op') { words = []; file = false; }
      else if (file) { if (atEnd) return null; file = false; }
      else if (atEnd) current = t;
      else words.push(t);
    }
    if (file || (current && (current.quoted || /[$`\\]/.test(current.raw)))) return null;
    const result = suggest(words, current ? current.value : '');
    return result.hint || result.items.length ? { start: current ? current.start : cursor, end: cursor, ...result } : null;
  }

  // ---------- Favoris : « ssh marie@{{serveur}} » ----------

  // Un champ commence par une lettre ; {{.Names}} et {{json .}} restent à Docker.
  const FIELD = /\{\{\s*(\p{L}[\p{L}\p{N}_ '-]*?)\s*\}\}/gu;
  const fields = (template) => [...new Set([...template.matchAll(FIELD)].map((m) => m[1]))];

  // Remplit les champs en protégeant chaque valeur selon les guillemets qui l'entourent.
  function fill(template, values) {
    let out = '';
    let at = 0;
    let quoteChar = '';
    for (const m of template.matchAll(FIELD)) {
      for (; at < m.index; at++) {
        const ch = template[at];
        if (ch === '\\' && quoteChar !== "'") { out += ch + (template[at + 1] || ''); at++; continue; }
        if (quoteChar ? ch === quoteChar : ch === '"' || ch === "'") quoteChar = quoteChar ? '' : ch;
        out += ch;
      }
      const value = (values[m[1]] || '').trim();
      if (!value) out += m[0];
      else if (quoteChar === "'") out += value.replace(/'/g, "'\\''");
      else if (quoteChar === '"') out += value.replace(/[\\"$`]/g, '\\$&');
      else out += quote(value, 'bash', true);
      at = m.index + m[0].length;
    }
    return out + template.slice(at);
  }

  const api = { commands, tokenize, detectShell, explain, build, edit, search, complete, fields, fill, matches, missingManuals, learn };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BashHelp = api;
})(globalThis);
