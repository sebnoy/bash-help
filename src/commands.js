// Base de données des commandes. Aucune logique d'analyse ici : voir engine.js.
//
// option : { flags, desc, value?, group?, replaces?, explainOnly?, warn? }
//   value       : l'option attend une valeur ({ label, placeholder, choices, suggestions, optional })
//   group       : une seule option du groupe peut être choisie
//   replaces    : l'option rend cet argument inutile (ex. grep -e remplace le motif)
//   explainOnly : reconnue à l'explication, mais absente du formulaire
//   value.many : l'option peut être répétée
// canEdit, ordered : limites de « Modifier » quand l'ordre des options compte
// arg    : { name, label, required?, many?, glob?, flag? (PowerShell), describe? }
// commande Linux : number (option visée par « -20 »), sudo (administrateur requis), preSub (options avant la
//   sous-commande), bareAliases (raccourcis valables sans autre argument), noDash (n'accepte pas « -- »)
// option : attached (valeur facultative collée : -i.bak), tail (toujours en fin de commande), before (commande lancée avant),
//          persist (ajoute aussi la commande à ~/.bashrc)
// arg    : one (un seul champ dans le formulaire), remote (commande lancée ailleurs : true = par SSH,
//   'exec' = dans un conteneur, 'local' = lancée ici : xargs, watch…), raw (inséré sans guillemets),
//   assign (nom=valeur), expand ($VARIABLE reste active), script (la valeur « nom=commande » est aussi expliquée)
// needs  : [{ any: [clés], when?: clé, msg }] : conditions pour que la commande soit complète
(function (root) {
  const { tr } = typeof module === 'object' && module.exports ? require('./i18n.js') : root.BashHelpI18n;
  const o = (flags, desc, extra = {}) => ({ flags: flags.split(' '), desc, ...extra });
  const val = (label, placeholder = '', extra = {}) => ({ value: { label, placeholder, ...extra } });
  const hidden = { explainOnly: true };
  const danger = (text) => ({ level: 'danger', text });
  const warn = (text) => ({ level: 'warn', text });

  // Cibles dont la suppression ou la modification en masse est presque toujours une erreur.
  const BROAD_UNIX = /^(\/|~|\.{1,2}|\$HOME|\$\{HOME\}|\/(bin|boot|dev|etc|home|lib|lib64|opt|root|sbin|srv|sys|usr|var))?\/?\*?$/;
  const BROAD_WIN = /^([a-z]:|~|\.{1,2}|\$HOME|\$env:\w+|[a-z]:\\(windows|users|program files( \(x86\))?))?[\\/]?\*?$/i;
  const broad = (values, re) => values.filter((v) => v && re.test(v));
  const startsWithVar = (values) => values.filter((v) => /^\$(\w+|\{\w+\})\//.test(v) && !/^\$(HOME|\{HOME\})\//.test(v));

  const WHO = ['le propriétaire', 'le groupe', 'les autres'];
  function describeMode(mode) {
    if (/^[0-7]{3,4}$/.test(mode)) {
      const digits = mode.slice(-3).split('').map(Number);
      const text = digits.map((d, i) => {
        const rights = [d & 4 && 'lire', d & 2 && 'écrire', d & 1 && 'exécuter'].filter(Boolean).map((x) => tr(x));
        return tr(WHO[i]) + tr(' : ') + (rights.join(', ') || tr('aucun droit'));
      }).join(tr(' ; '));
      return text + (mode.length === 4 && mode[0] !== '0' ? tr(' ; plus un droit spécial (setuid, setgid ou sticky)') : '');
    }
    const who = { u: 'le propriétaire', g: 'le groupe', o: 'les autres', a: 'tout le monde' };
    const act = { '+': 'ajoute', '-': 'retire', '=': 'fixe exactement' };
    const what = { r: 'lecture', w: 'écriture', x: 'exécution', X: 'exécution (dossiers surtout)', s: 'setuid/setgid', t: 'sticky' };
    const parts = mode.split(',').map((p) => {
      const m = /^([ugoa]*)([+=-])([rwxXst]*)$/.exec(p);
      if (!m) return null;
      const people = m[1] ? [...m[1]].map((c) => tr(who[c])).join(tr(' et ')) : tr('tout le monde (selon umask)');
      return tr`${tr(act[m[2]])} pour ${people} : ${[...m[3]].map((c) => tr(what[c])).join(', ') || tr('aucun droit')}`;
    });
    return parts.includes(null) ? null : parts.join(tr(' ; '));
  }

  const MODES = [
    ['+x', 'rendre exécutable'], ['644', 'fichier normal'], ['755', 'programme ou dossier'],
    ['600', 'fichier privé'], ['700', 'dossier privé'],
  ];

  const bash = [
    {
      name: 'ls', category: 'Fichiers et dossiers', summary: 'Affiche le contenu d\'un dossier.', keywords: 'lister fichiers dossier afficher voir',
      options: [
        o('-l', 'Affichage détaillé : droits, propriétaire, taille, date'),
        o('-a --all', 'Montre aussi les fichiers cachés'),
        o('-A --almost-all', 'Fichiers cachés aussi, mais sans « . » et « .. »', hidden),
        o('-h --human-readable', 'Tailles lisibles (Ko, Mo, Go), avec -l'),
        o('-t', 'Trie par date, le plus récent en premier', { group: 'tri' }),
        o('-S', 'Trie par taille, le plus gros en premier', { group: 'tri' }),
        o('-r --reverse', 'Inverse l\'ordre du tri'),
        o('-R --recursive', 'Entre aussi dans les sous-dossiers'),
        o('-d --directory', 'Montre le dossier lui-même, pas son contenu'),
        o('-1', 'Un seul nom par ligne'),
        o('-i --inode', 'Affiche le numéro d\'inode', hidden),
        o('--color', 'Colore les noms selon leur type', { ...hidden, ...val('quand', 'auto', { optional: true }) }),
      ],
      args: [{ name: 'path', label: 'Dossier ou fichiers à afficher', placeholder: '~/Documents', many: true, glob: true }],
    },
    {
      name: 'cp', category: 'Fichiers et dossiers', summary: 'Copie des fichiers ou des dossiers.', keywords: 'copier dupliquer sauvegarder',
      options: [
        o('-r -R --recursive', 'Copie les dossiers avec tout leur contenu'),
        o('-a --archive', 'Copie fidèle : dossiers, droits, dates et liens'),
        o('-i --interactive', 'Demande avant d\'écraser un fichier', { group: 'ecrase' }),
        o('-n --no-clobber', 'N\'écrase jamais un fichier existant', { group: 'ecrase' }),
        o('-u --update', 'Copie seulement si la source est plus récente'),
        o('-p', 'Conserve les droits et les dates'),
        o('-v --verbose', 'Affiche chaque fichier copié'),
        o('-f --force', 'Force l\'écriture si la destination est protégée', hidden),
        o('-t --target-directory', 'Dossier de destination', { ...hidden, ...val('dossier'), replaces: 'dest' }),
      ],
      args: [
        { name: 'source', label: 'Fichiers à copier', placeholder: 'photo.jpg', required: true, many: true, glob: true },
        { name: 'dest', label: 'Destination', placeholder: '/media/usb/', required: true },
      ],
    },
    {
      name: 'mv', category: 'Fichiers et dossiers', summary: 'Déplace ou renomme des fichiers.', keywords: 'déplacer renommer bouger',
      options: [
        o('-i --interactive', 'Demande avant d\'écraser un fichier', { group: 'ecrase' }),
        o('-n --no-clobber', 'N\'écrase jamais un fichier existant', { group: 'ecrase' }),
        o('-f --force', 'Écrase sans demander', { group: 'ecrase', warn: 'Les fichiers du même nom à destination seront écrasés sans question.' }),
        o('-u --update', 'Déplace seulement si la source est plus récente'),
        o('-v --verbose', 'Affiche chaque fichier déplacé'),
        o('-t --target-directory', 'Dossier de destination', { ...hidden, ...val('dossier'), replaces: 'dest' }),
      ],
      args: [
        { name: 'source', label: 'Fichiers à déplacer', placeholder: 'ancien.txt', required: true, many: true, glob: true },
        { name: 'dest', label: 'Destination ou nouveau nom', placeholder: 'nouveau.txt', required: true },
      ],
    },
    {
      name: 'rm', category: 'Fichiers et dossiers', summary: 'Supprime des fichiers définitivement, sans corbeille.', keywords: 'supprimer effacer détruire',
      options: [
        o('-r -R --recursive', 'Supprime les dossiers et tout leur contenu'),
        o('-i', 'Demande avant chaque suppression', { group: 'confirme' }),
        o('-I', 'Demande une seule fois si beaucoup de fichiers', { group: 'confirme' }),
        o('-f --force', 'Ne demande rien et ignore les fichiers absents', { group: 'confirme' }),
        o('-d --dir', 'Supprime aussi les dossiers vides'),
        o('-v --verbose', 'Affiche chaque fichier supprimé'),
        o('--no-preserve-root', 'Autorise la suppression de la racine du système', { ...hidden, warn: 'Désactive la protection qui empêche d\'effacer tout le système.' }),
      ],
      args: [{ name: 'files', label: 'Fichiers à supprimer', placeholder: 'vieux.log', required: true, many: true, glob: true }],
      check(c) {
        const out = [];
        const wide = broad(c.args('files'), BROAD_UNIX);
        if (wide.length) out.push(danger(tr`La cible « ${wide.join(' ')} » est très large : vous risquez de tout perdre.`));
        if (startsWithVar(c.args('files')).length) out.push(danger('Si la variable est vide, la suppression part de la racine « / ».'));
        if (c.has('-r') && c.has('-f')) out.push(danger('Supprime des dossiers entiers sans aucune confirmation.'));
        if (!out.length) out.push(warn('Suppression définitive : les fichiers ne vont pas à la corbeille.'));
        return out;
      },
    },
    {
      name: 'mkdir', category: 'Fichiers et dossiers', summary: 'Crée des dossiers.', keywords: 'créer dossier répertoire nouveau',
      options: [
        o('-p --parents', 'Crée aussi les dossiers parents manquants'),
        o('-v --verbose', 'Affiche chaque dossier créé'),
        o('-m --mode', 'Droits d\'accès du dossier', val('droits', '700', { suggestions: MODES.slice(2) })),
      ],
      args: [{ name: 'dirs', label: 'Dossiers à créer', placeholder: 'projets/2026', required: true, many: true }],
    },
    {
      name: 'find', category: 'Fichiers et dossiers', summary: 'Cherche des fichiers selon leur nom, taille, date…', keywords: 'chercher trouver rechercher fichier',
      exact: true, argsFirst: true,
      // L'ordre de ces éléments change le sens de la recherche.
      canEdit: (c) => !['-L', '-not', '-o', '-a', '(', ')', '-exec', '-ok', '-print', '-print0'].some(c.has)
        && (!c.has('-delete') || c.order[c.order.length - 1] === '-delete'),
      options: [
        o('-L', 'Suit les liens symboliques', hidden),
        o('-maxdepth', 'Profondeur maximale de recherche', val('niveaux', '2')),
        o('-mindepth', 'Profondeur minimale de recherche', { ...hidden, ...val('niveaux') }),
        o('-type', 'Type d\'élément cherché', val('type', '', { choices: [['f', 'fichier'], ['d', 'dossier'], ['l', 'lien symbolique']] })),
        o('-name', 'Nom à chercher (majuscules respectées)', { group: 'nom', ...val('nom', '*.txt') }),
        o('-iname', 'Nom à chercher, sans tenir compte des majuscules', { group: 'nom', ...val('nom', '*.jpg') }),
        o('-path', 'Chemin complet à chercher', { ...hidden, ...val('motif') }),
        o('-size', 'Taille : +100M = plus de 100 Mo, -10k = moins de 10 Ko', val('taille', '+100M')),
        o('-mtime', 'Modifié il y a… -7 = moins de 7 jours, +30 = plus de 30 jours', val('jours', '-7')),
        o('-mmin', 'Modifié il y a… en minutes', { ...hidden, ...val('minutes') }),
        o('-newer', 'Plus récent que ce fichier', { ...hidden, ...val('fichier') }),
        o('-perm', 'Avec ces droits d\'accès', { ...hidden, ...val('droits') }),
        o('-user', 'Appartient à cet utilisateur', val('utilisateur', 'marie')),
        o('-empty', 'Seulement les fichiers ou dossiers vides'),
        o('-not !', 'Inverse la condition suivante', hidden),
        o('-o -or', 'OU : l\'une ou l\'autre des conditions', hidden),
        o('-a -and', 'ET : les deux conditions', hidden),
        o('(', 'Début d\'un groupe de conditions', hidden),
        o(')', 'Fin d\'un groupe de conditions', hidden),
        o('-print', 'Affiche les résultats', hidden),
        o('-print0', 'Affiche les résultats, séparés par un caractère nul (pour xargs -0)', hidden),
        o('-exec -execdir', 'Lance cette commande sur chaque résultat', { ...hidden, value: { label: 'commande', command: true } }),
        o('-ok', 'Comme -exec, mais demande avant chaque lancement', { ...hidden, value: { label: 'commande', command: true } }),
        o('-delete', 'Supprime tous les résultats', { warn: 'Supprime définitivement tout ce qui est trouvé. Lancez d\'abord la commande sans -delete.' }),
      ],
      args: [{ name: 'path', label: 'Où chercher', placeholder: '. (dossier actuel)', many: true }],
      check(c) {
        const tests = ['-name', '-iname', '-path', '-type', '-size', '-mtime', '-mmin', '-newer', '-perm', '-user', '-empty'];
        const del = c.order.indexOf('-delete');
        if (del < 0 || c.order.slice(0, del).some((k) => tests.includes(k))) return [];
        return [danger('-delete arrive avant toute condition : tout le contenu du dossier sera supprimé.')];
      },
    },
    {
      name: 'grep', category: 'Texte', summary: 'Cherche du texte dans des fichiers.', keywords: 'chercher texte mot contenu motif', number: '-C',
      options: [
        o('-i --ignore-case', 'Ignore les majuscules'),
        o('-r --recursive', 'Cherche dans tous les sous-dossiers'),
        o('-R --dereference-recursive', 'Comme -r, en suivant les liens', hidden),
        o('-n --line-number', 'Affiche les numéros de ligne'),
        o('-w --word-regexp', 'Mot entier seulement'),
        o('-v --invert-match', 'Montre les lignes qui ne contiennent PAS le texte'),
        o('-l --files-with-matches', 'Affiche seulement les noms des fichiers', { group: 'sortie' }),
        o('-c --count', 'Compte les lignes trouvées', { group: 'sortie' }),
        o('-o --only-matching', 'Affiche seulement la partie trouvée', { group: 'sortie' }),
        o('-F --fixed-strings', 'Texte exact, sans caractères spéciaux', { group: 'motif' }),
        o('-E --extended-regexp', 'Expression régulière étendue', { group: 'motif' }),
        o('-P --perl-regexp', 'Expression régulière Perl', { ...hidden, group: 'motif' }),
        o('-C --context', 'Lignes affichées autour du résultat', val('lignes', '2')),
        o('-A --after-context', 'Lignes affichées après le résultat', { ...hidden, ...val('lignes') }),
        o('-B --before-context', 'Lignes affichées avant le résultat', { ...hidden, ...val('lignes') }),
        o('-q --quiet', 'N\'affiche rien (utile dans un script)', hidden),
        o('-s --no-messages', 'Cache les erreurs de lecture', hidden),
        o('-H --with-filename', 'Affiche le nom du fichier', hidden),
        o('-h --no-filename', 'Cache le nom du fichier', hidden),
        o('--include', 'Seulement ces fichiers', val('fichiers', '*.py')),
        o('--exclude', 'Ignore ces fichiers', { ...hidden, ...val('fichiers') }),
        o('--exclude-dir', 'Ignore ce dossier', val('dossier', 'node_modules')),
        o('--color --colour', 'Colore le texte trouvé', { ...hidden, ...val('quand', '', { optional: true }) }),
        o('-e --regexp', 'Texte à chercher', { ...hidden, ...val('motif'), replaces: 'pattern' }),
        o('-f --file', 'Lit les textes à chercher dans ce fichier', { ...hidden, ...val('fichier'), replaces: 'pattern' }),
      ],
      args: [
        { name: 'pattern', label: 'Texte à chercher', placeholder: 'erreur', required: true },
        { name: 'files', label: 'Fichiers ou dossiers', placeholder: 'journal.log', many: true, glob: true },
      ],
      needs: [{ any: ['files', '-r'], msg: 'indiquez un fichier, ou cochez -r' }],
    },
    {
      name: 'tar', category: 'Archives', summary: 'Crée ou extrait une archive (.tar, .tar.gz…).', keywords: 'archive compresser décompresser extraire zip gz',
      bareFirst: true, mergeLast: '-f',
      options: [
        o('-x --extract --get', 'Extrait l\'archive', { group: 'action' }),
        o('-c --create', 'Crée une archive', { group: 'action' }),
        o('-t --list', 'Affiche le contenu sans extraire', { group: 'action' }),
        o('-z --gzip', 'Compression gzip (.tar.gz, .tgz)', { group: 'compression' }),
        o('-j --bzip2', 'Compression bzip2 (.tar.bz2)', { group: 'compression' }),
        o('-J --xz', 'Compression xz (.tar.xz)', { group: 'compression' }),
        o('-v --verbose', 'Affiche chaque fichier traité'),
        o('-p --preserve-permissions', 'Conserve les droits d\'accès', hidden),
        o('-k --keep-old-files', 'N\'écrase pas les fichiers existants'),
        o('-f --file', 'Fichier d\'archive', val('archive', 'archive.tar.gz')),
        o('-C --directory', 'Se place d\'abord dans ce dossier', val('dossier', '/tmp')),
        o('--exclude', 'Ignore ces fichiers', val('fichiers', '*.log')),
        o('--strip-components', 'Retire les premiers niveaux de dossiers', { ...hidden, ...val('niveaux') }),
      ],
      args: [{ name: 'files', label: 'Fichiers à archiver (ou à extraire)', placeholder: 'mon-dossier', many: true, glob: true }],
      needs: [
        { any: ['-x', '-c', '-t'], msg: 'choisissez extraire, créer ou afficher' },
        { any: ['-f'], msg: 'indiquez le fichier d\'archive' },
        { any: ['files'], when: '-c', msg: 'indiquez les fichiers à archiver' },
      ],
    },
    {
      name: 'chmod', category: 'Droits et utilisateurs', summary: 'Change les droits d\'accès d\'un fichier.', keywords: 'droits permissions exécutable accès',
      positional: /^-[rwxXst]+$/,
      options: [
        o('-R --recursive', 'Applique aussi à tout le contenu des dossiers'),
        o('-v --verbose', 'Affiche chaque fichier traité'),
        o('-c --changes', 'Affiche seulement les changements', hidden),
        o('--reference', 'Copie les droits de ce fichier', { ...hidden, ...val('fichier'), replaces: 'mode' }),
      ],
      args: [
        { name: 'mode', label: 'Droits', placeholder: '+x', required: true, suggestions: MODES, describe: describeMode },
        { name: 'files', label: 'Fichiers', placeholder: 'script.sh', required: true, many: true, glob: true },
      ],
      check(c) {
        const out = [];
        if (/^0?777$/.test(c.args('mode')[0] || '')) out.push(danger('777 permet à tout le monde de modifier ces fichiers.'));
        if (c.has('-R') && broad(c.args('files'), BROAD_UNIX).length) out.push(danger('Changer les droits d\'une cible aussi large peut rendre le système inutilisable.'));
        return out;
      },
    },
    {
      name: 'du', category: 'Système et disques', summary: 'Mesure la place occupée par des dossiers.', keywords: 'taille espace disque place',
      options: [
        o('-h --human-readable', 'Tailles lisibles (Ko, Mo, Go)'),
        o('-s --summarize', 'Seulement le total de chaque élément', { group: 'detail' }),
        o('-d --max-depth', 'Nombre de niveaux détaillés', { group: 'detail', ...val('niveaux', '1') }),
        o('-a --all', 'Montre aussi les fichiers', { group: 'detail' }),
        o('-c --total', 'Ajoute un total général'),
        o('-x --one-file-system', 'Reste sur le même disque'),
        o('--exclude', 'Ignore ces fichiers', val('fichiers', '*.iso')),
      ],
      args: [{ name: 'path', label: 'Dossiers à mesurer', placeholder: '~/Téléchargements', many: true, glob: true }],
    },
    {
      name: 'ps', category: 'Système et disques', summary: 'Affiche les programmes en cours.', keywords: 'processus programmes lancés pid',
      bareFirst: true, same: { '-aux': 'aux' },
      bare: {
        a: 'Processus de tous les utilisateurs', u: 'Affichage détaillé : utilisateur, processeur, mémoire',
        x: 'Inclut les processus sans terminal', f: 'Affichage en arbre', w: 'Lignes plus larges',
      },
      options: [
        o('-e -A', 'Tous les processus'),
        o('-f', 'Affichage détaillé'),
        o('-u --user', 'Processus de cet utilisateur', val('utilisateur', 'marie')),
        o('-C', 'Processus portant ce nom', val('nom', 'firefox')),
        o('-p --pid', 'Ce numéro de processus', { ...hidden, ...val('PID') }),
        o('-o --format', 'Colonnes à afficher', { ...hidden, ...val('colonnes') }),
        o('--forest', 'Affichage en arbre'),
        o('--sort', 'Trie les résultats', val('colonne', '', { choices: [['-%cpu', 'processeur'], ['-%mem', 'mémoire'], ['pid', 'numéro']] })),
      ],
      args: [{ name: 'pid', label: 'Numéros de processus', many: true, explainOnly: true }],
    },
    {
      name: 'kill', category: 'Système et disques', summary: 'Arrête un programme à partir de son numéro (PID).', keywords: 'arrêter tuer fermer processus bloqué',
      exact: true,
      options: [
        o('-15 -TERM -SIGTERM', 'Demande un arrêt propre (par défaut)', { group: 'signal' }),
        o('-9 -KILL -SIGKILL', 'Force l\'arrêt immédiat', { group: 'signal', warn: 'Le programme n\'a pas le temps d\'enregistrer son travail.' }),
        o('-2 -INT -SIGINT', 'Interrompt, comme Ctrl+C', { group: 'signal' }),
        o('-1 -HUP -SIGHUP', 'Recharge la configuration (services)', { group: 'signal' }),
        o('-19 -STOP -SIGSTOP', 'Met en pause', { group: 'signal' }),
        o('-18 -CONT -SIGCONT', 'Reprend après une pause', { group: 'signal' }),
        o('-s', 'Signal à envoyer', { ...hidden, ...val('signal') }),
        o('-l', 'Affiche la liste des signaux', { ...hidden, replaces: 'pid' }),
      ],
      args: [{ name: 'pid', label: 'Numéros de processus (PID)', placeholder: '1234', required: true, many: true }],
      check: (c) => (c.args('pid').includes('-1') ? [danger('-1 vise tous vos processus à la fois.')] : []),
    },
  ];

  const whatIf = o('-WhatIf', 'Simulation : montre ce qui serait fait, sans rien changer');
  const confirm = o('-Confirm', 'Demande avant chaque action');
  const filters = [
    o('-Filter', 'Seulement les noms correspondant à ce filtre', val('filtre', '*.txt')),
    o('-Include', 'Seulement ces éléments', { ...hidden, ...val('noms') }),
    o('-Exclude', 'Ignore ces éléments', val('noms', '*.log')),
    o('-LiteralPath', 'Chemin exact, sans caractères spéciaux', { ...hidden, ...val('chemin'), replaces: 'path' }),
  ];

  const powershell = [
    {
      name: 'Get-ChildItem', aliases: ['gci', 'ls', 'dir'], summary: 'Affiche le contenu d\'un dossier.', keywords: 'lister fichiers dossier chercher trouver',
      positional: ['path', '-Filter'],
      options: [
        o('-Recurse -s', 'Entre aussi dans les sous-dossiers'),
        o('-Depth', 'Nombre maximal de niveaux de sous-dossiers', val('niveaux', '2')),
        o('-File -af', 'Seulement les fichiers', { group: 'type' }),
        o('-Directory -ad', 'Seulement les dossiers', { group: 'type' }),
        o('-Force', 'Montre aussi les fichiers cachés'),
        o('-Hidden -ah', 'Seulement les fichiers cachés', hidden),
        o('-Name', 'Affiche seulement les noms'),
        ...filters,
      ],
      args: [{ name: 'path', flag: '-Path', label: 'Dossier à afficher', placeholder: 'C:\\Users', many: true }],
    },
    {
      name: 'Copy-Item', aliases: ['cp', 'copy', 'cpi'], summary: 'Copie des fichiers ou des dossiers.', keywords: 'copier dupliquer sauvegarder',
      positional: ['path', 'dest'],
      options: [
        o('-Recurse', 'Copie les dossiers avec tout leur contenu'),
        o('-Force', 'Écrase aussi les fichiers en lecture seule'),
        o('-PassThru', 'Affiche les éléments copiés', hidden),
        ...filters, whatIf, confirm,
      ],
      args: [
        { name: 'path', flag: '-Path', label: 'Fichiers à copier', placeholder: 'photo.jpg', required: true, many: true },
        { name: 'dest', flag: '-Destination', label: 'Destination', placeholder: 'D:\\Sauvegarde', required: true },
      ],
    },
    {
      name: 'Move-Item', aliases: ['mv', 'move', 'mi'], summary: 'Déplace ou renomme des fichiers.', keywords: 'déplacer renommer bouger',
      positional: ['path', 'dest'],
      options: [
        o('-Force', 'Écrase les fichiers existants', { warn: 'Les fichiers du même nom à destination seront écrasés.' }),
        o('-PassThru', 'Affiche les éléments déplacés', hidden),
        ...filters, whatIf, confirm,
      ],
      args: [
        { name: 'path', flag: '-Path', label: 'Fichiers à déplacer', placeholder: 'ancien.txt', required: true, many: true },
        { name: 'dest', flag: '-Destination', label: 'Destination ou nouveau nom', placeholder: 'nouveau.txt', required: true },
      ],
    },
    {
      name: 'Remove-Item', aliases: ['rm', 'del', 'ri', 'erase', 'rd', 'rmdir'], summary: 'Supprime des fichiers définitivement, sans corbeille.', keywords: 'supprimer effacer détruire',
      positional: ['path'],
      options: [
        o('-Recurse', 'Supprime les dossiers et tout leur contenu'),
        o('-Force', 'Supprime aussi les fichiers cachés ou en lecture seule'),
        ...filters, whatIf, confirm,
      ],
      args: [{ name: 'path', flag: '-Path', label: 'Fichiers à supprimer', placeholder: 'vieux.log', required: true, many: true }],
      check(c) {
        if (c.has('-WhatIf')) return [];
        const out = [];
        const wide = broad([...c.args('path'), ...c.args('-LiteralPath')], BROAD_WIN);
        if (wide.length) out.push(danger(tr`La cible « ${wide.join(' ')} » est très large : vous risquez de tout perdre.`));
        if (c.has('-Recurse') && c.has('-Force')) out.push(danger('Supprime des dossiers entiers, fichiers protégés compris.'));
        if (!out.length) out.push(warn('Suppression définitive. Ajoutez -WhatIf pour vérifier d\'abord.'));
        return out;
      },
    },
    {
      name: 'New-Item', aliases: ['ni'], summary: 'Crée un fichier ou un dossier.', keywords: 'créer dossier fichier nouveau',
      positional: ['path'],
      options: [
        o('-ItemType -Type', 'Type d\'élément à créer', val('type', '', { choices: [['File', 'fichier'], ['Directory', 'dossier'], ['SymbolicLink', 'lien symbolique']] })),
        o('-Name', 'Nom du nouvel élément', { ...hidden, ...val('nom') }),
        o('-Value -Target', 'Contenu du fichier, ou cible du lien', val('contenu', 'Bonjour')),
        o('-Force', 'Crée les dossiers manquants, et remplace un fichier existant', { warn: 'Avec un fichier existant, son contenu est effacé.' }),
        whatIf, confirm,
      ],
      args: [{ name: 'path', flag: '-Path', label: 'Chemin à créer', placeholder: 'projets\\2026', required: true, many: true }],
    },
    {
      name: 'Select-String', aliases: ['sls'], summary: 'Cherche du texte dans des fichiers.', keywords: 'chercher texte mot contenu motif grep',
      positional: ['pattern', 'path'],
      options: [
        o('-SimpleMatch', 'Texte exact, sans caractères spéciaux'),
        o('-CaseSensitive', 'Respecte les majuscules'),
        o('-NotMatch', 'Montre les lignes qui ne contiennent PAS le texte'),
        o('-List', 'Un seul résultat par fichier'),
        o('-AllMatches', 'Trouve toutes les occurrences de chaque ligne', hidden),
        o('-Quiet', 'Répond seulement vrai ou faux', hidden),
        o('-Context', 'Lignes affichées autour du résultat', val('lignes', '2')),
        o('-Include', 'Seulement ces fichiers', { ...hidden, ...val('noms') }),
        o('-Exclude', 'Ignore ces fichiers', { ...hidden, ...val('noms') }),
        o('-LiteralPath', 'Chemin exact, sans caractères spéciaux', { ...hidden, ...val('chemin'), replaces: 'path' }),
      ],
      args: [
        { name: 'pattern', flag: '-Pattern', label: 'Texte à chercher', placeholder: 'erreur', required: true },
        { name: 'path', flag: '-Path', label: 'Fichiers', placeholder: '*.log', required: true, many: true },
      ],
    },
    {
      name: 'Get-Process', aliases: ['ps', 'gps'], summary: 'Affiche les programmes en cours.', keywords: 'processus programmes lancés pid',
      positional: ['name'],
      options: [
        o('-Id -PID', 'Numéro du processus', { ...val('PID', '1234'), replaces: 'name' }),
        o('-IncludeUserName', 'Affiche l\'utilisateur (administrateur requis sous Windows)'),
      ],
      args: [{ name: 'name', flag: '-Name', label: 'Nom du programme', placeholder: 'firefox', many: true }],
    },
    {
      name: 'Stop-Process', aliases: ['kill', 'spps'], summary: 'Arrête un programme.', keywords: 'arrêter tuer fermer processus bloqué',
      positional: ['id'],
      options: [
        o('-Name', 'Arrête tous les programmes portant ce nom', { ...val('nom', 'notepad'), replaces: 'id' }),
        o('-Force', 'Arrête sans demander de confirmation'),
        o('-PassThru', 'Affiche les programmes arrêtés', hidden),
        whatIf, confirm,
      ],
      args: [{ name: 'id', flag: '-Id', label: 'Numéros de processus (PID)', placeholder: '1234', required: true, many: true }],
      check: (c) => (c.has('-WhatIf') ? [] : [warn('Le travail non enregistré dans ce programme sera perdu.')]),
    },
  ];

  bash.forEach((c) => { c.shell = 'bash'; });
  powershell.forEach((c) => { c.shell = 'powershell'; });
  const api = { commands: [...bash, ...powershell], helpers: { o, val, hidden, danger, warn, broad, BROAD_UNIX, tr } };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BashHelpData = api;
})(globalThis);
