// Git, Docker et tâches planifiées. Le format est décrit en tête de commands.js.
(function (root) {
  const data = typeof module === 'object' && module.exports ? require('./linux.js') : root.BashHelpData;
  const { o, val, hidden, danger, warn, c, arg, must, many } = data.helpers;

  const GIT = 'Git';
  const DOCKER = 'Docker';
  const CRON = 'Tâches planifiées';
  const list = { many: true };

  // ---------- Git ----------

  const git = (sub, summary, keywords, options = [], args = [], extra = {}) =>
    c(GIT, `git ${sub}`, summary, keywords, options, args, { man: `git-${sub.split(' ')[0]}`, ...extra });
  const remote = arg('remote', 'Dépôt distant', 'origin');
  const branch = (extra) => arg('branch', 'Branche', 'main', extra);
  const lost = (text) => [danger(text)];

  const gitCommands = [
    git('init', 'Crée un dépôt Git dans un dossier.', 'créer nouveau projet dépôt', [
      o('-b --initial-branch', 'Nom de la première branche', val('branche', 'main')),
    ], [arg('dir', 'Dossier (actuel par défaut)', 'mon-projet')]),
    git('clone', 'Télécharge un dépôt existant.', 'télécharger copier projet github', [
      o('-b --branch', 'Branche à utiliser', val('branche', 'main')),
      o('--depth', 'Nombre de versions récentes à télécharger', val('nombre', '1')),
      o('--recurse-submodules', 'Inclut les sous-modules', hidden),
    ], [arg('url', 'Adresse du dépôt', 'https://github.com/nom/projet.git', must), arg('dir', 'Dossier à créer', 'projet')]),
    git('status', 'Affiche les fichiers modifiés.', 'état changements modifiés', [
      o('-s --short', 'Affichage court'), o('-b --branch', 'Affiche aussi la branche', hidden),
    ]),
    git('add', 'Prépare des fichiers pour le prochain commit.', 'ajouter préparer fichiers', [
      o('-A --all', 'Tous les changements'),
      o('-p --patch', 'Choisit les changements un par un'),
      o('-u --update', 'Seulement les fichiers déjà suivis'),
    ], [arg('files', 'Fichiers', '.', many)], { needs: [{ any: ['files', '-A', '-p', '-u'], msg: 'indiquez des fichiers, ou cochez -A' }] }),
    git('commit', 'Enregistre les changements préparés.', 'enregistrer valider version sauvegarder', [
      o('-m --message', 'Message', val('message', 'Corrige le menu')),
      o('-a --all', 'Inclut tous les fichiers suivis modifiés'),
      o('--amend', 'Remplace le dernier commit'),
      o('--no-edit', 'Garde le même message (avec --amend)', hidden),
    ], [arg('files', 'Fichiers', '', { ...many, explainOnly: true })], {
      check: (x) => (x.has('--amend') ? [warn('Réécrit le dernier commit : à éviter s\'il est déjà envoyé.')] : []),
    }),
    git('push', 'Envoie vos commits vers le dépôt distant.', 'envoyer publier github', [
      o('-u --set-upstream', 'Retient cette branche pour les prochains envois'),
      o('--force-with-lease', 'Remplace la branche distante, sauf si quelqu\'un l\'a modifiée', { group: 'force' }),
      o('-f --force', 'Remplace la branche distante', { group: 'force', warn: 'Les commits des autres personnes sur cette branche peuvent être perdus.' }),
      o('--tags', 'Envoie aussi les étiquettes'),
      o('-d --delete', 'Supprime la branche distante', { ...hidden, warn: 'La branche sera supprimée sur le dépôt distant.' }),
    ], [remote, branch({ many: true, one: true })], {
      check: (x) => (x.args('branch').some((b) => /^[+:]./.test(b)) ? lost('« + » force l\'envoi et « : » supprime la branche distante.') : []),
    }),
    git('pull', 'Récupère et fusionne les commits distants.', 'récupérer télécharger mettre à jour', [
      o('-r --rebase', 'Replace vos commits après ceux récupérés', { attached: true, group: 'mode' }),
      o('--ff-only', 'Refuse s\'il faut fusionner', { group: 'mode' }),
    ], [remote, branch()]),
    git('fetch', 'Récupère les commits distants, sans toucher à vos fichiers.', 'récupérer télécharger', [
      o('--all', 'Tous les dépôts distants'), o('-p --prune', 'Oublie les branches distantes supprimées'),
    ], [remote, branch()]),
    git('log', 'Affiche l\'historique.', 'historique commits anciens', [
      o('--oneline', 'Une ligne par commit'),
      o('--graph', 'Dessine les branches'),
      o('--all', 'Toutes les branches'),
      o('-n --max-count', 'Nombre de commits', val('nombre', '10')),
      o('--stat', 'Affiche les fichiers changés'),
      o('-p --patch', 'Affiche le détail des changements'),
      o('--author', 'Seulement cette personne', val('nom', 'marie')),
      o('--since', 'Depuis', val('date', '1 week ago')),
    ], [arg('what', 'Branche ou fichiers', 'main', { ...list, one: true })], { number: '-n' }),
    git('diff', 'Affiche les changements en détail.', 'différence changements comparer', [
      o('--staged --cached', 'Changements préparés pour le commit'),
      o('--stat', 'Résumé par fichier'),
      o('--name-only', 'Seulement les noms des fichiers'),
    ], [arg('what', 'Fichiers, branches ou commits à comparer', 'main', list)]),
    git('branch', 'Affiche, crée ou supprime des branches.', 'branche créer supprimer liste', [
      o('-a --all', 'Affiche aussi les branches distantes'),
      o('-r --remotes', 'Seulement les branches distantes', hidden),
      o('-v --verbose', 'Affiche le dernier commit'),
      o('-m --move', 'Renomme la branche', { group: 'action' }),
      o('-d --delete', 'Supprime la branche si elle est fusionnée', { group: 'action' }),
      o('-D', 'Supprime la branche, même non fusionnée', { group: 'action', warn: 'Les commits présents seulement dans cette branche seront perdus.' }),
    ], [branch({ placeholder: 'nouvelle-page' }), arg('start', 'Point de départ, ou nouveau nom avec -m', 'main')]),
    git('switch', 'Change de branche.', 'changer branche créer', [
      o('-c --create', 'Crée la branche'),
      o('--discard-changes -f', 'Abandonne les modifications en cours', { ...hidden, warn: 'Les modifications non enregistrées seront perdues.' }),
    ], [branch(must), arg('start', 'Point de départ (avec -c)', 'main')]),
    git('checkout', 'Change de branche, ou restaure des fichiers.', '', [
      o('-b', 'Crée la branche'),
      o('-f --force', 'Abandonne les modifications en cours', { warn: 'Les modifications non enregistrées seront perdues.' }),
    ], [arg('what', 'Branche, commit ou fichiers', '', list)], {
      explainOnly: true, // git switch et git restore sont plus clairs
      check: (x) => (x.order.includes('--') || x.args('what').includes('.') ? lost('Les modifications non enregistrées de ces fichiers seront perdues.') : []),
    }),
    git('merge', 'Fusionne une branche dans la branche actuelle.', 'fusionner branche', [
      o('--no-ff', 'Crée toujours un commit de fusion'),
      o('--squash', 'Regroupe tous les changements, sans faire le commit'),
      o('--abort', 'Annule une fusion en cours', { replaces: 'branch' }),
    ], [branch({ ...must, placeholder: 'nouvelle-page' })]),
    git('rebase', 'Replace vos commits à la suite d\'une autre branche.', 'réécrire historique', [
      o('-i --interactive', 'Choisit quoi faire de chaque commit'),
      o('--continue', 'Continue après un conflit', { group: 'suite', replaces: 'branch' }),
      o('--abort', 'Annule l\'opération en cours', { group: 'suite', replaces: 'branch' }),
    ], [branch(must)], {
      check: (x) => (x.has('--abort') || x.has('--continue') ? [] : [warn('Réécrit l\'historique : à éviter sur des commits déjà envoyés.')]),
    }),
    git('restore', 'Annule les modifications de fichiers.', 'annuler restaurer fichier', [
      o('-S --staged', 'Retire du prochain commit, sans perdre les modifications'),
      o('-s --source', 'Reprend la version de ce commit', val('commit', 'HEAD~1')),
      o('-W --worktree', 'Restaure le fichier lui-même', hidden),
    ], [arg('files', 'Fichiers', 'index.html', { ...must, ...many })], {
      check: (x) => (x.has('-S') && !x.has('-W') ? [] : lost('Les modifications non enregistrées de ces fichiers seront perdues.')),
    }),
    git('reset', 'Revient à un commit précédent.', 'annuler revenir arrière commit', [
      o('--soft', 'Garde les changements, prêts pour un commit', { group: 'mode' }),
      o('--mixed', 'Garde les changements dans les fichiers (par défaut)', { group: 'mode' }),
      o('--hard', 'Supprime les changements', { group: 'mode', warn: 'Les modifications non enregistrées seront perdues.' }),
    ], [arg('commit', 'Commit où revenir', 'HEAD~1', { ...list, one: true })]),
    git('revert', 'Annule un commit en créant un commit inverse.', 'annuler commit envoyé', [
      o('--no-edit', 'Garde le message proposé'), o('-n --no-commit', 'Sans créer le commit', hidden),
    ], [arg('commit', 'Commit à annuler', 'HEAD', { ...must, ...list, one: true })]),
    git('stash push', 'Met de côté les modifications en cours.', 'mettre de côté pause', [
      o('-m --message', 'Note', val('note', 'menu en cours')),
      o('-u --include-untracked', 'Inclut les nouveaux fichiers'),
    ], [arg('files', 'Fichiers', '', { ...many, explainOnly: true })], { bareAliases: ['git stash'] }),
    git('stash pop', 'Reprend les modifications mises de côté.', 'reprendre mettre de côté', [], [arg('stash', 'Élément à reprendre', 'stash@{0}')]),
    git('stash list', 'Liste les modifications mises de côté.', 'mettre de côté'),
    git('remote', 'Affiche les dépôts distants.', 'dépôt distant adresse github', [o('-v --verbose', 'Affiche les adresses')], [], { bareAliases: ['git remote'] }),
    git('remote add', 'Relie le projet à un dépôt distant.', 'dépôt distant relier github', [],
      [arg('name', 'Nom', 'origin', must), arg('url', 'Adresse', 'https://github.com/nom/projet.git', must)]),
    git('config', 'Affiche ou change un réglage de Git.', 'réglage nom email configurer', [
      o('--global', 'Pour tous vos projets'), o('-l --list', 'Affiche tous les réglages', { replaces: 'key' }),
    ], [arg('key', 'Réglage', 'user.name', { ...must, suggestions: [['user.name', 'votre nom'], ['user.email', 'votre e-mail']] }), arg('value', 'Valeur', 'Marie')]),
    git('clean', 'Supprime les fichiers que Git ne suit pas.', 'supprimer nettoyer', [
      o('-n --dry-run', 'Simulation : montre ce qui serait supprimé', { group: 'mode' }),
      o('-f --force', 'Supprime vraiment', { group: 'mode' }),
      o('-d', 'Inclut les dossiers'),
      o('-x', 'Inclut les fichiers ignorés (.gitignore)'),
    ], [arg('files', 'Dossiers', '', { ...many, explainOnly: true })], {
      needs: [{ any: ['-n', '-f'], msg: 'choisissez -n ou -f' }],
      check: (x) => (x.has('-f') && !x.has('-n') ? lost('Ces fichiers ne pourront pas être récupérés avec Git. Essayez d\'abord avec -n.') : []),
    }),
  ];

  // ---------- Docker ----------

  const docker = (sub, summary, keywords, options = [], args = [], extra = {}) =>
    c(DOCKER, `docker ${sub}`, summary, keywords, options, args, { man: `docker-${sub.replace(/ /g, '-')}`, ...extra });
  const container = arg('container', 'Conteneurs', 'web', { ...must, ...list });
  const all = o('-a --all', 'Inclut les conteneurs arrêtés');
  const quiet = o('-q --quiet', 'Seulement les numéros');
  const follow = o('-f --follow', 'Affiche les nouvelles lignes en direct (Ctrl+C pour arrêter)');
  const tty = [o('-i --interactive', 'Permet de taper dans le conteneur'), o('-t --tty', 'Ouvre un terminal')];
  const inside = (placeholder) => arg('command', 'Commande à lancer dans le conteneur', placeholder, { remote: 'exec', raw: true });
  const compose = (sub, summary, keywords, options = [], extra = {}) =>
    docker(`compose ${sub}`, summary, keywords, options, [arg('services', 'Services (tous par défaut)', 'web', list)], { aliases: [`docker-compose ${sub}`], ...extra });

  const dockerCommands = [
    docker('run', 'Crée et démarre un conteneur.', 'lancer créer démarrer conteneur image', [
      o('-d --detach', 'En arrière-plan'),
      ...tty,
      o('--rm', 'Supprime le conteneur une fois arrêté'),
      o('--name', 'Nom du conteneur', val('nom', 'web')),
      o('-p --publish', 'Port de la machine:port du conteneur', val('ports', '8080:80', { many: true })),
      o('-v --volume', 'Dossier de la machine:dossier du conteneur', val('dossiers', '/srv/site:/data', { many: true })),
      o('-e --env', 'Variable d\'environnement', val('variable', 'MODE=test', { many: true })),
      o('--env-file', 'Fichier de variables', { ...hidden, ...val('fichier') }),
      o('--network', 'Réseau Docker', { ...hidden, ...val('réseau') }),
      o('-w --workdir', 'Dossier de travail', { ...hidden, ...val('dossier') }),
      o('-u --user', 'Utilisateur', { ...hidden, ...val('utilisateur') }),
      o('--entrypoint', 'Remplace le programme de démarrage', { ...hidden, ...val('programme') }),
      o('--restart', 'Redémarrage automatique', val('quand', '', { choices: [['unless-stopped', 'sauf si arrêté à la main'], ['always', 'toujours'], ['on-failure', 'en cas d\'erreur']] })),
      o('--privileged', 'Accès complet à la machine', { ...hidden, warn: 'Le conteneur peut prendre le contrôle de la machine.' }),
    ], [arg('image', 'Image', 'nginx', must), inside('')], {
      check(x) {
        const out = [];
        if (x.args('-v').some((v) => /^\/:|docker\.sock/.test(v))) out.push(danger('Ce dossier partagé donne au conteneur le contrôle de la machine.'));
        if (x.args('-p').some((p) => !/^(127\.|localhost:)/.test(p))) out.push(warn('Ce port sera accessible depuis le réseau, même si ufw le bloque. Pour un usage local : 127.0.0.1:8080:80.'));
        return out;
      },
    }),
    docker('ps', 'Affiche les conteneurs.', 'liste conteneurs', [all, quiet], [], { aliases: ['docker container ls'] }),
    docker('exec', 'Lance une commande dans un conteneur démarré.', 'entrer terminal conteneur bash', [
      ...tty, o('-u --user', 'Utilisateur', { ...hidden, ...val('utilisateur') }), o('-w --workdir', 'Dossier de travail', { ...hidden, ...val('dossier') }),
      o('-e --env', 'Variable d\'environnement', { ...hidden, ...val('variable') }), o('-d --detach', 'En arrière-plan', hidden),
    ], [arg('container', 'Conteneur', 'web', must), { ...inside('bash'), required: true }]),
    docker('logs', 'Affiche les messages d\'un conteneur.', 'journal erreurs messages', [
      follow, o('-n --tail', 'Nombre de lignes', val('lignes', '50')), o('-t --timestamps', 'Affiche l\'heure'), o('--since', 'Depuis', { ...hidden, ...val('durée') }),
    ], [arg('container', 'Conteneur', 'web', must)]),
    docker('start', 'Démarre des conteneurs arrêtés.', 'démarrer lancer', [], [container]),
    docker('stop', 'Arrête des conteneurs.', 'arrêter', [], [container]),
    docker('restart', 'Redémarre des conteneurs.', 'redémarrer relancer', [], [container]),
    docker('rm', 'Supprime des conteneurs.', 'supprimer effacer', [
      o('-f --force', 'Même s\'ils sont démarrés'), o('-v --volumes', 'Supprime aussi leurs volumes anonymes', { warn: 'Les données de ces volumes seront perdues.' }),
    ], [container], { check: () => [warn('Les fichiers créés dans le conteneur, hors volumes, seront perdus.')] }),
    docker('images', 'Affiche les images téléchargées.', 'liste images', [o('-a --all', 'Inclut les images intermédiaires', hidden), quiet],
      [arg('name', 'Nom à filtrer', 'nginx')], { aliases: ['docker image ls'] }),
    docker('pull', 'Télécharge une image.', 'télécharger mettre à jour image', [], [arg('image', 'Image', 'nginx:latest', must)]),
    docker('rmi', 'Supprime des images.', 'supprimer image', [o('-f --force', 'Force la suppression')],
      [arg('images', 'Images', 'nginx', { ...must, ...list })], { aliases: ['docker image rm'] }),
    docker('build', 'Fabrique une image à partir d\'un Dockerfile.', 'construire créer image dockerfile', [
      o('-t --tag', 'Nom de l\'image', val('nom', 'mon-site:1.0')),
      o('-f --file', 'Dockerfile à utiliser', val('fichier', 'Dockerfile')),
      o('--no-cache', 'Refait toutes les étapes'),
    ], [arg('path', 'Dossier du projet', '.', must)]),
    docker('stats', 'Affiche la mémoire et le processeur utilisés.', 'mémoire processeur', [o('--no-stream', 'Une seule mesure')],
      [arg('container', 'Conteneurs', 'web', list)]),
    docker('volume ls', 'Affiche les volumes (données conservées).', 'liste volumes données', [quiet]),
    docker('volume rm', 'Supprime des volumes.', 'supprimer volume données', [], [arg('volumes', 'Volumes', 'donnees', { ...must, ...list })],
      { check: () => lost('Les données de ces volumes seront perdues.') }),
    docker('system df', 'Affiche la place utilisée par Docker.', 'espace disque place'),
    docker('system prune', 'Supprime ce que Docker n\'utilise plus.', 'nettoyer ménage place espace disque', [
      o('-a --all', 'Inclut toutes les images inutilisées'),
      o('--volumes', 'Inclut les volumes inutilisés', { warn: 'Les données des volumes inutilisés seront perdues.' }),
      o('-f --force', 'Sans demander de confirmation'),
    ], [], { check: () => [warn('Tous les conteneurs arrêtés seront supprimés.')] }),
    compose('up', 'Démarre les services du fichier compose.', 'démarrer lancer services', [
      o('-d --detach', 'En arrière-plan'), o('--build', 'Refait les images avant'),
    ]),
    compose('down', 'Arrête et supprime les conteneurs du fichier compose.', 'arrêter supprimer services', [
      o('-v --volumes', 'Supprime aussi les volumes', { warn: 'Les données des volumes seront perdues.' }),
    ]),
    compose('ps', 'Affiche les services du fichier compose.', 'liste services', [all]),
    compose('logs', 'Affiche les messages des services.', 'journal erreurs', [follow, o('-n --tail', 'Nombre de lignes', val('lignes', '50'))]),
    compose('pull', 'Télécharge les nouvelles versions des images.', 'mettre à jour télécharger'),
  ];

  // ---------- Tâches planifiées ----------

  const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const DAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
  const numbered = (names, from) => names.map((n, i) => [String(i + from), n]);

  const cronCommands = [
    c(CRON, 'ligne crontab', 'Prépare une tâche répétée, à coller dans « crontab -e ».', 'cron planifier programmer automatique tâche répéter heure', [
      o('minute', 'Minute (*/10 = toutes les 10 minutes)', val('minute', '0')),
      o('heure', 'Heure (*/2 = toutes les 2 heures)', val('heure', '3')),
      o('jour', 'Jour du mois', val('jour', '1')),
      o('mois', 'Mois', val('mois', '', { choices: numbered(MONTHS, 1) })),
      o('semaine', 'Jour de la semaine', val('jour', '', { choices: [['1-5', 'du lundi au vendredi'], ...numbered(DAYS.slice(1), 1)] })),
    ], [arg('command', 'Commande à lancer (chemins complets)', '/home/marie/sauvegarde.sh', must)], {
      // Un champ vide vaut « chaque », sauf une minute ou une heure sous un réglage plus large : 0.
      format(get) {
        const day = get('jour') || get('semaine') || get('mois');
        const hour = get('heure') || (day && !get('minute')?.includes('*') ? '0' : '*');
        const minute = get('minute') || (hour === '*' ? '*' : '0');
        const fields = [minute, hour, get('jour') || (get('mois') && !get('semaine') ? '1' : '*'), get('mois') || '*', get('semaine') || '*'];
        return [...fields.map((f) => f.replace(/\s/g, '')), (get('command') || '').replace(/\\?%/g, '\\%')].join(' ');
      },
    }),
    c(CRON, 'crontab', 'Affiche ou modifie vos tâches planifiées.', 'cron planifier programmer automatique liste', [
      o('-e', 'Modifie les tâches', { group: 'action' }),
      o('-l', 'Affiche les tâches', { group: 'action' }),
      o('-r', 'Supprime toutes les tâches', { group: 'action', warn: 'Toutes vos tâches planifiées seront effacées.' }),
      o('-i', 'Demande confirmation (avec -r)', hidden),
      o('-u', 'Tâches de cet utilisateur (avec sudo)', val('utilisateur', 'marie')),
    ], [arg('file', 'Fichier qui remplace toutes les tâches', '', { explainOnly: true })], {
      needs: [{ any: ['-e', '-l', '-r'], msg: 'choisissez modifier, afficher ou supprimer' }],
      check: (x) => (x.args('file').length ? [warn('Remplace toutes vos tâches planifiées actuelles.')] : []),
    }),
  ];

  const shell = c('Système et disques', 'bash', 'Ouvre un terminal bash, ou lance un script.', 'script lancer exécuter terminal', [
    o('-x', 'Affiche chaque commande lancée'),
    o('-c', 'Lance ce texte comme une commande', { ...hidden, value: { label: 'commande', script: true }, replaces: 'script' }),
    o('-l --login', 'Charge la configuration de connexion', hidden),
  ], [arg('script', 'Script', 'script.sh'), arg('args', 'Valeurs transmises au script', '', { many: true, one: true })], { aliases: ['sh'] });

  gitCommands.push(
    git('tag', 'Liste les étiquettes, ou en pose une sur un commit (v1.0…).', 'étiquette version marquer publier release', [
      o('-a --annotate', 'Étiquette complète, avec auteur et date'),
      o('-m', 'Message (avec -a)', val('message', 'Version 1.0')),
      o('-l --list', 'Liste les étiquettes', { replaces: 'name' }),
      o('-d --delete', 'Supprime l\'étiquette', hidden),
    ], [arg('name', 'Étiquette', 'v1.0'), arg('commit', 'Commit (le dernier par défaut)', 'HEAD')]),
    git('show', 'Affiche un commit et ses changements.', 'voir commit détails changements', [
      o('--stat', 'Seulement la liste des fichiers modifiés', { group: 'detail' }),
      o('--name-only', 'Seulement les noms des fichiers', { group: 'detail' }),
    ], [arg('commit', 'Commit (le dernier par défaut)', 'HEAD', list)]),
    git('cherry-pick', 'Recopie un commit d\'une autre branche ici.', 'recopier commit appliquer branche', [
      o('-x', 'Note l\'origine dans le message'),
      o('-n --no-commit', 'Applique sans créer le commit', hidden),
      o('--continue', 'Continue après un conflit', { group: 'suite', replaces: 'commits' }),
      o('--abort', 'Annule l\'opération en cours', { group: 'suite', replaces: 'commits' }),
    ], [arg('commits', 'Commits', 'a1b2c3d', { ...must, ...list })]),
  );

  const inContainer = (v) => (/^[\w.-]+:/.test(v) ? 'dans le conteneur' : null);
  dockerCommands.push(
    docker('inspect', 'Affiche tous les réglages d\'un conteneur ou d\'une image.', 'détails réglages adresse ip conteneur', [
      o('-f --format', 'Affiche seulement', { ...hidden, ...val('modèle') }),
    ], [arg('names', 'Conteneurs ou images', 'web', { ...must, ...list })]),
    docker('cp', 'Copie des fichiers entre la machine et un conteneur.', 'copier fichier conteneur transférer', [
      o('-a --archive', 'Conserve propriétaire et droits', hidden),
    ], [
      arg('source', 'Source (conteneur:chemin pour le conteneur)', 'web:/var/log/app.log', { ...must, describe: inContainer }),
      arg('dest', 'Destination', '.', { ...must, describe: inContainer }),
    ]),
  );

  data.commands.push(...gitCommands, ...dockerCommands, ...cronCommands, shell);
  data.categories.push(GIT, DOCKER, CRON);
  data.cronNames = { MONTHS, DAYS };
  if (typeof module === 'object' && module.exports) module.exports = data;
})(globalThis);
