// Recettes : un objectif, des étapes. Les champs {{...}} sont demandés à l'utilisateur.
// steps : [explication, commande] ; examples : exemple affiché dans chaque champ.
(function (root) {
  const { tr } = typeof module === 'object' && module.exports ? require('./i18n.js') : root.BashHelpI18n;
  const recipes = [
    {
      name: 'Libérer de la place sur le disque', keywords: 'espace plein nettoyer ménage stockage',
      steps: [
        ['Voir la place libre', 'df -h /'],
        ['Trouver les plus gros dossiers', 'sudo du -xh -d 1 {{dossier}} | sort -hr | head -n 15'],
        ['Supprimer les logiciels devenus inutiles', 'sudo apt autoremove'],
        ['Effacer les fichiers d\'installation déjà utilisés', 'sudo apt clean'],
        ['Réduire les journaux du système à 200 Mo', 'sudo journalctl --vacuum-size=200M'],
      ],
      examples: { dossier: '/home' },
    },
    {
      name: 'Trouver les gros fichiers', keywords: 'taille espace plein volumineux',
      steps: [['Fichiers de plus de 100 Mo', 'find {{dossier}} -type f -size +100M']], examples: { dossier: '~/Téléchargements' },
    },
    {
      name: 'Retrouver un fichier par son nom', keywords: 'chercher perdu rechercher document',
      steps: [['Une partie du nom suffit', 'find {{dossier}} -iname "*{{nom}}*"']], examples: { dossier: '~', nom: 'facture' },
    },
    {
      name: 'Trouver les fichiers qui contiennent un texte', keywords: 'chercher mot contenu rechercher',
      steps: [['Affiche le fichier et le numéro de ligne', 'grep -rniF -- {{texte}} {{dossier}}']], examples: { texte: 'mot de passe', dossier: '~/Documents' },
    },
    {
      name: 'Mettre à jour tout le système', keywords: 'update upgrade mise à jour sécurité',
      steps: [['Logiciels du système', 'sudo apt update && sudo apt upgrade'], ['Logiciels Snap', 'sudo snap refresh']],
    },
    {
      name: 'Réparer une installation de logiciel bloquée', keywords: 'apt dpkg erreur cassé paquet',
      steps: [['Terminer les installations interrompues', 'sudo dpkg --configure -a'], ['Réparer ce qui manque', 'sudo apt install -f']],
    },
    {
      name: 'Arrêter un programme bloqué', keywords: 'figé planté lent fermer tuer processus',
      steps: [
        ['Voir les programmes les plus gourmands (q pour quitter)', 'top -o %CPU'],
        ['Demander l\'arrêt', 'killall {{programme}}'],
        ['S\'il résiste, forcer l\'arrêt', 'killall -9 {{programme}}'],
      ],
      examples: { programme: 'firefox' },
    },
    {
      name: 'Trouver ce qui utilise un port', keywords: 'port occupé déjà utilisé address already in use',
      steps: [['Voir le programme et son numéro (PID)', 'sudo lsof -i :{{port}}'], ['L\'arrêter', 'sudo kill {{numéro}}']],
      examples: { port: '80', 'numéro': '1234' },
    },
    {
      name: 'Comprendre une panne d\'internet', keywords: 'réseau connexion wifi ne marche pas dépannage',
      steps: [
        ['La machine a-t-elle une adresse ?', 'ip -br address show'],
        ['La box est-elle connue ? (ligne « default »)', 'ip route show'],
        ['Internet répond-il ?', 'ping -c 4 1.1.1.1'],
        ['Les noms de sites marchent-ils ? Sinon, le problème vient du DNS', 'ping -c 4 example.com'],
      ],
    },
    {
      name: 'Comprendre pourquoi un service ne marche pas', keywords: 'erreur panne nginx apache serveur journal',
      steps: [
        ['Voir son état', 'systemctl status {{service}}'],
        ['Lire ses derniers messages', 'sudo journalctl -u {{service}} -n 50'],
        ['Le redémarrer', 'sudo systemctl restart {{service}}'],
      ],
      examples: { service: 'nginx' },
    },
    {
      name: 'Sauvegarder un dossier', keywords: 'archive copie sauvegarde backup',
      steps: [['Crée une archive datée du jour', 'tar -czf {{destination}}/sauvegarde-$(date +%F).tar.gz {{dossier}}']],
      examples: { destination: '/media/usb', dossier: '~/Documents' },
    },
    {
      name: 'Sauvegarder un dossier chaque nuit', keywords: 'automatique planifier cron backup sauvegarde',
      steps: [
        ['Vérifier que la sauvegarde marche', 'tar -czf {{destination}}/sauvegarde-$(date +%F).tar.gz {{dossier}}'],
        ['Ouvrir vos tâches planifiées', 'crontab -e'],
        ['Y coller cette ligne, puis enregistrer', '0 3 * * * tar -czf {{destination}}/sauvegarde-$(date +\\%F).tar.gz {{dossier}}'],
      ],
      examples: { destination: '/media/usb', dossier: '~/Documents' },
    },
    {
      name: 'Ouvrir une clé USB dans le terminal', keywords: 'monter disque externe brancher',
      steps: [
        ['Trouver son nom (souvent sdb1)', 'lsblk'],
        ['L\'ouvrir dans /mnt', 'sudo mount /dev/{{nom}} /mnt'],
        ['Avant de la retirer', 'sudo umount /mnt'],
      ],
      examples: { nom: 'sdb1' },
    },
    {
      name: 'Se connecter à un serveur sans mot de passe', keywords: 'ssh clé connexion distance',
      steps: [
        ['Créer votre clé (une seule fois)', 'ssh-keygen -t ed25519'],
        ['L\'installer sur le serveur', 'ssh-copy-id {{utilisateur}}@{{serveur}}'],
        ['Se connecter', 'ssh {{utilisateur}}@{{serveur}}'],
      ],
      examples: { utilisateur: 'marie', serveur: '192.168.1.10' },
    },
    {
      name: 'Copier un dossier vers un serveur', keywords: 'envoyer transférer ssh rsync',
      steps: [
        ['Simulation, pour vérifier', 'rsync -avhn {{dossier}} {{utilisateur}}@{{serveur}}:{{destination}}'],
        ['Copie réelle', 'rsync -avhP {{dossier}} {{utilisateur}}@{{serveur}}:{{destination}}'],
      ],
      examples: { dossier: '~/site', utilisateur: 'marie', serveur: '192.168.1.10', destination: '/home/marie/' },
    },
    {
      name: 'Protéger un serveur avec le pare-feu', keywords: 'firewall ufw sécurité ssh',
      steps: [
        ['D\'abord, garder l\'accès SSH (port 22)', 'sudo ufw allow ssh'],
        ['Bloquer le reste des connexions entrantes', 'sudo ufw default deny incoming'],
        ['Activer le pare-feu', 'sudo ufw enable'],
        ['Vérifier', 'sudo ufw status verbose'],
      ],
    },
    {
      name: 'Créer un compte administrateur', keywords: 'utilisateur sudo ajouter',
      steps: [['Créer le compte', 'sudo adduser {{utilisateur}}'], ['Lui donner les droits d\'administrateur', 'sudo adduser {{utilisateur}} sudo']],
      examples: { utilisateur: 'marie' },
    },
    {
      name: 'Envoyer un projet sur GitHub', keywords: 'git publier dépôt push premier',
      steps: [
        ['Dans le dossier du projet, créer le dépôt', 'git init -b main'],
        ['Préparer tous les fichiers (vérifiez qu\'ils ne contiennent pas de mot de passe)', 'git add .'],
        ['Les enregistrer', 'git commit -m {{message}}'],
        ['Relier le projet au dépôt créé sur GitHub', 'git remote add origin {{adresse}}'],
        ['Envoyer', 'git push -u origin main'],
      ],
      examples: { message: 'Première version', adresse: 'https://github.com/marie/projet.git' },
    },
    {
      name: 'Annuler le dernier commit Git', keywords: 'erreur revenir arrière',
      steps: [
        ['Pas encore envoyé : l\'annuler en gardant les changements', 'git reset --soft HEAD~1'],
        ['Déjà envoyé : créer un commit inverse', 'git revert HEAD'],
      ],
    },
    {
      name: 'Nettoyer Docker', keywords: 'espace place images conteneurs',
      steps: [['Voir la place utilisée', 'docker system df'], ['Supprimer ce qui ne sert plus', 'docker system prune']],
    },
  ];
  // Traduit aussi le nom des champs et leurs exemples.
  const localCommand = (command) => tr(command).replace(/\{\{(.+?)\}\}/g, (_, f) => `{{${tr(f)}}}`);
  const localized = recipes.map((r) => ({
    ...r,
    steps: r.steps.map(([text, command]) => [text, localCommand(command)]),
    examples: Object.fromEntries(Object.entries(r.examples || {}).map(([f, v]) => [tr(f), tr(v)])),
  }));

  if (typeof module === 'object' && module.exports) module.exports = { recipes: localized, source: recipes };
  else root.BashHelpRecipes = { recipes: localized };
})(globalThis);
