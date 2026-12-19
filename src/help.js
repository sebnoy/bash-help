// Contenu de l'onglet Aide : [titre, [paragraphes]].
(function (root) {
  const version = '0.6.0';
  const guide = [
    ['À quoi sert bash-help ?', [
      'bash-help vous aide à écrire et à comprendre des commandes Linux. Il fonctionne sans internet et sans intelligence artificielle.',
      'Il ne lance jamais vos commandes : vous les copiez, puis vous les collez vous-même dans le terminal avec Ctrl+Maj+V.',
    ]],
    ['Construire une commande', [
      'Dans « Construire », cherchez ce que vous voulez faire, par exemple « copier » ou « place disque », ou ouvrez un thème.',
      'Remplissez les champs et cochez les options : la commande s\'écrit en bas de la page. Cliquez ensuite sur « Copier ».',
      'Les recettes, en haut de la liste, regroupent toutes les étapes d\'une tâche, comme libérer de la place ou sauvegarder un dossier.',
    ]],
    ['Comprendre une commande', [
      'Dans « Taper / Expliquer », collez une commande : chaque partie est expliquée.',
      'Depuis un terminal, le plus rapide est de sélectionner la commande, puis de faire un clic du milieu dans la zone de texte.',
      'Le bouton « Modifier » ouvre la commande dans un formulaire déjà rempli. Il n\'apparaît que si le formulaire peut la reproduire fidèlement.',
    ]],
    ['Taper avec de l\'aide', [
      'Pendant la frappe, les commandes et les options possibles s\'affichent. Choisissez avec les flèches, validez avec Tab, fermez avec Échap.',
      'Vous pouvez aussi taper un mot courant : « supprimer » propose rm.',
    ]],
    ['Utiliser les favoris', [
      'Le bouton « Enregistrer » garde une commande dans « Favoris ».',
      'Écrivez entre doubles accolades ce qui change à chaque fois, par exemple ssh marie@{{serveur}} : la valeur vous sera demandée.',
      'Les favoris restent sur cet ordinateur. Pensez à les sauvegarder dans un fichier.',
    ]],
    ['Comprendre les alertes', [
      'En rouge : la commande peut détruire des données, couper un accès ou affaiblir la sécurité. En jaune : un point à vérifier.',
      'L\'absence d\'alerte ne garantit pas qu\'une commande est sans danger. Ne lancez pas une commande que vous ne comprenez pas.',
    ]],
    ['Commandes absentes de la base', [
      'L\'application lit alors le manuel installé sur l\'ordinateur, souvent en anglais. Les risques de ces commandes ne sont pas vérifiés.',
      'La version ouverte dans un navigateur ne peut pas lire les manuels.',
    ]],
  ];
  // Sous Windows (exe ou navigateur) : pas de clic du milieu, pas de manuels « man ».
  const forWindows = {
    'bash-help vous aide à écrire et à comprendre des commandes Linux. Il fonctionne sans internet et sans intelligence artificielle.':
      'bash-help vous aide à écrire et à comprendre des commandes Linux, à lancer dans WSL ou sur un serveur Linux par SSH. Il fonctionne sans internet et sans intelligence artificielle.',
    'Il ne lance jamais vos commandes : vous les copiez, puis vous les collez vous-même dans le terminal avec Ctrl+Maj+V.':
      'Il ne lance jamais vos commandes : vous les copiez, puis vous les collez vous-même dans le terminal avec Ctrl+V ou un clic droit.',
    'Depuis un terminal, le plus rapide est de sélectionner la commande, puis de faire un clic du milieu dans la zone de texte.':
      'Depuis un terminal, sélectionnez la commande, copiez-la (Ctrl+C ou clic droit), puis collez-la dans la zone de texte avec Ctrl+V.',
    'L\'application lit alors le manuel installé sur l\'ordinateur, souvent en anglais. Les risques de ces commandes ne sont pas vérifiés.':
      'Elles sont expliquées en partie seulement, et leurs risques ne sont pas vérifiés.',
    'La version ouverte dans un navigateur ne peut pas lire les manuels.':
      'Sous Linux, l\'application lit en plus le manuel installé ; Windows n\'en a pas.',
  };
  const api = { version, guide, forWindows };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BashHelpGuide = api;
})(globalThis);
