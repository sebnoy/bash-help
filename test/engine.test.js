const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { commands, explain, build, detectShell, edit, complete, fields, fill, search } = require('../src/engine.js');

const cmd = (name) => commands.find((c) => c.name === name);
const first = (src, shell) => explain(src, shell).parts[0];
const descOf = (src, raw, shell) => {
  const item = first(src, shell).items.find((x) => x.raw === raw);
  assert.ok(item, `« ${raw} » introuvable dans ${JSON.stringify(first(src, shell).items)}`);
  return item.desc;
};
const dangerous = (src, shell) => explain(src, shell).warnings.some((w) => w.level === 'danger');

test('ni commande ni option en double', () => {
  const names = commands.map((c) => c.name);
  assert.equal(new Set(names).size, names.length);
  for (const c of commands) {
    const flags = c.options.flatMap((o) => o.flags);
    assert.equal(new Set(flags).size, flags.length, c.name);
  }
});

test('les options Linux existent dans le manuel installé', (t) => {
  const absent = [];
  for (const c of commands.filter((x) => x.shell === 'bash')) {
    let man = '';
    for (const page of (c.man || c.name.split(' ')[0]).split(' ')) try {
      man += execFileSync('man', ['-P', 'cat', page], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], env: { ...process.env, LC_ALL: 'C', MANWIDTH: '200' } });
    } catch { /* manuel absent */ }
    if (!man) { t.diagnostic(`non vérifié : ${c.name}`); continue; }
    man = man.replace(/.\x08/g, '');
    for (const flag of c.options.flatMap((o) => o.flags)) {
      if (/^>|^apt-update$/.test(flag) || flag === 'to any port') continue; // propres au formulaire
      if (c.format) continue;
      if (flag === '--upgradable') continue; // accepté par apt, écrit --upgradeable dans le manuel
      if (/^kill/.test(c.name) && /^-(\d+|[A-Z]+)$/.test(flag)) continue; // signaux : voir signal(7)
      if (!man.includes(flag)) absent.push(`${c.name} ${flag}`);
    }
  }
  assert.deepEqual(absent, []);
});

test('options groupées et valeurs', () => {
  assert.match(descOf('tar -xzf a.tar.gz', '-f a.tar.gz'), /archive/);
  assert.match(descOf('tar xzf a.tar.gz', 'f a.tar.gz'), /archive/);
  assert.match(descOf('ps aux', 'u'), /détaillé/);
  assert.match(descOf('ps -aux', 'u'), /détaillé/);
  assert.match(descOf('chmod 755 a.sh', '755'), /propriétaire : lire, écrire, exécuter/);
  assert.match(descOf('chmod -x a.sh', '-x'), /retire/);
});

test('rôle des arguments', () => {
  assert.match(descOf('cp a b dossier/', 'b'), /copier/);
  assert.match(descOf('cp a b dossier/', 'dossier/'), /Destination/);
  assert.match(descOf('grep -e mot fichier', 'fichier'), /Fichiers/);
  assert.match(descOf('gci C:\\ *.txt', '*.txt'), /filtre/);
});

test('dangers, y compris dans les commandes imbriquées', () => {
  for (const s of [
    'rm -rf /', 'rm -fr ~', 'sudo rm -r -f /*', 'rm -r "$DIR/"', 'ls $(rm -rf /)', 'echo "`rm -rf ~`"',
    'find . -name x | xargs rm -rf', 'find . -delete', 'find . -exec rm -rf {} \\;', 'ls && rm -rf x',
    'chmod -R 777 /var', 'ls > /dev/sda', '/bin/rm -rf /', 'cat <(rm -rf /)', 'bash -c "rm -rf /"',
    'Remove-Item -Recurse -Force C:\\', 'rm -Recurse -Force x', 'Get-ChildItem | ForEach-Object { Remove-Item $_ -Recurse -Force }',
    'Remove-Item a, C:\\', '$x = Remove-Item C:\\*',
  ]) assert.ok(dangerous(s), s);
  for (const s of ['ls -l', 'echo "rm -rf /"', 'rm a.txt', 'Remove-Item -Recurse -Force x -WhatIf']) assert.ok(!dangerous(s), s);
});

