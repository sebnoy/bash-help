// Interface. Tout le texte passe par des nœuds texte, jamais par innerHTML.
(function () {
  const { explain, build, edit, search, complete, fields, fill, matches, missingManuals, learn } = globalThis.BashHelp;
  const { recipes } = globalThis.BashHelpRecipes;
  const { tr, lang } = globalThis.BashHelpI18n;
  const { categories } = globalThis.BashHelpData;
  const $ = (id) => document.getElementById(id);
  // Sous Windows : ni manuels « man », ni lecture de la sélection, ni clic du milieu.
  const windows = /Windows/.test(navigator.userAgent);
  const linuxApp = Boolean(globalThis.__TAURI__) && !windows;

  // Les textes sont traduits, sauf le code. Un texte de l'utilisateur passe par raw().
  const raw = (text) => document.createTextNode(text);
  function h(tag, props = {}, ...children) {
    const el = Object.assign(document.createElement(tag), props);
    if (props.placeholder) el.placeholder = tr(props.placeholder);
    const keep = tag === 'code' || tag === 'dt' || tag === 'h3';
    el.append(...children.flat().filter((c) => c !== null && c !== undefined).map((c) => (keep || typeof c !== 'string' ? c : tr(c))));
    return el;
  }
  const notice = (w) => h('div', { className: `notice ${w.level}` }, w.text);

  function copyButton(getText, element) {
    const button = h('button', { type: 'button', className: 'copy' }, 'Copier');
    button.onclick = async () => {
      try {
        await navigator.clipboard.writeText(getText());
        button.textContent = tr('Copié');
      } catch {
        if (element.select) element.select();
        else getSelection().selectAllChildren(element);
        button.textContent = 'Ctrl+C';
      }
      setTimeout(() => { button.textContent = tr('Copier'); }, 1500);
    };
    return button;
  }

  // ---------- Onglets ----------

  function show(mode) {
    for (const m of ['build', 'explain', 'favorites', 'help']) {
      $(m).hidden = m !== mode;
      $(`tab-${m}`).setAttribute('aria-pressed', String(m === mode));
    }
  }
  $('tab-build').onclick = () => show('build');
  $('tab-explain').onclick = () => { show('explain'); $('source').focus(); };

  const saveButton = (getText) => h('button', { type: 'button', className: 'save', onclick: () => { show('favorites'); editFavorite({ name: '', command: getText() }); } }, 'Enregistrer');

  // ---------- Construire ----------

  function renderList() {
    const query = $('search').value.trim();
    const found = search(query);
    const goals = recipes.filter((r) => matches(query, r.name, r.keywords, 'recettes'));
    const recipeList = goals.length ? [h('details', { open: query !== '' },
      h('summary', {}, 'Recettes', h('span', { className: 'hint' }, String(goals.length))),
      goals.map((r) => h('button', { type: 'button', className: 'command recipe', onclick: () => openRecipe(r) }, r.name)))] : [];
    const content = categories.flatMap((title) => {
      const list = found.filter((c) => c.category === title);
      return list.length ? [h('details', { open: query !== '' },
        h('summary', {}, title, h('span', { className: 'hint' }, String(list.length))),
        list.map((c) => h('button', { type: 'button', className: 'command', onclick: () => openForm(c) }, h('code', {}, c.format ? tr(c.name) : c.name), h('span', {}, c.summary))))] : [];
    });
    content.unshift(...recipeList);
    $('list').replaceChildren(...(content.length ? content : [h('p', { className: 'hint' }, 'Aucune commande trouvée. Essayez un autre verbe, par exemple « supprimer ».')]));
  }
  $('search').oninput = renderList;

  function openRecipe(recipe) {
    $('picker').hidden = true;
    $('form').hidden = false;
    scrollTo(0, 0);
    showSteps($('form'), h('button', { type: 'button', className: 'back', onclick: closeForm }, '← Toutes les commandes'), recipe);
  }

  let editing = false;

  // `from` : commande existante à modifier, { start, end, values } dans le texte `src`.
  function openForm(cmd, from = null, src = '') {
    const values = from ? from.values : { sudo: Boolean(cmd.sudo) };
    editing = Boolean(from);
    const controls = new Map();
    const output = h('code');
    const notes = h('div');
    const copy = copyButton(() => output.textContent, output);

    // Pour une ligne crontab, rappelle en français quand la tâche sera lancée.
    const describe = (r) => [...(cmd.format && r.parts[0] ? [h('div', { className: 'hint' }, r.parts[0].summary)] : []), ...r.warnings.map(notice)];
    function update() {
      const built = build(cmd, values);
      const { missing } = built;
      const text = from ? src.slice(0, from.start) + built.text + src.slice(from.end) : built.text;
      if (from && !missing.length) {
        $('source').value = text;
        renderExplanation();
      }
      output.textContent = text;
      copy.disabled = missing.length > 0;
      notes.replaceChildren(...(missing.length
        ? [h('div', { className: 'hint' }, tr`À compléter : ${missing.join(tr(' ; '))}`)]
        : describe(explain(text, cmd.shell))));
    }
    function set(option, value) {
      values[option.flags[0]] = value;
      if (value && option.group) {
        for (const other of cmd.options) {
          const key = other.flags[0];
          if (other === option || other.group !== option.group || !controls.has(key)) continue;
          values[key] = undefined;
          const el = controls.get(key);
          if (el.type === 'checkbox') el.checked = false;
          else el.value = '';
        }
      }
      update();
    }

    function suggestions(list, id) {
      return h('datalist', { id }, list.map(([value, label]) => h('option', { value, label: value + tr(' : ') + tr(label) })));
    }

    function argField(arg) {
      const id = `arg-${arg.name}`;
      const initial = values[arg.name];
      const many = arg.many && (!arg.one || (Array.isArray(initial) && initial.length > 1));
      const input = h(many ? 'textarea' : 'input', { id, className: 'value', placeholder: arg.placeholder || '', spellcheck: false });
      if (many) input.rows = 2;
      if (initial) input.value = [].concat(initial).join('\n');
      input.oninput = () => { values[arg.name] = many ? input.value.split('\n') : input.value; update(); };
      if (arg.suggestions) input.setAttribute('list', `${id}-list`);
      return h('div', { className: 'field' },
        h('label', { htmlFor: id }, arg.label, h('span', { className: 'hint' }, [!arg.required && 'facultatif', many && 'un par ligne'].filter(Boolean).map((x) => ` · ${tr(x)}`).join(''))),
        input, arg.suggestions ? suggestions(arg.suggestions, `${id}-list`) : null);
    }

    function optionField(option) {
      const flag = option.flags[0];
      const text = h('span', {}, h('code', {}, cmd.format ? tr(flag) : flag), option.desc);
      const initial = values[flag];
      if (!option.value || initial === true) {
        const box = h('input', { type: 'checkbox', checked: Boolean(initial) });
        box.onchange = () => set(option, box.checked);
        controls.set(flag, box);
        return h('label', { className: 'option' }, box, text);
      }
      const { choices, placeholder } = option.value;
      const many = option.value.many || Array.isArray(initial);
      if (many) text.append(h('span', { className: 'hint' }, ' · un par ligne'));
      const input = choices
        ? h('select', {}, h('option', { value: '' }, '—'), choices.map(([value, label]) => h('option', { value }, label)))
        : h(many ? 'textarea' : 'input', { className: 'value', placeholder, spellcheck: false });
      if (many) input.rows = 2;
      if (initial) {
        if (choices && !choices.some(([v]) => v === initial)) input.append(h('option', { value: initial }, initial));
        input.value = [].concat(initial).join('\n');
      }
      input.oninput = () => set(option, many && input.value.trim() ? input.value.split('\n') : input.value);
      const listId = `opt${flag}-list`;
      if (option.value.suggestions) input.setAttribute('list', listId);
      controls.set(flag, input);
      return h('label', { className: 'option valued' }, text, input, option.value.suggestions ? suggestions(option.value.suggestions, listId) : null);
    }

    const sudoBox = h('input', { type: 'checkbox', checked: values.sudo });
    sudoBox.onchange = () => { values.sudo = sudoBox.checked; update(); };

    $('form').replaceChildren(
      from
        ? h('button', { type: 'button', className: 'back', onclick: () => { closeForm(); show('explain'); } }, '← Retour à l\'explication')
        : h('button', { type: 'button', className: 'back', onclick: closeForm }, '← Toutes les commandes'),
      h('h1', {}, cmd.name), h('p', {}, cmd.summary),
      ...cmd.args.filter((a) => !a.explainOnly || values[a.name]).map(argField),
      h('h2', {}, 'Options'),
      ...(cmd.format || cmd.builtin ? [] : [h('label', { className: 'option' }, sudoBox, h('span', {}, h('code', {}, 'sudo'), 'Lance avec les droits d\'administrateur'))]),
      ...cmd.options.filter((x) => !x.explainOnly || values[x.flags[0]]).map(optionField),
      h('div', { className: 'output' }, notes, h('div', { className: 'row' }, output, copy), h('div', { className: 'tools' }, saveButton(() => output.textContent))),
    );
    $('picker').hidden = true;
    $('form').hidden = false;
    scrollTo(0, 0);
    update();
  }
  function closeForm() {
    editing = false;
    $('form').hidden = true;
    $('picker').hidden = false;
    $('search').focus();
  }

  // ---------- Expliquer ----------

  // `src` n'est fourni que pour les commandes principales, les seules modifiables.
  function renderPart(part, src) {
    const change = src && part.type === 'command' && edit(src, part);
    if (part.type === 'op') return h('div', { className: 'operator' }, part.raw.trim() ? h('code', {}, part.raw, ' ') : null, part.desc);
    return h('div', { className: 'part' },
      h('header', {},
        part.name ? h('h3', {}, part.name) : null,
        change ? h('button', { type: 'button', onclick: () => { openForm(change.cmd, change, src); show('build'); } }, 'Modifier') : null),
      h('p', {}, part.summary),
      h('dl', { className: 'items' }, part.items.flatMap((x) => [h('dt', {}, x.raw), h('dd', { className: x.unknown ? 'unknown' : '' }, x.desc)])),
      part.nested.map((n) => h('div', { className: 'nested' }, h('span', { className: 'hint' }, n.label), n.parts.map((p) => renderPart(p)))));
  }

  let manualTimer;
  const triedManuals = new Set();

  // Dans l'application, complète l'explication avec les manuels installés.
  async function readManuals(result, src) {
    let learned = false;
    for (const request of missingManuals(result)) {
      // Commande connue : tous ses manuels. Commande inconnue : le premier trouvé.
      const groups = request.cmd ? request.pages.map((x) => [x.page]) : [request.pages.map((x) => x.page)];
      for (const pages of groups) {
        const id = `${request.cmd ? request.cmd.name : ''}:${pages}`;
        if (triedManuals.has(id)) continue;
        triedManuals.add(id);
        const found = await globalThis.__TAURI__.core.invoke('read_manual', { pages, lang }).catch(() => null);
        if (found && learn(request, ...found)) learned = true;
      }
    }
    if (!learned || $('source').value !== src) return;
    renderExplanation();
    if (typing && document.activeElement === $('source')) openHelp();
  }

  function renderExplanation() {
    const src = $('source').value;
    if (!src.trim()) {
      $('result').replaceChildren(h('p', { className: 'hint' }, windows
        ? 'Depuis un terminal : copiez la commande, puis collez-la dans cette zone avec Ctrl+V.'
        : 'Depuis un terminal : sélectionnez la commande, puis faites un clic du milieu dans cette zone.'));
      return;
    }
    const r = explain(src, 'bash');
    clearTimeout(manualTimer);
    if (linuxApp) manualTimer = setTimeout(readManuals, 400, r, src); // attend la fin de la frappe
    $('result').replaceChildren(
      ...r.warnings.map(notice),
      h('div', { className: 'tools' }, saveButton(() => $('source').value.trim()), copyButton(() => $('source').value, $('source'))),
      ...r.parts.map((p) => renderPart(p, src)),
      ...(r.complete ? [] : [notice({ level: 'warn', text: 'Analyse incomplète : des éléments ne sont pas reconnus. L\'absence d\'alerte ne garantit pas que la commande est sans danger.' })]),
    );
  }

  function sourceChanged() {
    if (editing) closeForm();
    renderExplanation();
  }

  // ---------- Aide pendant la frappe ----------

  let help = null;
  let typing = false; // faux après un collage ou Échap : la liste reste fermée
  let selected = 0;
  let moved = false; // Entrée ne valide une suggestion que si elle a été choisie avec les flèches

  function closeHelp() {
    help = null;
    $('suggest').hidden = true;
  }
  function renderHelp() {
    const list = h('ul', { role: 'listbox' }, help.items.map((x, i) => {
      const li = h('li', { role: 'option', className: x.danger ? 'risky' : '', ariaSelected: String(i === selected) }, h('code', {}, x.text), h('span', {}, x.desc));
      li.onmousedown = (e) => { e.preventDefault(); accept(i); };
      return li;
    }));
    $('suggest').replaceChildren(
      ...(help.hint ? [h('div', { className: 'suggest-hint' }, tr`À taper : ${help.hint}`)] : []),
      ...(help.items.length ? [list] : []));
    $('suggest').hidden = false;
    const current = list.children[selected];
    if (current) current.scrollIntoView({ block: 'nearest' });
  }
  function openHelp() {
    help = complete($('source').value, $('source').selectionStart);
    selected = 0;
    moved = false;
    if (help) renderHelp();
    else closeHelp();
  }
  function accept(i) {
    $('source').setRangeText(`${help.items[i].text} `, help.start, help.end, 'end');
    sourceChanged();
    openHelp();
  }

  $('source').oninput = (e) => {
    // Une ligne collée depuis un terminal commence souvent par l'invite.
    if (e.inputType === 'insertFromPaste') {
      const clean = stripPrompt($('source').value);
      if (clean !== $('source').value.trim()) $('source').value = clean;
    }
    sourceChanged();
    typing = e.inputType !== 'insertFromPaste';
    if (!typing) closeHelp();
    else openHelp();
  };
  // Fermer la liste déplace la page : pendant un clic, on attend que le bouton soit relâché.
  let pressing = false;
  addEventListener('pointerdown', () => { pressing = true; }, true);
  addEventListener('pointerup', () => { pressing = false; }, true);
  $('source').onblur = () => {
    if (pressing) addEventListener('pointerup', () => setTimeout(closeHelp), { once: true });
    else closeHelp();
  };
  $('source').onkeydown = (e) => {
    if (!help || e.isComposing) return;
    const count = help.items.length;
    if (e.key === 'Escape') { typing = false; closeHelp(); }
    else if (count && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      selected = (selected + (e.key === 'ArrowDown' ? 1 : count - 1)) % count;
      moved = true;
      renderHelp();
    } else if (count && !e.shiftKey && (e.key === 'Tab' || (e.key === 'Enter' && moved))) accept(selected);
    else return;
    e.preventDefault();
  };

  // Retire l'invite copiée avec la commande : « marie@pc:~$ », « $ », « PS C:\> ».
  const stripPrompt = (s) => s.trim().replace(/^(?:[\w.-]+@[\w.-]+:[^$#\n]*[$#]\s*|\$\s+|PS [^>\n]*>\s*)/, '');

  let hideDrop;
  addEventListener('dragover', (e) => {
    e.preventDefault();
    $('drop').hidden = false;
    clearTimeout(hideDrop);
    hideDrop = setTimeout(() => { $('drop').hidden = true; }, 300);
  });
  addEventListener('drop', (e) => {
    e.preventDefault();
    $('drop').hidden = true;
    const text = e.dataTransfer.getData('text/plain');
    show('explain');
    if (!text.trim()) {
      $('result').replaceChildren(notice({ level: 'warn', text: 'Glissez le texte d\'une commande, pas un fichier.' }));
      return;
    }
    $('source').value = stripPrompt(text);
    closeHelp();
    sourceChanged();
  });

  // ---------- Favoris ----------

  const STORE = 'bash-help.favoris';
  const valid = (f) => f && typeof f.name === 'string' && typeof f.command === 'string' && f.command.trim() !== '';

  function loadFavorites() {
    try {
      const list = JSON.parse(localStorage.getItem(STORE) || '[]');
      return Array.isArray(list) ? list.filter(valid) : [];
    } catch {
      return [];
    }
  }
  function storeFavorites(list) {
    try {
      localStorage.setItem(STORE, JSON.stringify(list));
      return true;
    } catch {
      return false;
    }
  }
  const sameFavorite = (a, b) => a.name === b.name && a.command === b.command;
  const backToFavorites = () => h('button', { type: 'button', className: 'back', onclick: () => renderFavorites() }, '← Tous les favoris');

  function renderFavorites(message = null) {
    const list = loadFavorites();
    const picker = h('input', { type: 'file', accept: '.json,application/json', hidden: true });
    picker.onchange = () => importFavorites(picker.files[0]);
    $('favorites').replaceChildren(
      ...(message ? [notice(message)] : []),
      ...(list.length ? list.map((f) => h('div', { className: 'favorite' },
        h('button', { type: 'button', className: 'open', onclick: () => useFavorite(f) }, raw(f.name || f.command), f.name ? h('code', {}, f.command) : null),
        h('button', { type: 'button', className: 'link', onclick: () => editFavorite(f, f) }, 'Modifier')))
        : [h('p', { className: 'hint' }, 'Aucun favori. Préparez une commande dans un autre onglet, puis cliquez sur « Enregistrer ».')]),
      h('div', { className: 'files' },
        h('button', { type: 'button', className: 'link', onclick: () => editFavorite({ name: '', command: '' }) }, 'Nouveau favori'),
        list.length ? h('button', { type: 'button', className: 'link', onclick: exportFavorites }, 'Sauvegarder dans un fichier') : null,
        h('button', { type: 'button', className: 'link', onclick: () => picker.click() }, 'Importer un fichier'), picker),
    );
  }

  // `old` : favori remplacé par celui-ci, s'il existe déjà.
  function editFavorite(favorite, old = null) {
    const name = h('input', { id: 'fav-name', value: favorite.name, placeholder: 'Connexion au serveur' });
    const command = h('textarea', { id: 'fav-command', rows: 3, value: favorite.command, placeholder: 'ssh marie@{{serveur}}', spellcheck: false });
    const found = h('div', { className: 'hint' });
    const save = h('button', { type: 'button', className: 'copy' }, 'Enregistrer');
    const update = () => {
      const list = fields(command.value);
      found.textContent = list.length ? tr`À remplir à chaque fois : ${list.join(', ')}` : tr('Pour une partie qui change à chaque fois, écrivez par exemple {{serveur}}.');
      save.disabled = !command.value.trim();
    };
    command.oninput = update;
    const others = () => loadFavorites().filter((f) => !old || !sameFavorite(f, old));
    const finish = (list) => {
      if (storeFavorites(list)) renderFavorites();
      else found.textContent = tr('Enregistrement impossible : le navigateur bloque le stockage de cette page.');
    };
    save.onclick = () => {
      const item = { name: name.value.trim(), command: command.value.trim() };
      finish([...others().filter((f) => !sameFavorite(f, item)), item].sort((a, b) => (a.name || a.command).localeCompare(b.name || b.command, 'fr')));
    };
    const remove = h('button', { type: 'button', className: 'link' }, 'Supprimer');
    remove.onclick = () => { if (confirm(tr`Supprimer « ${old.name || old.command} » ?`)) finish(others()); };
    $('favorites').replaceChildren(
      backToFavorites(),
      h('div', { className: 'field', style: 'margin-top:12px' }, h('label', { htmlFor: 'fav-name' }, 'Nom'), name),
      h('div', { className: 'field' }, h('label', { htmlFor: 'fav-command' }, 'Commande'), command, found),
      h('div', { className: 'tools' }, old ? remove : null, save),
    );
    update();
    name.focus();
  }

  const useFavorite = (f) => showSteps($('favorites'), backToFavorites(), { name: f.name ? raw(f.name) : 'Favori', steps: [['', f.command]] });

  // Affiche les champs à remplir, puis chaque commande prête à copier (favoris et recettes).
  function showSteps(container, back, { name, steps, examples = {} }) {
    const values = {};
    const updates = [];
    const blocks = steps.map(([text, command], i) => {
      const output = h('code');
      const notes = h('div');
      const copy = copyButton(() => output.textContent, output);
      updates.push(() => {
        const filled = fill(command, values);
        const missing = fields(command).filter((f) => !(values[f] || '').trim());
        output.textContent = filled;
        copy.disabled = missing.length > 0;
        notes.replaceChildren(...(missing.length ? [h('div', { className: 'hint' }, tr`À compléter : ${missing.join(tr(' ; '))}`)] : explain(filled, 'bash').warnings.map(notice)));
      });
      const toExplain = () => { $('source').value = output.textContent; sourceChanged(); show('explain'); };
      return h('div', { className: 'output step' },
        text ? h('div', {}, steps.length > 1 ? `${i + 1}. ${tr(text)}` : text) : null,
        notes, h('div', { className: 'row' }, output, copy),
        h('div', { className: 'tools' }, h('button', { type: 'button', className: 'link', onclick: toExplain }, 'Expliquer')));
    });
    const update = () => updates.forEach((f) => f());
    const inputs = fields(steps.map((x) => x[1]).join('\n')).map((f, i) => {
      const input = h('input', { id: `field-${i}`, className: 'value', placeholder: examples[f] || '', spellcheck: false });
      input.oninput = () => { values[f] = input.value; update(); };
      return h('div', { className: 'field' }, h('label', { htmlFor: input.id }, raw(f[0].toUpperCase() + f.slice(1))), input);
    });
    container.replaceChildren(back, h('h1', {}, name), ...inputs, ...blocks);
    update();
    const firstInput = container.querySelector('input');
    if (firstInput) firstInput.focus();
  }

  async function exportFavorites() {
    if (globalThis.__TAURI__) { // application : le fichier est écrit par Tauri
      try {
        const path = await globalThis.__TAURI__.core.invoke('save_favorites', { json: JSON.stringify(loadFavorites(), null, 2) });
        renderFavorites({ level: 'info', text: tr`Favoris sauvegardés dans ${path}` });
      } catch (error) {
        renderFavorites({ level: 'warn', text: tr`Sauvegarde impossible : ${error}` });
      }
      return;
    }
    const url = URL.createObjectURL(new Blob([JSON.stringify(loadFavorites(), null, 2)], { type: 'application/json' }));
    h('a', { href: url, download: 'bash-help-favoris.json' }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function importFavorites(file) {
    if (!file) return;
    let added;
    try {
      added = JSON.parse(await file.text()).filter(valid).map(({ name, command }) => ({ name, command }));
    } catch {
      renderFavorites({ level: 'warn', text: 'Ce fichier ne contient pas de favoris bash-help.' });
      return;
    }
    const current = loadFavorites();
    const fresh = added.filter((f) => !current.some((x) => sameFavorite(x, f)));
    const ok = storeFavorites([...current, ...fresh]);
    renderFavorites({ level: ok ? 'info' : 'warn', text: ok ? tr`${fresh.length} favori(s) importé(s).` : 'Import impossible : le navigateur bloque le stockage de cette page.' });
  }
  $('tab-favorites').onclick = () => { renderFavorites(); show('favorites'); };

  // ---------- Raccourci clavier (application seulement) ----------

  // Appelée par l'application lancée avec --selection.
  globalThis.bashHelpSelection = async () => {
    show('explain');
    $('source').focus();
    // Sous Wayland, la sélection n'est lisible qu'une fois la fenêtre au premier plan.
    for (let i = 0; i < 10; i++) {
      const text = await globalThis.__TAURI__.core.invoke('read_selection').catch(() => null);
      if (text && text.trim() && text.length < 5000) {
        $('source').value = stripPrompt(text);
        typing = false;
        closeHelp();
        sourceChanged();
        return;
      }
      await new Promise((r) => setTimeout(r, 150));
    }
  };

  async function renderShortcut(box, error = null) {
    const { invoke } = globalThis.__TAURI__.core;
    const keys = await invoke('shortcut_keys').catch(() => null);
    const readable = (keys || '').replace(/<(\w+)>/g, '$1+').replace(/\w$/, (c) => c.toUpperCase());
    const toggle = async () => renderShortcut(box, await invoke('set_shortcut', { on: !keys }).then(() => null, String));
    box.replaceChildren(
      h('p', {}, 'Sélectionnez une commande dans le terminal, puis utilisez le raccourci : bash-help s\'ouvre et l\'explique.'),
      keys === null
        ? h('p', {}, 'Dans les réglages de votre système, associez un raccourci à cette commande : ', h('code', {}, 'bash-help --selection'))
        : h('p', {}, keys ? tr`Raccourci actif : ${readable} (Super est la touche Windows).` : 'Raccourci proposé : Super+B (Super est la touche Windows).'),
      ...(error ? [notice({ level: 'warn', text: tr`Réglage impossible : ${error}` })] : []),
      ...(keys === null ? [] : [h('p', {}, h('button', { type: 'button', className: 'save', onclick: toggle }, keys ? 'Désactiver le raccourci' : 'Activer le raccourci'))]),
    );
  }

  // ---------- Aide et à propos ----------

  // Le texte des licences est long : il n'est chargé qu'à l'ouverture.
  function legalText(title, key) {
    const text = h('pre', { className: 'legal', tabIndex: 0 });
    const box = h('details', {}, h('summary', {}, title), text);
    box.ontoggle = () => {
      const fillText = () => { text.textContent = globalThis.BashHelpLicenses[key]; };
      if (!box.open || text.textContent) return;
      if (globalThis.BashHelpLicenses) fillText();
      else document.head.append(h('script', { src: 'src/licenses.js', onload: fillText }));
    };
    return box;
  }

  function renderGuide() {
    const { guide, version, forWindows } = globalThis.BashHelpGuide;
    const shortcut = h('div');
    if (linuxApp) renderShortcut(shortcut);
    const local = (x) => (windows && Object.hasOwn(forWindows, x) ? forWindows[x] : x);
    $('help').replaceChildren(
      ...guide.map(([title, texts], i) => h('details', { open: i === 0 }, h('summary', {}, title), texts.map((x) => h('p', {}, local(x))))),
      ...(linuxApp ? [h('details', {}, h('summary', {}, 'Raccourci clavier'), shortcut)] : []),
      h('h2', {}, 'À propos'),
      h('p', {}, `bash-help ${version}`, h('br'), 'Copyright © 2026 Sébastien N.', h('br'), 'Contact : ', h('code', {}, 'contact@cypherlux.com')),
      h('p', {}, 'Licence PolyForm Strict 1.0.0. En résumé : vous pouvez utiliser bash-help à des fins non commerciales, mais pas le distribuer ni le modifier. Seul le contrat ci-dessous fait foi.'),
      legalText('Contrat de licence (en anglais)', 'license'),
      legalText('Licences des composants intégrés', 'thirdParty'),
    );
  }
  $('tab-help').onclick = () => { renderGuide(); show('help'); };

  // ---------- Langue ----------

  // Traduit les textes écrits dans index.html.
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const text = walker.currentNode.data.trim();
    if (text && walker.currentNode.parentElement.tagName !== 'SCRIPT') walker.currentNode.data = tr(text);
  }
  for (const el of document.querySelectorAll('[placeholder]')) el.placeholder = tr(el.placeholder);
  for (const el of document.querySelectorAll('[aria-label]')) el.setAttribute('aria-label', tr(el.getAttribute('aria-label')));
  document.documentElement.lang = lang;

  $('lang').textContent = lang === 'en' ? 'Français' : 'English';
  $('lang').onclick = () => {
    try {
      localStorage.setItem('bash-help.langue', lang === 'en' ? 'fr' : 'en');
      sessionStorage.setItem('bash-help.source', $('source').value); // la commande en cours survit au rechargement
    } catch { /* stockage bloqué : la langue ne peut pas changer */ }
    location.reload();
  };
  try {
    const saved = sessionStorage.getItem('bash-help.source');
    sessionStorage.removeItem('bash-help.source');
    if (saved) {
      $('source').value = saved;
      show('explain');
      renderExplanation();
    }
  } catch { /* rien à reprendre */ }

  if (!$('source').value) renderExplanation();
  renderList();
})();
