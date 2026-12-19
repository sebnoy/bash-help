// Commandes Linux, par thème. Le format est décrit en tête de commands.js.
(function (root) {
  const data = typeof module === 'object' && module.exports ? require('./commands.js') : root.BashHelpData;
  const { o, val, hidden, danger, warn, broad, BROAD_UNIX, tr } = data.helpers;

  const FILES = 'Fichiers et dossiers';
  const TEXT = 'Texte';
  const ARCHIVES = 'Archives';
  const USERS = 'Droits et utilisateurs';
  const PACKAGES = 'Mises à jour et logiciels';
  const NETWORK = 'Réseau';
  const FIREWALL = 'Pare-feu';
  const SSH = 'SSH et transferts';
  const SERVICES = 'Services et journaux';
  const SYSTEM = 'Système et disques';

  const c = (category, name, summary, keywords, options = [], args = [], extra = {}) =>
    ({ shell: 'bash', category, name, summary, keywords, options, args, ...extra });
  const arg = (name, label, placeholder = '', extra = {}) => ({ name, label, placeholder, ...extra });
  const must = { required: true };
  const many = { many: true, glob: true };
  const saveTo = [
    o('>', 'Enregistre dans ce fichier, en remplaçant son contenu', { tail: true, group: 'sortie', ...val('fichier', 'notes.txt') }),
    o('>>', 'Ajoute à la fin de ce fichier', { tail: true, group: 'sortie', ...val('fichier', 'notes.txt') }),
  ];
  const yes = o('-y --yes --assume-yes', 'Répond oui à toutes les questions');
  const simulate = o('-s --simulate --dry-run', 'Simulation : montre ce qui serait fait, sans rien changer');

  Object.assign(data.helpers, { c, arg, must, many });

  // ---------- Fichiers ----------

  const files = [
    c(FILES, 'touch', 'Crée un fichier vide, ou met à jour sa date.', 'créer nouveau fichier vide', [
      o('-c --no-create', 'Ne crée pas le fichier s\'il n\'existe pas'),
      o('-d --date', 'Date à donner au fichier', val('date', '2026-12-25 10:00')),
      o('-r --reference', 'Copie la date de ce fichier', { ...hidden, ...val('fichier') }),
      o('-a', 'Change seulement la date d\'accès', hidden),
      o('-m', 'Change seulement la date de modification', hidden),
    ], [arg('files', 'Fichiers à créer', 'notes.txt', { ...must, many: true })]),
    c(FILES, 'cd', 'Change de dossier.', 'aller entrer dossier naviguer', [],
      [arg('path', 'Dossier où aller', '~/Documents')], { builtin: true }),
    c(FILES, 'pwd', 'Affiche le dossier actuel.', 'où suis-je chemin courant emplacement', [
      o('-P', 'Chemin réel, sans les liens symboliques'),
      o('-L', 'Chemin avec les liens symboliques (par défaut)', hidden),
    ], [], { builtin: true }),
    c(FILES, 'ln', 'Crée un lien vers un fichier ou un dossier.', 'lien raccourci symbolique', [
      o('-s --symbolic', 'Lien symbolique (le plus courant)'),
      o('-f --force', 'Remplace le lien s\'il existe déjà'),
      o('-n --no-dereference', 'Remplace un lien vers un dossier au lieu d\'y entrer', hidden),
      o('-v --verbose', 'Affiche chaque lien créé'),
    ], [arg('target', 'Fichier d\'origine', '/opt/app/app.sh', must), arg('link', 'Nom du lien', 'app')]),
  ];

  // ---------- Texte ----------

  function describeSed(script) {
    const m = /^(.*?)s([/|#,])(.*?)\2(.*?)\2([gipI\d]*)$/.exec(script);
    if (m && !m[1]) return tr`remplace « ${m[3]} » par « ${m[4]} »` + tr(m[5].includes('g') ? ' partout' : ' (première fois de chaque ligne)');
    const del = /^(\d+)(?:,(\d+|\$))?d$/.exec(script);
    return del ? tr`supprime la ligne ${del[1]}` + (del[2] ? tr(' à ') + (del[2] === '$' ? tr('la fin') : del[2]) : '') : null;
  }
  const lines = (flag) => ({ number: flag });

  const text = [
    c(TEXT, 'echo', 'Affiche du texte, ou l\'écrit dans un fichier.', 'écrire texte créer fichier afficher', [
      o('-n', 'Sans retour à la ligne final'),
      o('-e', 'Interprète \\n (ligne) et \\t (tabulation)'),
      o('-E', 'N\'interprète pas les caractères spéciaux', hidden),
      ...saveTo,
    ], [arg('text', 'Texte', 'Bonjour', { many: true, one: true })], { noDash: true, positional: /^-(?![neE]+$)/ }),
    c(TEXT, 'nano', 'Ouvre un fichier dans un éditeur simple.', 'créer modifier éditer écrire fichier', [
      o('-l --linenumbers', 'Affiche les numéros de ligne'),
      o('-B --backup', 'Garde une copie de l\'ancienne version'),
      o('-v --view', 'Lecture seule'),
    ], [arg('files', 'Fichier à ouvrir ou à créer', 'notes.txt', { ...many, one: true })]),
    c(TEXT, 'cat', 'Affiche le contenu de fichiers.', 'lire voir afficher fusionner fichier', [
      o('-n --number', 'Numérote les lignes'),
      o('-s --squeeze-blank', 'Réduit les lignes vides répétées', hidden),
      o('-A --show-all', 'Montre les caractères invisibles'),
      ...saveTo,
    ], [arg('files', 'Fichiers', 'notes.txt', many)]),
    c(TEXT, 'less', 'Affiche un fichier page par page (q pour quitter).', 'lire voir long fichier', [
      o('-N --LINE-NUMBERS', 'Affiche les numéros de ligne'),
      o('-S --chop-long-lines', 'Ne coupe pas les longues lignes'),
      o('-i --ignore-case', 'Ignore les majuscules dans les recherches'),
      o('-R --RAW-CONTROL-CHARS', 'Conserve les couleurs', hidden),
    ], [arg('files', 'Fichier', 'journal.log', { ...many, one: true })]),
    c(TEXT, 'head', 'Affiche le début d\'un fichier.', 'premières lignes début', [
      o('-n --lines', 'Nombre de lignes', val('lignes', '20')),
      o('-c --bytes', 'Nombre d\'octets', { ...hidden, ...val('octets') }),
    ], [arg('files', 'Fichiers', 'journal.log', many)], lines('-n')),
    c(TEXT, 'tail', 'Affiche la fin d\'un fichier.', 'dernières lignes fin suivre log', [
      o('-n --lines', 'Nombre de lignes', val('lignes', '50')),
      o('-f --follow', 'Affiche les nouvelles lignes en direct (Ctrl+C pour arrêter)'),
      o('-F', 'Comme -f, même si le fichier est recréé', hidden),
      o('-c --bytes', 'Nombre d\'octets', { ...hidden, ...val('octets') }),
    ], [arg('files', 'Fichiers', '/var/log/syslog', many)], lines('-n')),
    c(TEXT, 'wc', 'Compte les lignes, les mots et les caractères.', 'compter nombre lignes mots', [
      o('-l --lines', 'Seulement les lignes'),
      o('-w --words', 'Seulement les mots'),
      o('-m --chars', 'Seulement les caractères'),
      o('-c --bytes', 'Seulement les octets', hidden),
    ], [arg('files', 'Fichiers', 'notes.txt', many)]),
    c(TEXT, 'sort', 'Trie les lignes d\'un fichier.', 'trier classer ordre doublons', [
      o('-n --numeric-sort', 'Tri par nombre', { group: 'ordre' }),
      o('-h --human-numeric-sort', 'Tri par taille (2K, 1G)', { group: 'ordre' }),
      o('-r --reverse', 'Ordre inverse'),
      o('-u --unique', 'Retire les doublons'),
      o('-k --key', 'Trie selon cette colonne', val('colonne', '2')),
      o('-t --field-separator', 'Caractère qui sépare les colonnes', val('caractère', ';')),
      o('-o --output', 'Écrit le résultat dans ce fichier', { ...hidden, ...val('fichier') }),
      ...saveTo,
    ], [arg('files', 'Fichiers', 'liste.txt', many)]),
    c(TEXT, 'sed', 'Remplace ou supprime du texte dans des fichiers.', 'remplacer modifier texte substituer', [
      o('-i --in-place', 'Modifie directement les fichiers', { attached: true }),
      o('-E -r --regexp-extended', 'Expressions régulières étendues'),
      o('-n --quiet --silent', 'N\'affiche que ce qui est demandé', hidden),
      o('-e --expression', 'Modification à appliquer', { ...hidden, ...val('modification'), replaces: 'script' }),
    ], [
      arg('script', 'Modification', 's/ancien/nouveau/g', { ...must, describe: describeSed }),
      arg('files', 'Fichiers', 'config.txt', many),
    ], { check: (x) => (x.has('-i') && !x.args('-i').length ? [warn('Les fichiers sont modifiés sans copie de sauvegarde. Avec -i.bak, une copie est gardée.')] : []) }),
    c(TEXT, 'diff', 'Compare deux fichiers ou deux dossiers.', 'comparer différence changements', [
      o('-u --unified', 'Montre les lignes autour des changements', { attached: true }),
      o('-y --side-by-side', 'Affiche côte à côte'),
      o('-r --recursive', 'Compare aussi les sous-dossiers'),
      o('-q --brief', 'Dit seulement si les fichiers diffèrent'),
      o('-i --ignore-case', 'Ignore les majuscules'),
      o('-w --ignore-all-space', 'Ignore les espaces'),
    ], [arg('first', 'Premier fichier', 'avant.txt', must), arg('second', 'Second fichier', 'apres.txt', must)]),
  ];

  // ---------- Archives ----------

  const archives = [
    c(ARCHIVES, 'zip', 'Crée une archive .zip.', 'compresser archive', [
      o('-r', 'Inclut le contenu des dossiers'),
      o('-e', 'Protège par mot de passe'),
      o('-9', 'Compression maximale'),
      o('-q', 'N\'affiche pas le détail'),
    ], [arg('archive', 'Archive à créer', 'photos.zip', must), arg('files', 'Fichiers à ajouter', 'photos', { ...must, ...many })]),
    c(ARCHIVES, 'unzip', 'Extrait une archive .zip.', 'décompresser extraire archive', [
      o('-l', 'Affiche le contenu sans extraire'),
      o('-n', 'N\'écrase jamais un fichier existant', { group: 'ecrase' }),
      o('-o', 'Écrase sans demander', { group: 'ecrase' }),
      o('-q', 'N\'affiche pas le détail'),
      o('-d', 'Dossier où extraire', val('dossier', 'photos')),
    ], [arg('archive', 'Archive', 'photos.zip', must), arg('files', 'Fichiers à extraire (tous par défaut)', '', { many: true })]),
  ];

  // ---------- Utilisateurs ----------

  const users = [
    c(USERS, 'chown', 'Change le propriétaire de fichiers.', 'propriétaire appartient droits', [
      o('-R --recursive', 'Applique aussi à tout le contenu des dossiers'),
      o('-v --verbose', 'Affiche chaque fichier traité'),
      o('-h --no-dereference', 'Change le lien lui-même, pas sa cible', hidden),
      o('--reference', 'Copie le propriétaire de ce fichier', { ...hidden, ...val('fichier'), replaces: 'owner' }),
    ], [arg('owner', 'Propriétaire, ou propriétaire:groupe', 'marie:marie', must), arg('files', 'Fichiers', 'site', { ...must, ...many })], {
      sudo: true,
      check: (x) => (x.has('-R') && broad(x.args('files'), BROAD_UNIX).length ? [danger('Changer le propriétaire d\'une cible aussi large peut rendre le système inutilisable.')] : []),
    }),
    c(USERS, 'passwd', 'Change un mot de passe.', 'mot de passe utilisateur', [
      o('-l --lock', 'Bloque le mot de passe'),
      o('-u --unlock', 'Débloque le mot de passe'),
      o('-e --expire', 'Oblige à le changer à la prochaine connexion'),
      o('-d --delete', 'Supprime le mot de passe', { ...hidden, warn: 'Le compte n\'aura plus de mot de passe.' }),
    ], [arg('user', 'Utilisateur (vous par défaut)', 'marie')]),
    c(USERS, 'adduser', 'Crée un utilisateur, ou l\'ajoute à un groupe.', 'créer ajouter utilisateur compte groupe', [],
      [arg('user', 'Utilisateur', 'marie', must), arg('group', 'Groupe où l\'ajouter (s\'il existe déjà)', 'sudo')], { sudo: true }),
    c(USERS, 'deluser', 'Supprime un utilisateur, ou le retire d\'un groupe.', 'supprimer retirer utilisateur compte groupe', [
      o('--remove-home', 'Supprime aussi son dossier personnel', { warn: 'Tous les fichiers personnels de cet utilisateur seront supprimés.' }),
    ], [arg('user', 'Utilisateur', 'marie', must), arg('group', 'Groupe dont le retirer', '')], { sudo: true }),
    c(USERS, 'usermod', 'Modifie un compte utilisateur.', 'modifier utilisateur groupe compte', [
      o('-a --append', 'Ajoute aux groupes sans quitter les autres'),
      o('-G --groups', 'Groupes', val('groupes', 'docker')),
      o('-s --shell', 'Shell de connexion', val('programme', '/bin/bash')),
      o('-L --lock', 'Bloque le mot de passe', { group: 'verrou' }),
      o('-U --unlock', 'Débloque le mot de passe', { group: 'verrou' }),
    ], [arg('user', 'Utilisateur', 'marie', must)], {
      sudo: true,
      check: (x) => (x.has('-G') && !x.has('-a') ? [danger('Sans -a, l\'utilisateur est retiré de tous ses autres groupes, y compris sudo.')] : []),
    }),
    c(USERS, 'id', 'Affiche l\'identité et les groupes d\'un utilisateur.', 'qui suis-je groupe utilisateur', [
      o('-u --user', 'Seulement le numéro d\'utilisateur', { group: 'quoi' }),
      o('-G --groups', 'Seulement les groupes', { group: 'quoi' }),
      o('-n --name', 'Noms au lieu des numéros (avec -u ou -G)'),
    ], [arg('user', 'Utilisateur (vous par défaut)', 'marie')]),
  ];

  // ---------- Logiciels ----------

  const pkg = (label) => arg('packages', label, 'vlc', { ...must, many: true });
  const apt = (sub, summary, keywords, options, args, extra = {}) =>
    c(PACKAGES, `apt ${sub}`, summary, keywords, options, args, { aliases: [`apt-get ${sub}`], man: 'apt apt-get', ...extra });
  const refresh = o('apt-update', 'Actualise d\'abord la liste des logiciels (apt update)', { before: 'apt update' });

  const packages = [
    apt('update', 'Actualise la liste des logiciels disponibles, sans rien installer.', 'mise à jour actualiser', [], [], { sudo: true }),
    apt('upgrade', 'Installe les mises à jour.', 'update mettre à jour mise à jour système', [refresh, yes, simulate], [], { sudo: true }),
    apt('full-upgrade', 'Installe toutes les mises à jour, quitte à retirer des logiciels.', 'update mise à jour dist-upgrade complète', [refresh, yes, simulate], [],
      { sudo: true, aliases: ['apt dist-upgrade', 'apt-get dist-upgrade'] }),
    apt('install', 'Installe des logiciels.', 'installer ajouter programme paquet deb', [
      refresh, yes, simulate,
      o('--reinstall', 'Réinstalle même si déjà présent'),
      o('--no-install-recommends', 'Sans les logiciels recommandés'),
      o('-f --fix-broken', 'Répare les installations cassées', { replaces: 'packages' }),
    ], [pkg('Logiciels, ou fichier ./nom.deb')], { sudo: true }),
    apt('remove', 'Désinstalle des logiciels, en gardant leur configuration.', 'supprimer désinstaller retirer', [yes, simulate,
      o('--purge', 'Supprime aussi la configuration')], [pkg('Logiciels')], { sudo: true }),
    apt('purge', 'Désinstalle des logiciels et leur configuration.', 'supprimer désinstaller configuration', [yes, simulate], [pkg('Logiciels')], { sudo: true }),
    apt('autoremove', 'Supprime les logiciels devenus inutiles.', 'nettoyer ménage place', [yes, simulate,
      o('--purge', 'Supprime aussi la configuration')], [], { sudo: true }),
    apt('clean', 'Efface les fichiers d\'installation déjà téléchargés.', 'nettoyer ménage place cache', [], [], { sudo: true }),
    apt('search', 'Cherche un logiciel à installer.', 'chercher trouver programme', [], [arg('words', 'Mots à chercher', 'lecteur vidéo', { ...must, many: true, one: true })], { aliases: [] }),
    apt('list', 'Liste les logiciels.', 'installés disponibles mises à jour', [
      o('--installed', 'Seulement ceux installés', { group: 'liste' }),
      o('--upgradable --upgradeable', 'Seulement ceux à mettre à jour', { group: 'liste' }),
    ], [arg('packages', 'Nom à filtrer', 'python3*', { many: true, one: true })], { aliases: [] }),
  ];

  // ---------- Réseau ----------

  const host = (label = 'Adresse ou nom', extra = {}) => arg('host', label, 'example.com', { ...must, ...extra });
  const ipOptions = [
    o('-br -brief', 'Affichage court'),
    o('-4', 'Seulement IPv4', { group: 'version' }),
    o('-6', 'Seulement IPv6', { group: 'version' }),
    o('-c', 'En couleurs'),
  ];
  const DNS_TYPE = /^(A|AAAA|MX|TXT|NS|CNAME|SOA|PTR|ANY)$/i;

  const network = [
    c(NETWORK, 'ip address show', 'Affiche vos adresses IP et cartes réseau.', 'adresse ip carte interface ifconfig', ipOptions,
      [arg('dev', 'Carte réseau', 'eth0')],
      { exact: true, preSub: true, aliases: ['ip a show', 'ip addr show', 'ip a s'], bareAliases: ['ip a', 'ip addr', 'ip address'], man: 'ip' }),
    c(NETWORK, 'ip route show', 'Affiche les routes et la passerelle (votre box).', 'passerelle gateway route box', ipOptions, [],
      { exact: true, preSub: true, aliases: ['ip r show'], bareAliases: ['ip r', 'ip route'], man: 'ip' }),
    c(NETWORK, 'ip link set', 'Active ou désactive une carte réseau.', 'activer désactiver carte interface', [
      o('dev', 'Carte réseau', { ...hidden, ...val('carte'), replaces: 'dev' }),
    ], [
      arg('dev', 'Carte réseau', 'eth0', must),
      arg('state', 'État', 'up', { ...must, suggestions: [['up', 'activer'], ['down', 'désactiver']], describe: (v) => ({ up: 'active la carte', down: 'désactive la carte' })[v] }),
    ], { exact: true, sudo: true, man: 'ip-link', check: (x) => (x.args('state').includes('down') ? [warn('La connexion passant par cette carte sera coupée, SSH compris.')] : []) }),
    c(NETWORK, 'ping', 'Vérifie qu\'une machine répond.', 'tester connexion internet répond', [
      o('-c', 'Nombre d\'essais (sans fin par défaut)', val('essais', '4')),
      o('-i', 'Secondes entre deux essais', { ...hidden, ...val('secondes') }),
      o('-W', 'Secondes d\'attente maximale', { ...hidden, ...val('secondes') }),
      o('-4', 'Seulement IPv4', { group: 'version' }),
      o('-6', 'Seulement IPv6', { group: 'version' }),
    ], [host()]),
    c(NETWORK, 'tracepath', 'Affiche le chemin jusqu\'à une machine.', 'traceroute chemin route lenteur', [
      o('-n', 'Adresses IP sans les noms'),
      o('-m', 'Nombre maximal d\'étapes', val('étapes', '20')),
    ], [host()]),
    c(NETWORK, 'ss', 'Affiche les ports ouverts et les connexions.', 'port ouvert écoute connexion netstat', [
      o('-t --tcp', 'Connexions TCP'),
      o('-u --udp', 'Connexions UDP'),
      o('-l --listening', 'Seulement les ports en écoute'),
      o('-p --processes', 'Affiche le programme concerné'),
      o('-n --numeric', 'Numéros de port au lieu des noms'),
      o('-a --all', 'Écoute et connexions établies'),
      o('-s --summary', 'Résumé chiffré', hidden),
    ], [arg('filter', 'Filtre', '', { many: true, explainOnly: true })]),
    c(NETWORK, 'dig', 'Interroge le DNS : quelle adresse pour ce nom ?', 'dns domaine nom adresse nslookup', [
      o('+short', 'Réponse courte'),
      o('-t', 'Type d\'information', val('type', '', { choices: [['A', 'adresse IPv4'], ['AAAA', 'adresse IPv6'], ['MX', 'serveurs de messagerie'], ['TXT', 'textes'], ['NS', 'serveurs DNS']] })),
      o('-x', 'Trouve le nom à partir d\'une adresse IP', { ...val('adresse', '8.8.8.8'), replaces: 'host' }),
    ], [host('Nom de domaine', { many: true, one: true, describe: (v) => (v[0] === '@' ? 'serveur DNS à interroger' : DNS_TYPE.test(v) ? 'type d\'information' : null) })]),
    c(NETWORK, 'curl', 'Télécharge une page ou interroge un site.', 'télécharger url web api http', [
      o('-L --location', 'Suit les redirections'),
      o('-O --remote-name', 'Enregistre avec le nom d\'origine', { group: 'sortie' }),
      o('-o --output', 'Enregistre sous ce nom', { group: 'sortie', ...val('fichier', 'page.html') }),
      o('-I --head', 'Affiche seulement les en-têtes'),
      o('-i --include', 'Affiche aussi les en-têtes', hidden),
      o('-f --fail', 'Échoue si le site renvoie une erreur'),
      o('-s --silent', 'N\'affiche pas la progression'),
      o('-S --show-error', 'Affiche quand même les erreurs', hidden),
      o('-v --verbose', 'Affiche le détail des échanges'),
      o('-X --request', 'Méthode HTTP', { ...hidden, ...val('méthode') }),
      o('-H --header', 'Ajoute un en-tête', { ...hidden, ...val('en-tête') }),
      o('-d --data', 'Données à envoyer', { ...hidden, ...val('données') }),
      o('-u --user', 'Identifiant et mot de passe', { ...hidden, ...val('identifiants') }),
      o('-k --insecure', 'Ne vérifie pas le certificat du site', { ...hidden, warn: 'Sans vérification du certificat, la connexion peut être interceptée.' }),
    ], [arg('url', 'Adresse web', 'https://example.com', { ...must, many: true, one: true })]),
    c(NETWORK, 'wget', 'Télécharge un fichier.', 'télécharger url web', [
      o('-c --continue', 'Reprend un téléchargement interrompu'),
      o('-O --output-document', 'Enregistre sous ce nom', val('fichier', 'image.iso')),
      o('-P --directory-prefix', 'Dossier où enregistrer', val('dossier', '/tmp')),
      o('-q --quiet', 'N\'affiche rien'),
      o('-r --recursive', 'Télécharge aussi les pages liées', hidden),
      o('--no-check-certificate', 'Ne vérifie pas le certificat du site', { ...hidden, warn: 'Sans vérification du certificat, la connexion peut être interceptée.' }),
    ], [arg('url', 'Adresse web', 'https://example.com/image.iso', { ...must, many: true, one: true })]),
    c(NETWORK, 'hostname', 'Affiche le nom ou les adresses de cette machine.', 'nom machine ordinateur adresse ip', [
      o('-I --all-ip-addresses', 'Affiche les adresses IP'),
      o('-f --fqdn --long', 'Affiche le nom complet', hidden),
    ], [arg('name', 'Nouveau nom, jusqu\'au redémarrage', '', { explainOnly: true })]),
    c(NETWORK, 'nmcli device status', 'Affiche l\'état des connexions réseau.', 'wifi ethernet connexion état', [], [],
      { exact: true, aliases: ['nmcli dev status', 'nmcli d status'], bareAliases: ['nmcli device', 'nmcli dev', 'nmcli d'] }),
    c(NETWORK, 'nmcli device wifi list', 'Affiche les réseaux Wi-Fi à proximité.', 'wifi réseaux disponibles', [], [],
      { exact: true, aliases: ['nmcli dev wifi list', 'nmcli d wifi list'], bareAliases: ['nmcli device wifi', 'nmcli dev wifi', 'nmcli d wifi'] }),
    c(NETWORK, 'nmcli device wifi connect', 'Se connecte à un réseau Wi-Fi.', 'wifi connecter mot de passe', [
      o('-a --ask', 'Demande le mot de passe (plus sûr)'),
      o('password', 'Mot de passe', { ...hidden, ...val('mot de passe') }),
    ], [arg('ssid', 'Nom du réseau', 'MaBox', must)], {
      exact: true, preSub: true, aliases: ['nmcli dev wifi connect', 'nmcli d wifi connect'],
      check: (x) => (x.has('password') ? [warn('Le mot de passe restera visible dans l\'historique. Préférez --ask.')] : []),
    }),
  ];

  // ---------- Pare-feu ----------

  const PORTS = [['ssh', 'connexion SSH'], ['80/tcp', 'site web (HTTP)'], ['443/tcp', 'site web sécurisé (HTTPS)']];
  const describePort = (v) => {
    const m = /^(\d+(?::\d+)?)(?:\/(tcp|udp))?$/.exec(v);
    return m ? `port ${m[1].replace(':', tr(' à '))}${m[2] ? `, ${m[2].toUpperCase()}` : tr(', TCP et UDP')}` : null;
  };
  const blocksSsh = (x) => (x.args('rule').some((v) => /^(22(\/tcp)?|ssh|openssh)$/i.test(v)) || x.args('port').includes('22') || x.args('to any port').includes('22')
    ? [danger('Bloque SSH : si vous êtes connecté à distance, vous perdrez l\'accès.')] : []);
  const ufwRule = (sub, summary, keywords, extra = {}) => c(FIREWALL, `ufw ${sub}`, summary, keywords, [
    o('from', 'Seulement depuis cette adresse', { ...val('adresse', '192.168.1.0/24'), replaces: 'rule' }),
    o('', 'Port concerné, avec une adresse', { flags: ['to any port'], ...val('port', '22'), replaces: 'rule' }),
    o('to', 'Vers cette adresse (any = toutes)', { ...hidden, ...val('adresse'), replaces: 'rule' }),
    o('port', 'Port concerné', { ...hidden, ...val('port') }),
    o('proto', 'Protocole', { ...hidden, ...val('protocole') }),
    o('in', 'Connexions entrantes', hidden),
    o('out', 'Connexions sortantes', hidden),
    o('on', 'Sur cette carte réseau', { ...hidden, ...val('carte') }),
    o('comment', 'Note pour vous y retrouver', val('note', 'serveur web')),
  ], [arg('rule', 'Port ou service', '80/tcp', { ...must, suggestions: PORTS, describe: describePort })], { exact: true, argsFirst: true, ordered: true, sudo: true, ...extra });

  const firewall = [
    c(FIREWALL, 'ufw status', 'Affiche l\'état du pare-feu et ses règles.', 'firewall état règles', [
      o('numbered', 'Numérote les règles (pour les supprimer)', { group: 'detail' }),
      o('verbose', 'Affiche plus de détails', { group: 'detail' }),
    ], [], { exact: true, sudo: true }),
    c(FIREWALL, 'ufw enable', 'Active le pare-feu.', 'firewall activer démarrer', [], [],
      { exact: true, sudo: true, check: () => [warn('À distance, autorisez d\'abord SSH (sudo ufw allow ssh), sinon vous perdrez l\'accès.')] }),
    c(FIREWALL, 'ufw disable', 'Désactive le pare-feu.', 'firewall désactiver arrêter', [], [],
      { exact: true, sudo: true, check: () => [warn('La machine ne sera plus protégée par le pare-feu.')] }),
    ufwRule('allow', 'Ouvre un port.', 'firewall ouvrir autoriser port'),
    ufwRule('deny', 'Bloque un port.', 'firewall fermer bloquer interdire port', { check: blocksSsh }),
    ufwRule('limit', 'Ouvre un port en freinant les tentatives répétées.', 'firewall limiter ssh attaque port'),
    c(FIREWALL, 'ufw delete', 'Supprime une règle.', 'firewall supprimer retirer règle', [],
      [arg('rule', 'Numéro de la règle (donné par ufw status numbered)', '3', { ...must, many: true, one: true })], { exact: true, sudo: true }),
    c(FIREWALL, 'ufw default', 'Choisit la règle par défaut.', 'firewall défaut tout bloquer autoriser', [], [
      arg('policy', 'Action', 'deny', { ...must, suggestions: [['deny', 'bloquer'], ['allow', 'autoriser'], ['reject', 'refuser en prévenant']] }),
      arg('direction', 'Sens', 'incoming', { suggestions: [['incoming', 'connexions entrantes'], ['outgoing', 'connexions sortantes']] }),
    ], {
      exact: true, sudo: true,
      check: (x) => (x.args('policy')[0] === 'allow' && x.args('direction')[0] !== 'outgoing' ? [danger('Tous les ports deviennent accessibles depuis l\'extérieur.')] : []),
    }),
    c(FIREWALL, 'ufw reset', 'Efface toutes les règles et désactive le pare-feu.', 'firewall réinitialiser zéro', [], [],
      { exact: true, sudo: true, check: () => [danger('Toutes les règles du pare-feu seront effacées.')] }),
  ];

  // ---------- SSH ----------

  const remotePath = (v) => (/^[^/]+:/.test(v) ? 'sur l\'autre machine' : null);
  const identity = o('-i', 'Clé SSH à utiliser', val('clé', '~/.ssh/id_ed25519'));

  const ssh = [
    c(SSH, 'ssh', 'Se connecte à une autre machine.', 'connexion distance serveur', [
      o('-p', 'Port', val('port', '22')),
      identity,
      o('-L', 'Rend un port distant accessible ici', val('ports', '8080:localhost:80')),
      o('-R', 'Rend un port d\'ici accessible là-bas', { ...hidden, ...val('ports') }),
      o('-D', 'Ouvre un proxy SOCKS sur ce port', { ...hidden, ...val('port') }),
      o('-J', 'Passe par cette machine intermédiaire', { ...hidden, ...val('machine') }),
      o('-o', 'Réglage supplémentaire', { ...hidden, ...val('réglage') }),
      o('-l', 'Nom d\'utilisateur', { ...hidden, ...val('utilisateur') }),
      o('-N', 'Sans ouvrir de terminal (avec -L)'),
      o('-X', 'Permet d\'afficher les fenêtres distantes'),
      o('-f', 'Passe en arrière-plan', hidden),
      o('-t', 'Force un terminal', hidden),
      o('-C', 'Compresse les échanges', hidden),
      o('-A', 'Partage vos clés SSH avec la machine', { ...hidden, warn: 'L\'administrateur de cette machine pourra utiliser vos clés pendant la connexion.' }),
      o('-v', 'Affiche le détail, pour comprendre un problème'),
    ], [arg('host', 'Utilisateur et machine', 'marie@192.168.1.10', must), arg('remote', 'Commande à lancer là-bas', 'uptime', { remote: true })]),
    c(SSH, 'scp', 'Copie des fichiers vers ou depuis une autre machine.', 'copier transférer envoyer fichier distance ssh', [
      o('-r', 'Copie les dossiers avec tout leur contenu'),
      o('-P', 'Port', val('port', '22')),
      identity,
      o('-p', 'Conserve les dates et les droits'),
      o('-C', 'Compresse les échanges', hidden),
      o('-q', 'N\'affiche pas la progression', hidden),
    ], [
      arg('source', 'Fichiers à copier', 'photo.jpg', { ...must, ...many, describe: remotePath }),
      arg('dest', 'Destination', 'marie@192.168.1.10:/home/marie/', { ...must, describe: remotePath }),
    ]),
    c(SSH, 'rsync', 'Synchronise des dossiers, en copiant seulement les changements.', 'synchroniser sauvegarde copier transférer ssh', [
      o('-a --archive', 'Copie fidèle : dossiers, droits et dates'),
      o('-v --verbose', 'Affiche chaque fichier copié'),
      o('-h --human-readable', 'Tailles lisibles'),
      o('-z --compress', 'Compresse les échanges'),
      o('-P', 'Affiche la progression et reprend les copies interrompues'),
      o('-r --recursive', 'Inclut les sous-dossiers', hidden),
      o('-u --update', 'Ne remplace pas les fichiers plus récents', hidden),
      o('--progress', 'Affiche la progression', hidden),
      o('-n --dry-run', 'Simulation : montre ce qui serait fait, sans rien changer'),
      o('--delete', 'Supprime à destination ce qui n\'est plus dans la source'),
      o('--exclude', 'Ignore ces fichiers', val('fichiers', '*.tmp')),
      o('-e --rsh', 'Commande de connexion', { ...hidden, ...val('commande') }),
    ], [
      arg('source', 'Source', 'photos/', { ...must, ...many, describe: (v) => (v.endsWith('/') ? 'le contenu du dossier' : 'le fichier ou le dossier lui-même') }),
      arg('dest', 'Destination', 'marie@192.168.1.10:photos/', { ...must, describe: remotePath }),
    ], { check: (x) => (x.has('--delete') && !x.has('-n') ? [danger('Des fichiers seront supprimés à destination. Essayez d\'abord avec -n.')] : []) }),
    c(SSH, 'ssh-keygen', 'Crée une clé SSH.', 'clé générer créer sécurité', [
      o('-t', 'Type de clé', val('type', '', { choices: [['ed25519', 'ed25519 (conseillé)'], ['rsa', 'rsa (anciens serveurs)']] })),
      o('-C', 'Note pour reconnaître la clé', val('note', 'portable de marie')),
      o('-f', 'Fichier de la clé', val('fichier', '~/.ssh/id_travail')),
      o('-R', 'Oublie l\'ancienne identité de cette machine', val('machine', '192.168.1.10')),
      o('-b', 'Taille de la clé', { ...hidden, ...val('bits') }),
      o('-N', 'Phrase secrète', { ...hidden, ...val('phrase') }),
      o('-p', 'Change la phrase secrète', hidden),
      o('-l', 'Affiche l\'empreinte de la clé', hidden),
    ]),
    c(SSH, 'ssh-copy-id', 'Installe votre clé sur une machine, pour se connecter sans mot de passe.', 'clé installer sans mot de passe', [
      o('-i', 'Clé à installer', val('clé', '~/.ssh/id_ed25519.pub')),
      o('-p', 'Port', val('port', '22')),
    ], [arg('host', 'Utilisateur et machine', 'marie@192.168.1.10', must)]),
  ];

  // ---------- Services ----------

  const cutsAccess = (x) => (x.args('unit').some((v) => /^(sshd?|networkmanager|systemd-networkd|networking)(\.service)?$/i.test(v))
    ? [danger('À distance, vous risquez de perdre l\'accès à la machine.')] : []);
  const unit = (extra) => arg('unit', 'Service', 'nginx', { many: true, ...extra });
  const now = (desc) => o('--now', desc);
  const service = (sub, summary, keywords, options = [], extra = {}) =>
    c(SERVICES, `systemctl ${sub}`, summary, keywords, [...options, o('--user', 'Services de votre session', hidden)], [unit(must)], { sudo: true, ...extra });

  const services = [
    c(SERVICES, 'systemctl status', 'Affiche l\'état d\'un service.', 'service état fonctionne', [
      o('--no-pager', 'Affiche tout d\'un coup'), o('-l --full', 'Lignes complètes', hidden), o('--user', 'Services de votre session', hidden),
    ], [unit()]),
    service('start', 'Démarre un service.', 'lancer démarrer'),
    service('stop', 'Arrête un service.', 'arrêter couper', [], { check: cutsAccess }),
    service('restart', 'Redémarre un service.', 'relancer redémarrer'),
    service('enable', 'Lance un service à chaque démarrage.', 'activer automatique démarrage', [now('Le démarre aussi maintenant')]),
    service('disable', 'Ne lance plus un service au démarrage.', 'désactiver automatique démarrage', [now('L\'arrête aussi maintenant')], { check: cutsAccess }),
    c(SERVICES, 'journalctl', 'Affiche les journaux du système.', 'logs erreurs journal problème', [
      o('-u --unit', 'Seulement ce service', val('service', 'nginx')),
      o('-f --follow', 'Affiche les nouvelles lignes en direct (Ctrl+C pour arrêter)'),
      o('-n --lines', 'Nombre de lignes', val('lignes', '50')),
      o('-p --priority', 'Gravité minimale', val('gravité', '', { choices: [['err', 'erreurs'], ['warning', 'avertissements']] })),
      o('--since', 'Depuis', val('date', '1 hour ago')),
      o('--until', 'Jusqu\'à', { ...hidden, ...val('date') }),
      o('-b --boot', 'Depuis le dernier démarrage', { attached: true }),
      o('-k --dmesg', 'Messages du noyau', hidden),
      o('-e --pager-end', 'Va directement à la fin', hidden),
      o('-x --catalog', 'Ajoute des explications', hidden),
      o('-r --reverse', 'Les plus récents d\'abord'),
      o('--no-pager', 'Affiche tout d\'un coup', hidden),
      o('--vacuum-size', 'Efface les anciens journaux au-delà de cette taille', val('taille', '200M')),
    ]),
  ];

  // ---------- Système ----------

  const system = [
    c(SYSTEM, 'df', 'Affiche la place libre sur les disques.', 'espace disque libre plein', [
      o('-h --human-readable', 'Tailles lisibles (Ko, Mo, Go)'),
      o('-T --print-type', 'Affiche le type de disque'),
      o('-i --inodes', 'Nombre de fichiers au lieu de la place', hidden),
    ], [arg('path', 'Disque ou dossier', '/home', many)]),
    c(SYSTEM, 'lsblk', 'Affiche les disques et les clés USB.', 'disque usb partition clé', [
      o('-f --fs', 'Affiche les systèmes de fichiers'),
      o('-p --paths', 'Chemins complets (/dev/sda)'),
      o('-o --output', 'Colonnes à afficher', { ...hidden, ...val('colonnes') }),
    ], [arg('device', 'Disque', '/dev/sda', { many: true, one: true })]),
    c(SYSTEM, 'free', 'Affiche la mémoire utilisée et libre.', 'mémoire ram', [
      o('-h --human', 'Tailles lisibles'),
      o('-m --mebi', 'En mégaoctets', hidden),
      o('-s --seconds', 'Actualise toutes les… secondes', val('secondes', '2')),
    ]),
    c(SYSTEM, 'killall', 'Arrête un programme à partir de son nom.', 'arrêter tuer fermer programme bloqué', [
      o('-9 -KILL -SIGKILL', 'Force l\'arrêt immédiat', { warn: 'Le programme n\'a pas le temps d\'enregistrer son travail.' }),
      o('-i --interactive', 'Demande avant chaque arrêt'),
      o('-u --user', 'Seulement ceux de cet utilisateur', { ...hidden, ...val('utilisateur') }),
    ], [arg('name', 'Nom du programme', 'firefox', { ...must, many: true })], { exact: true }),
    c(SYSTEM, 'uname', 'Affiche la version du noyau Linux.', 'version noyau système', [
      o('-a --all', 'Toutes les informations'), o('-r --kernel-release', 'Version du noyau'), o('-m --machine', 'Type de processeur'),
    ]),
    c(SYSTEM, 'reboot', 'Redémarre la machine.', 'redémarrer', [], [],
      { sudo: true, check: () => [warn('La machine redémarre tout de suite : enregistrez votre travail.')] }),
    c(SYSTEM, 'shutdown', 'Éteint la machine, tout de suite ou plus tard.', 'éteindre arrêter programmer redémarrer', [
      o('-r --reboot', 'Redémarre au lieu d\'éteindre'),
      o('-c', 'Annule l\'arrêt programmé', { replaces: 'time' }),
      o('-h', 'Éteint la machine', hidden),
      o('-P --poweroff', 'Éteint la machine', hidden),
    ], [arg('time', 'Quand (dans une minute par défaut)', '+10', { suggestions: [['now', 'tout de suite'], ['+10', 'dans 10 minutes'], ['22:30', 'à 22 h 30']] }),
      arg('message', 'Message aux utilisateurs', '', { many: true, explainOnly: true })], { sudo: true }),
  ];

  // ---------- Compléments ----------

  const describeAwk = (s) => {
    const m = /^\{\s*print\s+((?:\$\w+[,\s]*)+)\}$/.exec(s);
    return m ? tr`affiche ${m[1].match(/\$\w+/g).map((x) => (x === '$0' ? tr('toute la ligne') : x === '$NF' ? tr('la dernière colonne') : tr`la colonne ${x.slice(1)}`)).join(', ')}` : null;
  };
  text.push(
    c(TEXT, 'awk', 'Extrait des colonnes d\'un texte.', 'colonne extraire champ', [
      o('-F', 'Caractère qui sépare les colonnes', val('caractère', ':')),
      o('-v', 'Définit une variable', { ...hidden, ...val('variable') }),
      o('-f', 'Lit le programme dans ce fichier', { ...hidden, ...val('fichier'), replaces: 'script' }),
    ], [arg('script', 'Programme', '{print $1}', { ...must, describe: describeAwk, suggestions: [['{print $1}', 'première colonne'], ['{print $NF}', 'dernière colonne']] }), arg('files', 'Fichiers', '/etc/passwd', many)], {
      check: (x) => (/system\s*\(/.test(x.args('script')[0] || '') ? [danger('Ce programme lance d\'autres commandes, non analysées.')] : []),
    }),
    c(TEXT, 'cut', 'Garde une partie de chaque ligne.', 'colonne extraire couper csv', [
      o('-d --delimiter', 'Caractère qui sépare les colonnes', val('caractère', ';')),
      o('-f --fields', 'Colonnes à garder', { group: 'quoi', ...val('colonnes', '1,3') }),
      o('-c --characters', 'Caractères à garder', { group: 'quoi', ...val('caractères', '1-10') }),
    ], [arg('files', 'Fichiers', 'liste.csv', many)], { needs: [{ any: ['-f', '-c'], msg: 'indiquez les colonnes ou les caractères' }] }),
    c(TEXT, 'uniq', 'Regroupe les lignes identiques qui se suivent (triez avant avec sort).', 'doublons compter répétées', [
      o('-c --count', 'Compte les répétitions'),
      o('-d --repeated', 'Seulement les lignes répétées', { group: 'quoi' }),
      o('-u --unique', 'Seulement les lignes uniques', { group: 'quoi' }),
      o('-i --ignore-case', 'Ignore les majuscules'),
    ], [arg('file', 'Fichier', 'liste.txt'), arg('output', 'Fichier où écrire le résultat', '', { explainOnly: true })]),
    c(TEXT, 'tee', 'Affiche un résultat et l\'enregistre en même temps (après « | »).', 'enregistrer écrire fichier afficher', [
      o('-a --append', 'Ajoute à la fin, sans remplacer le contenu'),
    ], [arg('files', 'Fichiers où enregistrer', 'resultat.txt', { ...must, many: true })]),
  );

  const snap = (sub, summary, keywords, options, args, extra) => c(PACKAGES, `snap ${sub}`, summary, keywords, options, args, extra);
  const flatpak = (sub, summary, keywords, options, args, extra) => c(PACKAGES, `flatpak ${sub}`, summary, keywords, options, args, { man: `flatpak-${sub}`, ...extra });
  const flatYes = o('-y --assumeyes', 'Répond oui à toutes les questions');
  const apps = (extra) => arg('apps', 'Applications', 'org.videolan.VLC', { many: true, describe: (v) => (v.includes('.') ? null : 'dépôt ou nom court'), ...extra });
  packages.push(
    snap('install', 'Installe un logiciel Snap.', 'installer ajouter programme', [
      o('--classic', 'Accès complet au système (demandé par certains logiciels)'),
      o('--channel', 'Version', val('version', 'latest/stable')),
    ], [pkg('Logiciels')], { sudo: true }),
    snap('remove', 'Désinstalle un logiciel Snap.', 'supprimer désinstaller', [o('--purge', 'Sans garder de copie des données')], [pkg('Logiciels')], { sudo: true }),
    snap('refresh', 'Met à jour les logiciels Snap.', 'mettre à jour update', [o('--list', 'Affiche les mises à jour sans les installer')],
      [arg('packages', 'Logiciels (tous par défaut)', 'vlc', { many: true })], { sudo: true }),
    snap('list', 'Liste les logiciels Snap installés.', 'installés', [], []),
    snap('find', 'Cherche un logiciel Snap.', 'chercher trouver', [], [arg('words', 'Mot à chercher', 'vlc', must)]),
    flatpak('install', 'Installe une application Flatpak.', 'installer ajouter programme', [flatYes, o('--user', 'Seulement pour vous')], [apps(must)]),
    flatpak('uninstall', 'Désinstalle une application Flatpak.', 'supprimer désinstaller', [
      flatYes, o('--unused', 'Supprime les éléments inutilisés', { replaces: 'apps' }),
      o('--delete-data', 'Supprime aussi ses données', { warn: 'Vos données dans cette application seront perdues.' }),
    ], [apps(must)], { aliases: ['flatpak remove'] }),
    flatpak('update', 'Met à jour les applications Flatpak.', 'mettre à jour upgrade', [flatYes], [apps()]),
    flatpak('list', 'Liste les applications Flatpak installées.', 'installés', [o('--app', 'Sans les composants techniques')], []),
    flatpak('search', 'Cherche une application Flatpak.', 'chercher trouver', [], [arg('words', 'Mot à chercher', 'vlc', must)]),
    c(PACKAGES, 'dpkg', 'Gère les paquets .deb un par un.', 'installer deb paquet fichier', [
      o('-i --install', 'Installe un fichier .deb', { group: 'action' }),
      o('-r --remove', 'Désinstalle, en gardant la configuration', { group: 'action' }),
      o('-P --purge', 'Désinstalle, configuration comprise', { group: 'action' }),
      o('-l --list', 'Liste les paquets installés', { group: 'action' }),
      o('-L --listfiles', 'Liste les fichiers d\'un paquet', { group: 'action' }),
      o('-S --search', 'Trouve le paquet d\'un fichier', { group: 'action' }),
      o('--configure', 'Termine une installation interrompue (avec -a)', { group: 'action' }),
      o('-a --pending', 'Tous les paquets en attente'),
    ], [arg('packages', 'Paquet ou fichier', './logiciel.deb', { many: true })], {
      sudo: true, needs: [{ any: ['-i', '-r', '-P', '-l', '-L', '-S', '--configure'], msg: 'choisissez une action' }],
    }),
  );

  system.push(
    c(SYSTEM, 'top', 'Affiche en direct les programmes les plus gourmands (q pour quitter).', 'processeur mémoire lent processus', [
      o('-o', 'Trie par', val('colonne', '', { choices: [['%CPU', 'processeur'], ['%MEM', 'mémoire']] })),
      o('-u', 'Seulement cet utilisateur', val('utilisateur', 'marie')),
      o('-p', 'Seulement ce numéro de processus', { ...hidden, ...val('PID') }),
      o('-d', 'Secondes entre deux mises à jour', { ...hidden, ...val('secondes') }),
      o('-n', 'Nombre de mises à jour', { ...hidden, ...val('nombre') }),
      o('-b', 'Texte simple, pour un fichier', hidden),
    ]),
    c(SYSTEM, 'mount', 'Rend un disque ou une clé USB accessible dans un dossier.', 'monter disque usb clé', [
      o('-t --types', 'Type de disque', { ...hidden, ...val('type') }),
      o('-o --options', 'Réglages', val('réglages', 'ro')),
      o('-a --all', 'Tout ce qui est prévu dans /etc/fstab'),
    ], [arg('device', 'Disque', '/dev/sdb1'), arg('dir', 'Dossier (il doit exister)', '/mnt')], { sudo: true }),
    c(SYSTEM, 'umount', 'Détache un disque ou une clé USB avant de le retirer.', 'démonter éjecter disque usb clé', [
      o('-l --lazy', 'Détache dès que plus rien ne l\'utilise'),
    ], [arg('dir', 'Disque ou dossier', '/mnt', { ...must, many: true })], { sudo: true }),
    c(SYSTEM, 'lsof', 'Affiche quel programme utilise un port ou un fichier.', 'port utilisé fichier ouvert occupé', [
      o('-i', 'Port', { attached: true, ...val('port', ':80', { optional: true }) }),
      o('-n', 'Adresses sans les noms'),
      o('-P', 'Numéros de port au lieu des noms'),
      o('-t', 'Seulement les numéros de processus'),
      o('-u', 'Seulement cet utilisateur', { ...hidden, ...val('utilisateur') }),
      o('-p', 'Seulement ce processus', { ...hidden, ...val('PID') }),
    ], [arg('files', 'Fichiers', '/mnt', { many: true, describe: (v) => (/^(tcp|udp)?:\w+/i.test(v) ? `port ${v.split(':')[1]}` : null) })], { sudo: true }),
    c(SYSTEM, 'date', 'Affiche la date et l\'heure.', 'heure jour', [
      o('-d --date', 'Autre date', val('date', 'tomorrow')),
      o('-u --utc --universal', 'Heure universelle'),
      o('-s --set', 'Change l\'heure du système', { ...hidden, ...val('date') }),
      o('-I', 'Format international', { ...hidden, attached: true }),
    ], [arg('format', 'Présentation', '+%F', { suggestions: [['+%F', '2026-12-25'], ['+%d/%m/%Y', '25/12/2026'], ['+%H:%M', '14:30'], ['+%F_%H-%M', 'pour un nom de fichier']] })]),
    c(SYSTEM, 'which', 'Affiche où se trouve un programme.', 'où programme chemin installé', [o('-a', 'Tous les emplacements')], [arg('names', 'Programmes', 'python3', { ...must, many: true })]),
    c(SYSTEM, 'history', 'Affiche les commandes déjà tapées.', 'historique anciennes commandes', [
      o('-c', 'Efface l\'historique', { warn: 'L\'historique de ce terminal sera effacé.' }),
      o('-d', 'Efface cette ligne', val('numéro', '120')),
    ], [arg('count', 'Nombre de commandes', '20')], { man: 'bash', builtin: true }),
  );

  const VARS = 'Variables et raccourcis';
  const keep = (what) => o('~/.bashrc', `Garde ${what} dans les prochains terminaux`, { persist: true });
  const vars = [
    c(VARS, 'source', 'Recharge un fichier de réglages, comme ~/.bashrc, dans ce terminal.', 'recharger bashrc appliquer raccourci', [],
      [arg('file', 'Fichier', '~/.bashrc', must)], { man: 'bash', builtin: true, aliases: ['.'] }),
    c(VARS, 'export', 'Définit une variable, pour ce terminal ou pour toujours.', 'variable environnement path bashrc garder permanent', [
      keep('la variable'),
      o('-p', 'Affiche les variables', hidden), o('-n', 'N\'est plus transmise aux programmes', hidden),
    ], [arg('vars', 'NOM=valeur', 'PATH=$PATH:/opt/outil/bin', { ...must, many: true, assign: true, expand: true })], {
      man: 'bash', builtin: true,
      check: (x) => (x.args('vars').some((v) => /^PATH=/.test(v) && !/\$\{?PATH/.test(v)) ? [danger('Sans $PATH dans la valeur, le terminal ne trouvera plus les commandes habituelles.')] : []),
    }),
    c(VARS, 'alias', 'Crée un raccourci, pour ce terminal ou pour toujours.', 'raccourci commande abréviation bashrc garder permanent', [
      keep('le raccourci'),
      o('-p', 'Affiche les raccourcis', hidden),
    ], [arg('def', 'raccourci=commande', 'll=ls -lh', { many: true, assign: true, script: true })], { man: 'bash', builtin: true, needs: [{ any: ['def'], when: '~/.bashrc', msg: 'indiquez le raccourci' }] }),
    c(VARS, 'unalias', 'Supprime un raccourci.', 'raccourci supprimer', [o('-a', 'Tous les raccourcis', { replaces: 'names' })],
      [arg('names', 'Raccourcis', 'll', { ...must, many: true })], { man: 'bash', builtin: true }),
  ];

  // ---------- Compléments 0.5 ----------

  const runs = (label, placeholder) => arg('command', label, placeholder, { ...must, remote: 'local', raw: true });
  const DD = { if: 'fichier ou disque lu', of: 'fichier ou disque écrit : son contenu est remplacé', bs: 'taille des blocs copiés en une fois', count: 'nombre de blocs à copier' };
  const describeDd = (v) => {
    if (v === 'status=progress') return 'affiche la progression';
    if (/^conv=.*fsync/.test(v)) return 'écrit tout sur le disque avant de terminer';
    return DD[v.split('=')[0]] || null;
  };
  const sums = (name, summary, extra = {}) => c(TEXT, name, summary, 'empreinte vérifier somme contrôle téléchargement iso intègre', [
    o('-c --check', 'Vérifie les fichiers à partir d\'une liste d\'empreintes'),
    o('--quiet', 'N\'affiche que les fichiers en erreur (avec -c)', hidden),
  ], [arg('files', 'Fichiers', 'image.iso', many)], extra);
  const compress = (name, summary, ext, options) => c(ARCHIVES, name, summary, `compresser décompresser ${ext} archive`, [
    o('-d --decompress', 'Décompresse au lieu de compresser'),
    o('-k --keep', 'Garde le fichier d\'origine'),
    ...options,
    o('-v --verbose', 'Affiche le détail'),
  ], [arg('files', 'Fichiers', `journal.log${ext}`, { ...must, ...many })]);
  const seven = (sub, summary, keywords, options, args) => c(ARCHIVES, `7z ${sub}`, summary, keywords, [
    ...options, o('-y', 'Répond oui à toutes les questions'),
  ], args, { exact: true, argsFirst: true, man: '7z' });
  const sevenPassword = o('-p', 'Mot de passe (demandé ensuite si rien n\'est collé)', { attached: true });
  const dnsServer = arg('server', 'Serveur DNS à interroger', '1.1.1.1');
  const names = (label, placeholder) => arg('names', label, placeholder, { ...must, many: true });

  files.push(
    c(FILES, 'rmdir', 'Supprime des dossiers vides.', 'supprimer effacer dossier vide répertoire', [
      o('-p --parents', 'Supprime aussi les dossiers parents devenus vides'),
      o('-v --verbose', 'Affiche chaque dossier supprimé'),
      o('--ignore-fail-on-non-empty', 'Ne signale pas les dossiers non vides', hidden),
    ], [arg('dirs', 'Dossiers vides', 'archives-2024', { ...must, ...many })]),
    c(FILES, 'stat', 'Affiche les détails d\'un fichier : taille, droits, dates.', 'informations détails date taille droits fichier', [
      o('-c --format', 'Affiche seulement', val('format', '', { suggestions: [['%s', 'la taille en octets'], ['%y', 'la date de modification'], ['%U', 'le propriétaire'], ['%a', 'les droits en chiffres']] })),
      o('-L --dereference', 'Suit les liens symboliques'),
      o('-f --file-system', 'Informations sur le disque qui contient le fichier', hidden),
      o('-t --terse', 'Affichage court', hidden),
    ], [arg('files', 'Fichiers', 'photo.jpg', { ...must, ...many })]),
    c(FILES, 'file', 'Indique le type réel d\'un fichier.', 'type format fichier quoi extension', [
      o('-b --brief', 'Sans répéter le nom du fichier'),
      o('-i --mime', 'Type MIME (image/png…)'),
      o('-L --dereference', 'Suit les liens symboliques'),
      o('-z --uncompress', 'Regarde dans les fichiers compressés', hidden),
    ], [arg('files', 'Fichiers', 'document', { ...must, ...many })]),
    c(FILES, 'tree', 'Affiche un dossier et son contenu en arbre.', 'arborescence arbre dossier contenu lister', [
      o('-a', 'Montre aussi les fichiers cachés'),
      o('-d', 'Seulement les dossiers'),
      o('-L', 'Profondeur maximale', val('niveaux', '2')),
      o('-h', 'Tailles lisibles'),
      o('-I', 'Ignore ces fichiers', val('motif', 'node_modules')),
      o('-f', 'Chemins complets', hidden),
      o('--du', 'Taille de chaque dossier', hidden),
    ], [arg('dir', 'Dossier (actuel par défaut)', 'projet', many)]),
    c(FILES, 'basename', 'Garde seulement le nom d\'un chemin, sans les dossiers.', 'nom fichier chemin extension script', [
      o('-s --suffix', 'Retire aussi cette fin', val('fin', '.txt')),
      o('-a --multiple', 'Plusieurs chemins', hidden),
    ], [arg('path', 'Chemin', '/home/marie/notes.txt', must), arg('suffix', 'Fin à retirer', '', { explainOnly: true })]),
    c(FILES, 'dirname', 'Garde seulement le dossier d\'un chemin.', 'dossier parent chemin script', [],
      [arg('paths', 'Chemins', '/home/marie/notes.txt', { ...must, many: true })]),
    c(FILES, 'realpath', 'Affiche le chemin complet d\'un fichier.', 'chemin complet absolu lien', [
      o('-e --canonicalize-existing', 'Erreur si le fichier n\'existe pas'),
      o('-s --strip --no-symlinks', 'Sans suivre les liens symboliques'),
      o('--relative-to', 'Chemin relatif à ce dossier', val('dossier', '~')),
      o('-m --canonicalize-missing', 'Accepte un chemin qui n\'existe pas', hidden),
    ], [arg('files', 'Fichiers', 'notes.txt', { ...must, many: true })]),
    c(FILES, 'readlink', 'Affiche la cible d\'un lien symbolique.', 'lien symbolique cible pointe', [
      o('-f --canonicalize', 'Chemin final complet, en suivant tous les liens'),
      o('-e --canonicalize-existing', 'Comme -f, mais tout doit exister', hidden),
      o('-n --no-newline', 'Sans retour à la ligne final', hidden),
    ], [arg('files', 'Liens', '/usr/bin/python3', { ...must, many: true })]),
    c(FILES, 'locate', 'Trouve vite un fichier par son nom (base mise à jour chaque jour, ou avec sudo updatedb).', 'chercher trouver fichier nom rapide', [
      o('-i --ignore-case', 'Ignore les majuscules'),
      o('-c --count', 'Compte seulement les résultats'),
      o('-l --limit', 'Nombre maximal de résultats', val('nombre', '20')),
      o('-b --basename', 'Cherche seulement dans le nom, pas dans les dossiers'),
      o('-r --regexp', 'Expression régulière', { ...hidden, ...val('expression') }),
    ], [arg('patterns', 'Nom ou partie du nom', 'facture', { ...must, many: true })], { aliases: ['plocate'] }),
  );

  text.push(
    c(TEXT, 'xargs', 'Lance une commande sur chaque élément reçu (après « | »).', 'chaque élément boucle liste lancer find pipe', [
      o('-n --max-args', 'Nombre d\'éléments par lancement', val('nombre', '1')),
      o('-I', 'Remplace ce repère par l\'élément dans la commande', val('repère', '{}')),
      o('-P --max-procs', 'Lancements en parallèle', val('nombre', '4')),
      o('-0 --null', 'Éléments séparés par un caractère nul (avec find -print0)'),
      o('-r --no-run-if-empty', 'Ne lance rien si rien n\'est reçu'),
      o('-p --interactive', 'Demande avant chaque lancement'),
      o('-t --verbose', 'Affiche chaque commande lancée'),
      o('-d --delimiter', 'Caractère qui sépare les éléments', { ...hidden, ...val('caractère') }),
      o('-L --max-lines', 'Nombre de lignes par lancement', { ...hidden, ...val('lignes') }),
    ], [runs('Commande à lancer', 'rm')]),
    c(TEXT, 'tr', 'Remplace ou supprime des caractères (après « | »).', 'remplacer caractère majuscule minuscule supprimer', [
      o('-d --delete', 'Supprime ces caractères', { replaces: 'set2' }),
      o('-s --squeeze-repeats', 'Réduit les répétitions à un seul caractère'),
      o('-c -C --complement', 'Tous les caractères sauf ceux-ci', hidden),
    ], [arg('set1', 'Caractères à remplacer', 'a-z', { ...must, suggestions: [['a-z', 'minuscules'], ['[:space:]', 'espaces']] }), arg('set2', 'Caractères de remplacement', 'A-Z')]),
    c(TEXT, 'more', 'Affiche un fichier page par page (espace pour avancer, q pour quitter).', 'lire voir long fichier page', [],
      [arg('files', 'Fichiers', 'journal.log', many)]),
    c(TEXT, 'nl', 'Numérote les lignes d\'un fichier.', 'numéroter lignes numéros', [
      o('-b --body-numbering', 'Lignes à numéroter', val('lignes', '', { choices: [['a', 'toutes'], ['t', 'seulement les non vides']] })),
      o('-w --number-width', 'Largeur des numéros', { ...hidden, ...val('chiffres') }),
    ], [arg('files', 'Fichiers', 'notes.txt', many)]),
    c(TEXT, 'paste', 'Colle des fichiers côte à côte, ligne par ligne.', 'coller fusionner colonnes côte', [
      o('-d --delimiters', 'Caractère placé entre les colonnes', val('caractère', ';')),
      o('-s --serial', 'Met chaque fichier sur une seule ligne'),
    ], [arg('files', 'Fichiers', 'noms.txt', { ...must, ...many })]),
    c(TEXT, 'column', 'Aligne un texte en colonnes.', 'tableau aligner colonnes csv', [
      o('-t --table', 'Présente en tableau'),
      o('-s --separator', 'Caractère qui sépare les colonnes', val('caractère', ';')),
      o('-o --output-separator', 'Séparateur à afficher', { ...hidden, ...val('texte') }),
    ], [arg('files', 'Fichiers', 'liste.csv', many)]),
    sums('sha256sum', 'Calcule l\'empreinte SHA-256 d\'un fichier, pour vérifier un téléchargement.'),
    sums('md5sum', 'Calcule l\'empreinte MD5 d\'un fichier (contrôle rapide, pas une preuve contre la falsification).'),
  );

  archives.push(
    compress('gzip', 'Compresse des fichiers en .gz (remplace l\'original).', '.gz', [
      o('-r --recursive', 'Compresse aussi le contenu des dossiers'),
      o('-l --list', 'Affiche le taux de compression'),
      o('-9 --best', 'Compression maximale'),
      o('-c --stdout', 'Écrit le résultat à l\'écran ou dans un fichier (avec >)', hidden),
    ]),
    c(ARCHIVES, 'gunzip', 'Décompresse des fichiers .gz.', 'décompresser extraire gz', [
      o('-k --keep', 'Garde le fichier compressé'),
      o('-l --list', 'Affiche le contenu sans décompresser'),
      o('-c --stdout', 'Écrit le résultat à l\'écran ou dans un fichier (avec >)', hidden),
    ], [arg('files', 'Fichiers', 'journal.log.gz', { ...must, ...many })]),
    compress('xz', 'Compresse des fichiers en .xz, plus fort que gzip.', '.xz', [
      o('-l --list', 'Affiche le taux de compression'),
      o('-T --threads', 'Nombre de processeurs utilisés (0 = tous)', val('nombre', '0')),
      o('-9', 'Compression maximale (plus lent)', hidden),
    ]),
    compress('bzip2', 'Compresse des fichiers en .bz2.', '.bz2', [o('-9 --best', 'Compression maximale', hidden)]),
    seven('a', 'Crée une archive 7z (ou zip).', 'compresser archive 7zip créer', [sevenPassword], [
      arg('archive', 'Archive à créer', 'photos.7z', must), arg('files', 'Fichiers à ajouter', 'photos', { ...must, ...many }),
    ]),
    seven('x', 'Extrait une archive 7z, zip, rar…', 'décompresser extraire 7zip rar', [
      sevenPassword, o('-o', 'Dossier où extraire, collé : -ophotos', { ...hidden, attached: true }),
    ], [arg('archive', 'Archive', 'photos.7z', must), arg('files', 'Fichiers à extraire (tous par défaut)', '', { many: true })]),
    seven('l', 'Affiche le contenu d\'une archive 7z, zip, rar…', 'contenu lister archive 7zip', [], [arg('archive', 'Archive', 'photos.7z', must)]),
  );

  users.push(
    c(USERS, 'whoami', 'Affiche votre nom d\'utilisateur.', 'qui suis-je utilisateur nom', []),
    c(USERS, 'su', 'Devient un autre utilisateur (root par défaut), avec son mot de passe.', 'administrateur root changer utilisateur', [
      o('-l --login', 'Session complète, comme une vraie connexion (aussi : su -)'),
      o('-c --command', 'Lance seulement cette commande', { value: { label: 'commande', placeholder: 'whoami', script: true } }),
      o('-s --shell', 'Shell à utiliser', { ...hidden, ...val('programme') }),
    ], [arg('user', 'Utilisateur (root par défaut)', 'marie', { describe: (v) => (v === '-' ? 'session complète, comme -l' : null), many: true, one: true })]),
    c(USERS, 'groups', 'Affiche les groupes d\'un utilisateur.', 'groupe utilisateur membre', [],
      [arg('users', 'Utilisateurs (vous par défaut)', 'marie', { many: true })]),
    c(USERS, 'chgrp', 'Change le groupe de fichiers.', 'groupe droits partager', [
      o('-R --recursive', 'Applique aussi à tout le contenu des dossiers'),
      o('-v --verbose', 'Affiche chaque fichier traité'),
      o('-h --no-dereference', 'Change le lien lui-même, pas sa cible', hidden),
      o('--reference', 'Copie le groupe de ce fichier', { ...hidden, ...val('fichier'), replaces: 'group' }),
    ], [arg('group', 'Groupe', 'www-data', must), arg('files', 'Fichiers', 'site', { ...must, ...many })], {
      sudo: true,
      check: (x) => (x.has('-R') && broad(x.args('files'), BROAD_UNIX).length ? [danger('Changer le groupe d\'une cible aussi large peut rendre le système inutilisable.')] : []),
    }),
    c(USERS, 'useradd', 'Crée un utilisateur (outil de base : adduser est plus simple).', 'créer ajouter utilisateur compte', [
      o('-m --create-home', 'Crée son dossier personnel'),
      o('-s --shell', 'Shell de connexion', val('programme', '/bin/bash')),
      o('-G --groups', 'Groupes supplémentaires', val('groupes', 'sudo')),
      o('-c --comment', 'Nom complet', { ...hidden, ...val('nom') }),
      o('-d --home-dir', 'Dossier personnel', { ...hidden, ...val('dossier') }),
      o('-r --system', 'Compte système, pour un service', hidden),
    ], [arg('user', 'Utilisateur', 'marie', must)], {
      sudo: true,
      check: (x) => (x.has('-m') || x.has('-r') ? [] : [warn('Sans -m, l\'utilisateur n\'aura pas de dossier personnel.')]),
    }),
    c(USERS, 'groupadd', 'Crée un groupe.', 'créer groupe', [o('-r --system', 'Groupe système', hidden)], [arg('group', 'Groupe', 'projet', must)], { sudo: true }),
    c(USERS, 'umask', 'Affiche ou change les droits retirés aux nouveaux fichiers.', 'droits défaut nouveaux fichiers masque', [
      o('-S', 'Affiche en lettres (u=rwx,g=rx,o=rx)'),
      o('-p', 'Affiche sous forme de commande', hidden),
    ], [arg('mode', 'Droits à retirer', '022', { suggestions: [['022', 'les autres peuvent lire'], ['077', 'personne d\'autre que vous']] })], { man: 'bash', builtin: true }),
  );

  system.push(
    c(SYSTEM, 'uptime', 'Affiche depuis quand la machine tourne, et sa charge.', 'allumé depuis charge démarrage', [
      o('-p --pretty', 'Durée lisible'),
      o('-s --since', 'Date du démarrage'),
    ]),
    c(SYSTEM, 'dmesg', 'Affiche les messages du noyau (matériel, clés USB, erreurs).', 'noyau matériel usb erreurs démarrage', [
      o('-H --human', 'Affichage lisible, page par page'),
      o('-T --ctime', 'Heures lisibles'),
      o('-w --follow', 'Affiche les nouveaux messages en direct (Ctrl+C pour arrêter)'),
      o('-l --level', 'Gravité', val('gravité', '', { choices: [['err', 'erreurs'], ['warn', 'avertissements']] })),
      o('-C --clear', 'Efface les messages', { ...hidden, warn: 'Les messages du noyau seront effacés.' }),
    ], [], { sudo: true }),
    c(SYSTEM, 'pgrep', 'Trouve le numéro d\'un programme à partir de son nom.', 'chercher processus numéro pid programme', [
      o('-l --list-name', 'Affiche aussi le nom'),
      o('-a --list-full', 'Affiche la commande complète'),
      o('-f --full', 'Cherche dans toute la commande, pas seulement le nom'),
      o('-x --exact', 'Nom exact'),
      o('-u --euid', 'Seulement cet utilisateur', val('utilisateur', 'marie')),
      o('-c --count', 'Compte seulement'),
    ], [arg('pattern', 'Nom ou partie du nom', 'firefox', must)]),
    c(SYSTEM, 'pkill', 'Arrête les programmes dont le nom correspond.', 'arrêter tuer fermer programme bloqué', [
      o('-x --exact', 'Nom exact'),
      o('-f --full', 'Cherche dans toute la commande, pas seulement le nom'),
      o('-u --euid', 'Seulement cet utilisateur', val('utilisateur', 'marie')),
      o('-e --echo', 'Affiche chaque programme arrêté'),
      o('--signal', 'Signal envoyé', val('signal', '', { choices: [['TERM', 'demande l\'arrêt (par défaut)'], ['KILL', 'arrêt forcé immédiat'], ['HUP', 'recharge la configuration']] })),
    ], [arg('pattern', 'Nom ou partie du nom', 'firefox', must)], {
      check: (x) => (x.has('-x') ? [] : [warn('Tous les programmes dont le nom contient ce mot seront arrêtés. Vérifiez avec pgrep -l, ou ajoutez -x.')]),
    }),
    c(SYSTEM, 'htop', 'Affiche en direct les programmes, plus lisible que top (F10 pour quitter).', 'processeur mémoire lent processus', [
      o('-u --user', 'Seulement cet utilisateur', val('utilisateur', 'marie')),
      o('-t --tree', 'Affichage en arbre'),
      o('-d --delay', 'Dixièmes de seconde entre deux mises à jour', { ...hidden, ...val('dixièmes') }),
      o('-p --pid', 'Seulement ces numéros de processus', { ...hidden, ...val('PID') }),
    ]),
    c(SYSTEM, 'lscpu', 'Affiche les informations sur le processeur.', 'processeur cpu cœurs matériel', [o('-e --extended', 'Tableau par cœur', { attached: true })]),
    c(SYSTEM, 'lsusb', 'Affiche les appareils USB branchés.', 'usb appareil matériel clé', [
      o('-t --tree', 'Affichage en arbre'),
      o('-v --verbose', 'Tous les détails'),
    ]),
    c(SYSTEM, 'lspci', 'Affiche les cartes de la machine (graphique, réseau, son).', 'carte graphique réseau matériel pilote', [
      o('-k', 'Affiche le pilote utilisé'),
      o('-v', 'Plus de détails'),
      o('-nn', 'Ajoute les identifiants (pour chercher un pilote)', hidden),
    ]),
    c(SYSTEM, 'who', 'Affiche qui est connecté à la machine.', 'utilisateurs connectés session', [
      o('-b --boot', 'Date du dernier démarrage', hidden),
      o('-a --all', 'Toutes les informations', hidden),
    ]),
    c(SYSTEM, 'w', 'Affiche qui est connecté et ce qu\'il fait.', 'utilisateurs connectés session activité', [
      o('-s --short', 'Affichage court'),
      o('-h --no-header', 'Sans l\'en-tête', hidden),
    ], [arg('user', 'Utilisateur', 'marie')]),
    c(SYSTEM, 'watch', 'Relance une commande à intervalle régulier et affiche le résultat (Ctrl+C pour arrêter).', 'répéter surveiller actualiser direct', [
      o('-n --interval', 'Secondes entre deux lancements', val('secondes', '2')),
      o('-d --differences', 'Surligne ce qui change'),
      o('-t --no-title', 'Sans l\'en-tête'),
      o('-g --chgexit', 'S\'arrête quand le résultat change', hidden),
    ], [runs('Commande à relancer', 'df -h')]),
    c(SYSTEM, 'sleep', 'Attend un moment avant la suite.', 'attendre pause délai', [],
      [arg('time', 'Durée', '5', { ...must, suggestions: [['5', '5 secondes'], ['2m', '2 minutes'], ['1h', '1 heure']] })]),
    c(SYSTEM, 'nohup', 'Lance une commande qui continue après la fermeture du terminal (résultat dans nohup.out).', 'arrière-plan continuer fermer terminal', [],
      [runs('Commande à lancer', './sauvegarde.sh')]),
    c(SYSTEM, 'nice', 'Lance une commande en lui donnant moins de priorité.', 'priorité lent ralentir processeur', [
      o('-n --adjustment', 'Priorité, de -20 (forte) à 19 (faible)', val('niveau', '10')),
    ], [runs('Commande à lancer', 'tar -czf sauvegarde.tar.gz Documents')]),
    c(SYSTEM, 'renice', 'Change la priorité d\'un programme déjà lancé.', 'priorité lent processus', [
      o('-n --priority', 'Priorité, de -20 (forte) à 19 (faible)', val('niveau', '10')),
      o('-p --pid', 'Les valeurs sont des numéros de processus (par défaut)', hidden),
      o('-u --user', 'Les valeurs sont des utilisateurs', hidden),
    ], [arg('ids', 'Numéros de processus', '1234', { ...must, many: true })]),
    c(SYSTEM, 'jobs', 'Liste les commandes lancées en arrière-plan dans ce terminal.', 'arrière-plan tâches suspendues', [
      o('-l', 'Affiche aussi les numéros de processus'),
    ], [], { man: 'bash', builtin: true }),
    c(SYSTEM, 'bg', 'Continue en arrière-plan une commande suspendue (Ctrl+Z).', 'arrière-plan reprendre suspendue', [],
      [arg('job', 'Tâche (dernière par défaut)', '%1')], { man: 'bash', builtin: true }),
    c(SYSTEM, 'fg', 'Ramène au premier plan une commande en arrière-plan.', 'premier plan reprendre suspendue', [],
      [arg('job', 'Tâche (dernière par défaut)', '%1')], { man: 'bash', builtin: true }),
    c(SYSTEM, 'hostnamectl status', 'Affiche le nom de la machine et la version du système.', 'nom machine système version', [], [],
      { exact: true, bareAliases: ['hostnamectl'], man: 'hostnamectl' }),
    c(SYSTEM, 'hostnamectl set-hostname', 'Change le nom de la machine, pour toujours.', 'nom machine renommer', [],
      [arg('name', 'Nouveau nom', 'mon-serveur', must)], { exact: true, sudo: true, man: 'hostnamectl' }),
    c(SYSTEM, 'timedatectl status', 'Affiche l\'heure, le fuseau horaire et la synchronisation.', 'heure fuseau horaire date ntp', [], [],
      { exact: true, bareAliases: ['timedatectl'], man: 'timedatectl' }),
    c(SYSTEM, 'timedatectl set-timezone', 'Change le fuseau horaire.', 'heure fuseau horaire', [],
      [arg('zone', 'Fuseau horaire', 'Europe/Paris', must)], { exact: true, sudo: true, man: 'timedatectl' }),
    c(SYSTEM, 'timedatectl list-timezones', 'Liste les fuseaux horaires.', 'fuseau horaire liste', [], [], { exact: true, man: 'timedatectl' }),
    c(SYSTEM, 'blkid', 'Affiche l\'identifiant (UUID) et le type des disques.', 'uuid disque partition fstab', [],
      [arg('devices', 'Disques', '/dev/sdb1', { many: true })], { sudo: true }),
    c(SYSTEM, 'fdisk', 'Affiche ou modifie les partitions d\'un disque.', 'partition disque partitionner', [
      o('-l --list', 'Affiche les partitions, sans rien modifier'),
    ], [arg('device', 'Disque', '/dev/sdb', { many: true })], { sudo: true }),
    c(SYSTEM, 'mkfs', 'Formate une partition : tout son contenu est effacé.', 'formater effacer partition clé usb', [
      o('-t --type', 'Type de système de fichiers', val('type', '', { choices: [['ext4', 'Linux'], ['vfat', 'FAT32, lisible partout'], ['exfat', 'exFAT, gros fichiers']] })),
    ], [arg('device', 'Partition', '/dev/sdb1', must)], { sudo: true }),
    c(SYSTEM, 'fsck', 'Vérifie et répare une partition.', 'réparer vérifier disque erreurs partition', [
      o('-N', 'Simulation : montre ce qui serait fait'),
      o('-A', 'Toutes les partitions de /etc/fstab', hidden),
    ], [arg('device', 'Partition', '/dev/sdb1', { many: true })], {
      sudo: true, check: () => [warn('La partition doit être démontée avant (umount), sinon elle peut être abîmée.')],
    }),
    c(SYSTEM, 'dd', 'Copie octet par octet, par exemple une image sur une clé USB.', 'copier image iso clé usb disque graver', [], [
      arg('ops', 'Réglages', 'if=image.iso', { ...must, many: true, assign: true, describe: describeDd, suggestions: [['if=image.iso', 'fichier lu'], ['of=/dev/sdX', 'clé ou disque écrit'], ['bs=4M', 'blocs de 4 Mo'], ['status=progress', 'progression']] }),
    ], { sudo: true, noDash: true }),
    c(SYSTEM, 'sync', 'Écrit sur les disques tout ce qui est en attente (avant de retirer une clé).', 'écrire disque clé usb retirer', []),
    c(SYSTEM, 'type', 'Indique ce qu\'est une commande : programme, raccourci ou commande du shell.', 'commande quoi alias programme où', [
      o('-a', 'Toutes les possibilités'),
      o('-t', 'Un seul mot : alias, builtin, file…'),
    ], [names('Commandes', 'ls')], { man: 'bash', builtin: true }),
    c(SYSTEM, 'whereis', 'Trouve un programme, ses sources et son manuel.', 'où programme manuel chemin', [
      o('-b', 'Seulement le programme'),
      o('-m', 'Seulement le manuel'),
    ], [names('Programmes', 'python3')]),
    c(SYSTEM, 'man', 'Affiche le manuel d\'une commande (q pour quitter).', 'aide manuel documentation', [
      o('-k --apropos', 'Cherche ce mot dans les descriptions', { replaces: 'pages' }),
      o('-f --whatis', 'Description en une ligne', hidden),
    ], [arg('pages', 'Commande', 'ls', { ...must, many: true, describe: (v) => (/^\d$/.test(v) ? 'section du manuel' : null) })]),
  );

  vars.push(
    c(VARS, 'env', 'Affiche les variables, ou lance une commande avec d\'autres valeurs.', 'variables environnement lancer', [
      o('-i --ignore-environment', 'Part d\'un environnement vide'),
      o('-u --unset', 'Retire cette variable', val('variable', 'LANG')),
    ], [arg('vars', 'NOM=valeur, puis la commande', 'LANG=C', { many: true, assign: true })], { runs: true }),
    c(VARS, 'printenv', 'Affiche les variables d\'environnement.', 'variables environnement afficher valeur', [],
      [arg('names', 'Variables', 'PATH', { many: true })]),
    c(VARS, 'unset', 'Supprime une variable de ce terminal.', 'variable supprimer effacer', [
      o('-v', 'Les noms sont des variables (par défaut)', hidden), o('-f', 'Les noms sont des fonctions', hidden),
    ], [names('Variables', 'MODE')], { man: 'bash', builtin: true }),
  );

  network.push(
    c(NETWORK, 'ip neigh show', 'Affiche les machines vues sur le réseau local (table ARP).', 'arp voisins réseau local mac', ipOptions.filter((x) => x.flags[0] !== '-br'), [],
      { exact: true, preSub: true, aliases: ['ip n show', 'ip neighbour show'], bareAliases: ['ip n', 'ip neigh', 'ip neighbour'], man: 'ip ip-neighbour' }),
    c(NETWORK, 'traceroute', 'Affiche le chemin jusqu\'à une machine.', 'chemin route lenteur tracepath', [
      o('-n', 'Adresses IP sans les noms'),
      o('-m', 'Nombre maximal d\'étapes', val('étapes', '20')),
      o('-I --icmp', 'Utilise ICMP, comme ping'),
      o('-T --tcp', 'Utilise TCP (passe mieux certains pare-feu)', hidden),
    ], [host()]),
    c(NETWORK, 'nslookup', 'Interroge le DNS : quelle adresse pour ce nom ?', 'dns domaine nom adresse dig', [], [host('Nom de domaine'), dnsServer]),
    c(NETWORK, 'host', 'Interroge le DNS, en une ligne.', 'dns domaine nom adresse dig', [
      o('-t', 'Type d\'information', val('type', '', { choices: [['A', 'adresse IPv4'], ['AAAA', 'adresse IPv6'], ['MX', 'serveurs de messagerie'], ['TXT', 'textes']] })),
      o('-a', 'Toutes les informations', hidden),
    ], [host('Nom de domaine ou adresse IP'), dnsServer]),
    c(NETWORK, 'nc', 'Teste si un port répond, ou échange du texte par le réseau.', 'netcat port tester ouvert connexion', [
      o('-z', 'Teste seulement le port, sans envoyer de données'),
      o('-v', 'Affiche le résultat'),
      o('-w', 'Secondes d\'attente maximale', val('secondes', '3')),
      o('-u', 'UDP au lieu de TCP'),
      o('-l', 'Attend une connexion sur ce port', { warn: 'Le port sera ouvert à toutes les machines qui peuvent joindre celle-ci.' }),
    ], [arg('host', 'Machine', 'example.com'), arg('port', 'Port', '443', { many: true })], { aliases: ['netcat'] }),
  );

  ssh.push(
    c(SSH, 'sftp', 'Ouvre une session de transfert de fichiers avec une autre machine (get, put, exit).', 'transférer envoyer télécharger fichier distance ssh ftp', [
      o('-P', 'Port', val('port', '22')),
      identity,
      o('-r', 'Transfère les dossiers avec tout leur contenu', hidden),
    ], [arg('host', 'Utilisateur et machine', 'marie@192.168.1.10', must)]),
  );

  services.push(
    c(SERVICES, 'systemctl daemon-reload', 'Relit les fichiers de services après une modification.', 'recharger service modifié unit', [o('--user', 'Services de votre session', hidden)], [],
      { exact: true, sudo: true, man: 'systemctl' }),
    c(SERVICES, 'systemctl list-units', 'Liste les services et leur état.', 'liste services état échoué', [
      o('--type', 'Type', val('type', '', { choices: [['service', 'services'], ['timer', 'minuteries']] })),
      o('--failed', 'Seulement ceux en échec'),
      o('--all', 'Inclut les inactifs'),
      o('--state', 'État', { ...hidden, ...val('état') }),
      o('--user', 'Services de votre session', hidden),
    ], [], { exact: true, man: 'systemctl' }),
    c(SERVICES, 'systemctl is-active', 'Dit si un service tourne (active) ou non.', 'service état fonctionne script', [o('-q --quiet', 'N\'affiche rien, pour un script'), o('--user', 'Services de votre session', hidden)],
      [unit(must)], { exact: true, man: 'systemctl' }),
  );

  packages.push(
    c(PACKAGES, 'apt show', 'Affiche la description d\'un logiciel.', 'détails description version paquet informations', [],
      [pkg('Logiciels')], { aliases: ['apt-cache show'], man: 'apt apt-cache' }),
  );

  data.commands.push(...vars, ...files, ...text, ...archives, ...users, ...packages, ...network, ...firewall, ...ssh, ...services, ...system);
  data.categories = [FILES, TEXT, PACKAGES, NETWORK, FIREWALL, SSH, SERVICES, SYSTEM, USERS, ARCHIVES, VARS];
  if (typeof module === 'object' && module.exports) module.exports = data;
})(globalThis);