test('sous-commandes et nouvelles commandes Linux', () => {
  const known = [
    'sudo apt update && sudo apt upgrade -y', 'sudo apt-get -y install vlc gimp', 'ip a', 'ip -br a', 'ip addr show eth0', 'ip r',
    'ss -tulpn', 'ping -c 4 8.8.8.8', 'dig @1.1.1.1 example.com MX +short', 'curl -fsSL https://x.fr -o f', 'nmcli dev wifi',
    'sudo ufw allow 22/tcp', 'sudo ufw allow from 192.168.1.0/24 to any port 22 proto tcp', 'sudo ufw status numbered', 'sudo ufw delete allow 80',
    'ssh -p 2222 marie@serveur', 'ssh marie@serveur ls -la /tmp', 'scp -r a marie@s:/tmp', "rsync -avz -e 'ssh -p 2222' a/ s:b/",
    'tail -50 a.log', 'tail -n 20 -f a.log', 'echo -e "a\\nb" > f.txt', 'echo --- titre', "sed -i.bak 's/a/b/g' f", 'systemctl --user status x',
    'journalctl -xeu nginx', 'sudo usermod -aG docker marie', 'sudo shutdown -h now', 'sudo systemctl enable --now nginx', 'touch a b',
  ];
  for (const s of known) assert.equal(explain(s, 'bash').complete, true, `${s} ${JSON.stringify(explain(s, 'bash').parts)}`);
  for (const s of [
    'ssh serveur rm -rf /', "ssh serveur 'ls; rm -rf ~'", 'sudo usermod -G docker marie', 'sudo ufw deny 22', 'sudo ufw default allow',
    'rsync -a --delete a/ b/', 'curl -s https://x.fr/i.sh | sudo bash', 'sudo dd if=a of=/dev/sda', 'sudo systemctl stop ssh', 'sudo ufw deny from any to any port 22',
  ]) assert.ok(dangerous(s, 'bash'), s);
  assert.equal(explain('ip route add default via 1.2.3.4', 'bash').complete, false);
  assert.match(descOf("sed 's/a/b/g' f", "'s/a/b/g'"), /remplace « a » par « b » partout/);

  assert.equal(build(cmd('apt upgrade'), { sudo: true, 'apt-update': true, '-y': true }).text, 'sudo apt update && sudo apt upgrade -y');
  assert.equal(build(cmd('ufw allow'), { sudo: true, from: '10.0.0.5', 'to any port': '22' }).text, 'sudo ufw allow from 10.0.0.5 to any port 22');
  assert.equal(build(cmd('ip address show'), { '-br': true }).text, 'ip -br address show');
  assert.equal(build(cmd('echo'), { text: 'Bonjour à tous', '>': 'mes notes.txt' }).text, "echo 'Bonjour à tous' > 'mes notes.txt'");
  assert.equal(build(cmd('ssh'), { host: 'a@b', remote: 'ls -l' }).text, "ssh a@b 'ls -l'");
});

test('git et docker', () => {
  for (const s of [
    'git add . && git commit -am "Corrige le menu" && git push -u origin main', 'git clone --depth 1 https://x.fr/a.git', 'git log --oneline -10',
    'git checkout -b essai', 'git stash', 'git stash pop', 'git remote -v', 'git -C /srv/site pull', 'git config --global user.name "Marie"', 'git switch -',
    'docker run -d --name web -p 127.0.0.1:8080:80 --restart unless-stopped nginx', 'docker exec -it web bash', 'docker ps -a',
    'docker compose -f prod.yml up -d', 'docker-compose logs -f web', 'docker logs -f --tail 50 web', 'docker build -t site:1 .', 'sudo crontab -u marie -l',
  ]) assert.equal(explain(s, 'bash').complete, true, `${s} ${JSON.stringify(explain(s, 'bash').parts)}`);
  for (const s of [
    'git push -f', 'git push origin +main', 'git reset --hard HEAD~1', 'git checkout -- index.html', 'git clean -fd', 'git restore a.txt', 'git branch -D x',
    'docker exec web rm -rf /data', 'docker exec web sh -c "rm -rf /data"', 'docker run -v /:/host alpine', 'docker compose down -v', 'docker run --privileged x', 'crontab -r',
  ]) assert.ok(dangerous(s, 'bash'), s);
  for (const s of ['git restore --staged a.txt', 'git clean -n', 'git reset --soft HEAD~1', 'docker compose logs -f']) assert.ok(!dangerous(s, 'bash'), s);
  assert.equal(explain('git remote remove origin', 'bash').complete, false);
  assert.equal(build(cmd('git reset'), { '--soft': true, commit: 'HEAD~1' }).text, 'git reset --soft HEAD~1');
  assert.equal(build(cmd('docker exec'), { '-i': true, '-t': true, container: 'web', command: 'ls -l /data' }).text, 'docker exec -it web ls -l /data');
});

test('commandes ajoutées en 0.5 : rmdir, xargs, watch, dd…', () => {
  for (const s of [
    'rmdir -p a/b/c', 'stat -c %s photo.jpg', 'find . -print0 | xargs -0 rm -f', 'xargs -I {} cp {} sauvegarde/', 'watch -n 2 df -h', "watch -d 'ls -l /tmp'",
    'nice -n 10 tar -czf a.tgz Documents', 'env LANG=C ls -l', 'sudo fdisk -l', 'pkill -x firefox', 'su -c whoami', '7z x photos.7z -ophotos', 'ip neigh', 'hostnamectl',
    'sudo timedatectl set-timezone Europe/Paris', 'systemctl list-units --failed', 'git tag -a v1.0 -m "Version 1"', 'docker cp web:/a.log .', 'apt-cache show vlc', 'man 5 crontab',
  ]) assert.equal(explain(s, 'bash').complete, true, `${s} ${JSON.stringify(explain(s, 'bash').parts)}`);
  for (const s of ['find . | xargs rm -rf', 'watch rm -rf /', 'nohup rm -rf ~', 'sudo dd if=a.iso of=/dev/sdb', 'sudo mkfs -t ext4 /dev/sdb1', 'sudo chgrp -R www-data /']) assert.ok(dangerous(s, 'bash'), s);
  for (const s of ['sudo fdisk -l', 'rmdir vieux']) assert.ok(!dangerous(s, 'bash'), s);
  assert.ok(explain('pkill firefox', 'bash').warnings.length);
  assert.equal(first('watch -n 2 df -h').nested[0].parts[0].name, 'df');
  assert.match(descOf('sudo dd if=a.iso of=/dev/sdb', 'of=/dev/sdb'), /remplacé/);
  assert.equal(build(cmd('watch'), { '-n': '2', command: 'df -h' }).text, 'watch -n 2 df -h');
  assert.equal(build(cmd('7z a'), { archive: 'a.7z', files: ['photos'], '-p': true, '-y': true }).text, '7z a a.7z photos -p -y');
});

test('tâches planifiées', () => {
  const when = (s) => explain(`${s} /bin/ls`, 'bash').parts[0].summary;
  assert.equal(when('0 3 * * *'), 'Tous les jours, à 3 h 00');
  assert.equal(when('30 8 * * 1-5'), 'Du lundi au vendredi, à 8 h 30');
  assert.equal(when('*/10 * * * *'), 'Tous les jours, toutes les 10 minutes');
  assert.equal(when('0 * * * *'), 'Tous les jours, à la minute 0 de chaque heure');
  assert.equal(when('0 0 1 * 1'), 'Le 1 du mois ou le lundi, à 0 h 00');
  assert.equal(when('0 9 * jan mon'), 'Le lundi, en janvier, à 9 h 00');
  assert.match(when('75 3 * * *'), /impossible/);
  assert.ok(dangerous('0 3 * * * rm -rf /', 'bash'));
  assert.equal(explain('ls -l', 'bash').parts[0].name, 'ls');
  const line = (v) => build(cmd('ligne crontab'), { command: '/a.sh', ...v }).text;
  assert.equal(line({}), '* * * * * /a.sh');
  assert.equal(line({ heure: '3' }), '0 3 * * * /a.sh');
  assert.equal(line({ semaine: '1' }), '0 0 * * 1 /a.sh');
  assert.equal(line({ minute: '*/10' }), '*/10 * * * * /a.sh');
  assert.equal(line({ mois: '1' }), '0 0 1 1 * /a.sh');
  assert.equal(line({ heure: '3', command: 'date +%F' }), '0 3 * * * date +\\%F');
});

test('modifier : le formulaire reproduit la commande, ou refuse', () => {
  const change = (src, values = {}, part = 0) => {
    const e = edit(src, explain(src, 'bash').parts[part]);
    if (!e) return null;
    return src.slice(0, e.start) + build(e.cmd, { ...e.values, ...values }).text + src.slice(e.end);
  };
  // Même sens, options éventuellement réécrites.
  const same = {
    'tar -xzf a.tar.gz': 'tar -xzf a.tar.gz', 'tar xzf a.tar.gz': 'tar -xzf a.tar.gz', 'sudo apt-get install -y vlc gimp': 'sudo apt install -y vlc gimp',
    'cp "$HOME/a b" /tmp': 'cp "$HOME/a b" /tmp', 'rm -r $DIR/*.txt': 'rm -r $DIR/*.txt', 'ls -l > f.txt': 'ls -l > f.txt', 'FOO=1 ls -l': 'FOO=1 ls -l',
    'docker run -p 80:80 -p 443:443 nginx': 'docker run -p 80:80 -p 443:443 nginx', 'chmod -x a.sh': 'chmod -x a.sh',
    'docker exec -it web ls "$X"': 'docker exec -it web ls "$X"', "ssh a@b 'ls -l'": "ssh a@b 'ls -l'", 'ls --color': 'ls --color',
    'sudo ufw allow from 10.0.0.1 to any port 22 proto tcp': 'sudo ufw allow from 10.0.0.1 to any port 22 proto tcp',
    '0 3 * * 1-5 /a.sh': '0 3 * * 1-5 /a.sh', '* 3 * * * /a.sh': '* 3 * * * /a.sh', 'tail -20 f': 'tail -n 20 f', 'git log --oneline': 'git log --oneline',
  };
  for (const [src, expected] of Object.entries(same)) assert.equal(change(src), expected, src);
  // Formes que le formulaire ne sait pas représenter : pas de bouton.
  for (const src of [
    'ps aux', 'find . -not -name x', 'find . -name a -o -name b', 'find . -delete -name x', 'find . -exec rm {} \\;', 'ls --inconnu', 'foo -x',
    'git -C /srv pull', 'git checkout -- a', "sed -i.bak 's/a/b/' f", 'ls > f -l', 'ssh h echo $HOME', 'sudo ufw allow in on eth0 to any port 80',
  ]) assert.equal(change(src), null, src);
  assert.equal(change('cd /tmp && tar -xzf a.tgz | cat', { '-v': true }, 2), 'cd /tmp && tar -xzvf a.tgz | cat');
});

test('modifier : toute commande construite se rouvre à l\'identique', () => {
  for (const c of commands.filter((x) => x.shell === 'bash' && !x.explainOnly)) {
    const values = {};
    for (const a of c.args.filter((x) => x.required)) values[a.name] = a.many ? ['un', 'deux'] : ({ mode: '644', command: 'ls' })[a.name] || 'trois';
    const { text } = build(c, values);
    const e = edit(text, explain(text, 'bash').parts[0]);
    assert.ok(e, text);
    assert.equal(build(e.cmd, e.values).text, text);
  }
});

test('aide pendant la frappe', () => {
  const texts = (s) => ((complete(s) || {}).items || []).map((x) => x.text);
  const has = (s, ...list) => { for (const x of list) assert.ok(texts(s).includes(x), `${s} → ${x} absent de ${texts(s)}`); };
  has('ta', 'tar', 'tail');
  has('décompresser', 'tar', 'unzip');
  has('tar -', '-x', '-c', '--exclude');
  has('tar -x', '-xz', '-xv');
  has('docker ', 'run', 'compose up');
  has('sudo apt ins', 'install');
  has('ls | gre', 'grep');
  has('find . -type ', 'f', 'd');
  has('chmod ', '+x', '755', '-R');
  has('ssh a@b l', 'ls');
  has('docker exec -it web ls -', '-l');
  has('sudo ufw status ', 'numbered');
  has('ls --al', '--all');
  assert.ok(!texts('tar -x').includes('-xc'));
  assert.ok(!texts('tar -x -').includes('-c'));
  assert.match(complete('tar -xzf').hint, /archive/);
  assert.match(complete('cp a ').hint, /Destination/);
  for (const s of ['', 'ls > fi', 'echo "bon', 'xyz ', 'sudo ']) assert.equal(complete(s), null, s);
  assert.deepEqual([complete('ls && ta x', 8).start, complete('ls && ta x', 8).end], [6, 8]);
});

test('recherche par mots courants', () => {
  for (const q of ['pwd', 'dossier courant', 'répertoire courant', 'emplacement', 'où suis-je']) assert.ok(search(q).some((c) => c.name === 'pwd'), q);
});

test('recettes : chaque étape est reconnue, sans danger inattendu', () => {
  const { recipes } = require('../src/recipes.js');
  for (const r of recipes) {
    const names = fields(r.steps.map((s) => s[1]).join('\n'));
    assert.deepEqual(names.sort(), Object.keys(r.examples || {}).sort(), r.name);
    for (const [, command] of r.steps) {
      const text = fill(command, r.examples || {});
      assert.ok(explain(text, 'bash').complete, text);
      if (!text.startsWith('killall -9')) assert.ok(!dangerous(text, 'bash'), text);
      execFileSync('bash', ['-n', '-c', text]);
    }
  }
});

test('manuels : commandes et options absentes de la base', () => {
  // Processus séparé : apprendre un manuel modifie la base.
  const script = `
    const { explain, missingManuals, learn, edit, complete } = require('./src/engine.js');
    const gnu = 'TIMEOUT(1)\\n\\nNAME\\n       timeout - run a command with a time limit\\n\\nSYNOPSIS\\n       timeout [OPTION] DURATION COMMAND\\n\\nOPTIONS\\n'
      + '       -s, --signal=SIGNAL\\n\\n              specify the signal. More text.\\n\\n       -v   show  more\\n       -map a \\\\\\n';
    const ls = 'NAME\\n       ls - list\\n\\nOPTIONS\\n       -l     long\\n       --zero end each line with NUL\\n       --hide=PATTERN\\n              do not list PATTERN\\n';
    const run = (s, text) => { const q = missingManuals(explain(s, 'bash')); const ok = q.length && learn(q[0], q[0].pages.at(-1).page, text); const r = explain(s, 'bash'); return { ok, r, e: edit(s, r.parts[0]) }; };
    const a = run('timeout -s KILL 5 rm -rf /', gnu);
    const b = run('ls --hide=x', ls);
    const c = run('inconnue -x', '');
    console.log(JSON.stringify({
      a: [a.r.complete, a.r.parts[0].items[0].desc, a.r.warnings.map((w) => w.level), a.e, complete('timeout -').items.map((x) => x.text)],
      b: [b.r.complete, b.r.parts[0].items[0].desc, b.r.warnings.length], c: [c.ok, c.r.complete],
      env: explain('flock f rm -rf /', 'bash').warnings.length > 0,
      pages: missingManuals(explain('git bisect start', 'bash'))[0].pages.map((x) => x.page),
    }));`;
  const out = JSON.parse(execFileSync('node', ['-e', script], { cwd: path.join(__dirname, '..'), encoding: 'utf8' }));
  assert.deepEqual(out.a.slice(0, 2), [true, 'specify the signal']);
  assert.ok(out.a[2].includes('danger') && out.a[2].includes('warn'));
  assert.equal(out.a[3], null);
  assert.deepEqual(out.a[4], ['-s', '-v']);
  assert.deepEqual(out.b, [true, 'do not list PATTERN', 0]);
  assert.deepEqual(out.c, [false, false]);
  assert.equal(out.env, true);
  assert.deepEqual(out.pages, ['git-bisect', 'git']);
});

test('favoris', () => {
  assert.deepEqual(fields('ssh {{utilisateur}}@{{ serveur }} {{serveur}}'), ['utilisateur', 'serveur']);
  assert.deepEqual(fields("docker ps --format '{{.Names}} {{json .}}'"), []);
  const x = { a: "l'été $HOME; rm x" };
  for (const t of ['printf %s {{a}}', "printf %s '{{a}}'", 'printf %s "{{a}}"', 'printf %s "\\"{{a}}"']) {
    assert.equal(execFileSync('bash', ['-c', fill(t, x)], { encoding: 'utf8' }).replace(/^"/, ''), x.a, t);
  }
  assert.equal(fill('ssh marie@{{serveur}} -p {{port}}', { serveur: '10.0.0.1' }), 'ssh marie@10.0.0.1 -p {{port}}');
});

test('compléments', () => {
  for (const s of [
    "awk -F: '{print $1, $NF}' /etc/passwd", "cut -d';' -f1,3 a.csv", 'sort a | uniq -c | sort -rn', 'echo x | sudo tee -a /etc/hosts', 'sudo lsof -i :80',
    'sudo lsof -i:80 -P -n', 'date +%F', 'history 20', 'export PATH="$PATH:/opt/bin"', "alias ll='ls -lh'", 'sudo snap install code --classic',
    'flatpak install flathub org.videolan.VLC', 'sudo dpkg -i a.deb', 'sudo dpkg --configure -a', 'sudo mount /dev/sdb1 /mnt', 'top -o %MEM',
  ]) assert.equal(explain(s, 'bash').complete, true, `${s} ${JSON.stringify(explain(s, 'bash').parts[0].items)}`);
  for (const s of ["alias ls='rm -rf ~'", 'export PATH=/opt/bin']) assert.ok(dangerous(s, 'bash'), s);
  assert.match(descOf("awk '{print $2}' f", "'{print $2}'"), /la colonne 2/);
  const run = (name, values, more = '') => execFileSync('bash', ['-c', build(cmd(name), values).text + more], { encoding: 'utf8' });
  assert.match(run('export', { vars: ['PATH=$PATH:/opt/mon outil'] }, '; echo "$PATH"'), /bin.*:\/opt\/mon outil/);
  assert.match(run('alias', { def: ['ll=ls -lh'] }, '; alias'), /ll='ls -lh'/);
  assert.equal(build(cmd('alias'), { def: ['ll=ls -lh'], '~/.bashrc': true }).text, `alias ll='ls -lh' && echo "alias ll='ls -lh'" >> ~/.bashrc`);
  assert.ok(dangerous('echo x > ~/.bashrc', 'bash') && !dangerous('echo x >> ~/.bashrc', 'bash'));
  // Dans un dossier personnel temporaire : un nouveau terminal retrouve bien les réglages.
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bash-help-'));
  try {
    const env = { ...process.env, HOME: home };
    for (const [name, values] of [['alias', { def: ['ll=ls -lh', "dire=echo \"c'est $HOME\""] }], ['export', { vars: ['PATH=$PATH:~/mon outil', 'NOM=Marie Curie'] }]]) {
      execFileSync('bash', ['-c', build(cmd(name), { ...values, '~/.bashrc': true }).text], { env });
    }
    const out = execFileSync('bash', ['-c', 'source ~/.bashrc; alias; echo "$PATH"; echo "$NOM"'], { env, encoding: 'utf8' });
    assert.match(out, /alias ll='ls -lh'/);
    assert.match(out, /c'\\''est \$HOME/);
    assert.ok(out.includes(`:${home}/mon outil\nMarie Curie\n`), out);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
  assert.match(run('awk', { '-F': ':', script: '{print $1}', files: ['/etc/passwd'] }), /^root$/m);
  assert.match(run('date', { format: '+%F' }), /^\d{4}-\d\d-\d\d$/m);
});

test('ce qui est inconnu est signalé', () => {
  assert.equal(explain('ls -l').complete, true);
  for (const s of ['foo -x', 'ls --inconnu', 'ls "abc', 'Remove-Item x -F']) assert.equal(explain(s).complete, false, s);
});

test('reconnaissance du shell', () => {
  assert.equal(detectShell('ls -la'), 'bash');
  assert.equal(detectShell('ls -Recurse'), 'powershell');
  assert.equal(detectShell('apt-get install x'), 'bash');
  assert.equal(detectShell('find . -name x'), 'bash');
  assert.equal(detectShell('$a = Get-Process'), 'powershell');
  assert.equal(detectShell('del /s *.tmp'), 'cmd');
});

test('construction', () => {
  assert.equal(build(cmd('tar'), { '-x': true, '-z': true, '-f': 'a.tgz' }).text, 'tar -xzf a.tgz');
  assert.equal(build(cmd('find'), { path: ['.'], '-name': '*.txt' }).text, "find . -name '*.txt'");
  assert.equal(build(cmd('rm'), { files: ["l'été.txt", '-f'] }).text, "rm -- 'l'\\''été.txt' -f");
  assert.equal(build(cmd('cp'), { source: ['~/Mes photos/*.jpg'], dest: '/tmp' }).text, 'cp ~/Mes\\ photos/*.jpg /tmp');
  assert.equal(build(cmd('Copy-Item'), { path: ['a b', 'c'], dest: 'D:\\x', '-Recurse': true }).text, "Copy-Item -Path 'a b', c -Destination D:\\x -Recurse");
  assert.equal(build(cmd('Stop-Process'), { '-Name': 'notepad' }).missing.length, 0);
  assert.equal(build(cmd('tar'), {}).missing.length, 2);
});

test('toute commande construite est expliquée entièrement', () => {
  for (const c of commands) {
    for (const option of c.options.filter((o) => !o.explainOnly)) {
      const values = { [option.flags[0]]: option.value ? (option.value.choices ? option.value.choices[0][0] : option.value.placeholder) : true };
      for (const a of c.args.filter((x) => x.required)) values[a.name] = a.many ? ['un', 'deux'] : ({ mode: '644', command: 'ls' })[a.name] || 'trois';
      const { text } = build(c, values);
      assert.ok(explain(text, c.shell).complete, text);
    }
  }
});

test('les commandes construites fonctionnent vraiment dans bash', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bash-help-'));
  const run = (name, values) => execFileSync('bash', ['-c', build(cmd(name), values).text], { cwd: dir, encoding: 'utf8' });
  try {
    run('mkdir', { '-p': true, dirs: ["l'été 2026/a", 'out'] });
    fs.writeFileSync(path.join(dir, "l'été 2026/a/note $1.txt"), 'bonjour erreur\n');
    assert.match(run('grep', { '-r': true, '-n': true, '--include': '*.txt', pattern: 'erreur', files: ['.'] }), /note \$1\.txt:1:/);
    assert.match(run('find', { path: ['.'], '-maxdepth': '3', '-type': 'f', '-name': '*.txt' }), /note \$1/);
    run('tar', { '-c': true, '-z': true, '-f': 'mon archive.tgz', files: ["l'été 2026"] });
    run('tar', { '-x': true, '-z': true, '-f': 'mon archive.tgz', '-C': 'out' });
    assert.ok(fs.existsSync(path.join(dir, "out/l'été 2026/a/note $1.txt")));
    run('cp', { source: ["l'été 2026/a/*.txt"], dest: 'copie.txt' });
    run('chmod', { mode: '-w', files: ['copie.txt'] });
    run('mv', { '-n': true, source: ['copie.txt'], dest: '-bizarre.txt' });
    run('rm', { '-f': true, files: ['-bizarre.txt'] });
    assert.ok(!fs.existsSync(path.join(dir, '-bizarre.txt')));
    run('echo', { text: "c'est $HOME", '>': 'mes notes.txt' });
    assert.equal(fs.readFileSync(path.join(dir, 'mes notes.txt'), 'utf8'), "c'est $HOME\n");
    run('sed', { '-i': true, script: 's/est/était/g', files: ['mes notes.txt'] });
    assert.match(run('head', { '-n': '1', files: ['mes notes.txt'] }), /c'était/);
    run('ip address show', { '-br': true, '-4': true });
    run('ss', { '-t': true, '-l': true, '-n': true });
    run('touch', { '-d': '2026-12-25 10:00', files: ['a b'] });
    run('git init', { '-b': 'main', dir: 'mon projet' });
    const git = (name, values) => execFileSync('bash', ['-c', build(cmd(name), values).text], { cwd: path.join(dir, 'mon projet'), encoding: 'utf8', stdio: 'pipe' });
    git('git config', { key: 'user.name', value: 'Test Essai' });
    git('git config', { key: 'user.email', value: 'test@example.com' });
    for (const n of ['1', '2']) {
      fs.writeFileSync(path.join(dir, 'mon projet/a.txt'), n);
      git('git add', { '-A': true });
      git('git commit', { '-m': `l'essai ${n}` });
    }
    git('git reset', { '--hard': true, commit: 'HEAD~1' });
    assert.match(git('git log', { '--oneline': true, '-n': '5' }), /^\w+ l'essai 1\n$/);
    git('git switch', { '-c': true, branch: 'nouvelle' });
    assert.match(git('git branch', {}), /\* nouvelle/);
    run('ls', { '-l': true, '-h': true, '-t': true });
    run('du', { '-h': true, '-d': '1', path: ['.'] });
    run('ps', { '-e': true, '-f': true, '--sort': '-%cpu' });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
