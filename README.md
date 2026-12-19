**Français** | [English](README.en.md)

# bash-help

bash-help aide à écrire et à comprendre des commandes Linux, en français ou en anglais.
Il fonctionne sans internet et sans intelligence artificielle, et ne lance jamais vos commandes : vous les copiez vous-même dans le terminal.

## Fonctions

- **Construire une commande** : cherchez ce que vous voulez faire (« copier », « ouvrir un port »), remplissez les champs, copiez le résultat. La base contient 240 commandes : fichiers, texte, réseau, pare-feu, SSH, mises à jour, Git, Docker, tâches planifiées…
- **Comprendre une commande** : collez-la, et chaque partie est expliquée, y compris les enchaînements (`|`, `&&`, `sudo`, `ssh`…).
- **Aide pendant la frappe** : les commandes et options possibles s'affichent avec leur explication.
- **Modifier** : rouvrez une commande existante dans un formulaire déjà rempli.
- **Recettes** : les étapes d'une tâche complète, comme libérer de la place ou sauvegarder un dossier chaque nuit.
- **Favoris** : enregistrez vos commandes, avec des champs à remplir comme `ssh marie@{{serveur}}`.
- **Alertes** : les commandes risquées sont signalées. L'absence d'alerte ne garantit pas qu'une commande est sans danger.

L'application ajoute deux fonctions que la page web n'a pas :

- **Manuels** : les commandes absentes de la base sont expliquées avec les manuels installés sur l'ordinateur.
- **Raccourci clavier** (GNOME) : sélectionnez une commande dans le terminal, puis appuyez sur Super+B. À activer dans « Aide ».

## Installer

Pour Ubuntu 22.04 ou plus récent, ou Debian 12 ou plus récente, sur PC 64 bits :

1. Téléchargez le fichier `.deb` de la [dernière version](https://github.com/sebnoy/bash-help/releases/latest).
2. Dans le dossier de téléchargement, lancez :

```bash
sudo apt install ./bash-help_*_amd64.deb
```

## Essayer sans installer

Ouvrez `index.html` dans un navigateur.

## Compiler l'application

### Dépendances

Sous Ubuntu 22.04 ou plus récent, ou Debian 12 ou plus récente :

```bash
sudo apt update
sudo apt install libwebkit2gtk-4.1-dev build-essential curl wget file libxdo-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev
```

Il faut aussi :

- [Rust](https://www.rust-lang.org/tools/install), version stable récente ;
- [Node.js](https://nodejs.org) 20 ou plus récent, avec npm.

### Compilation

```bash
npm install
npm run build
```

Le paquet est créé dans `src-tauri/target/release/bundle/deb/`. Pour l'installer :

```bash
sudo apt install ./src-tauri/target/release/bundle/deb/bash-help_*.deb
```

### Développement

```bash
npm run dev        # lance l'application sans créer de paquet
npm test           # lance les tests
npm run licenses   # met à jour la liste des licences après un changement de dépendances
```

## Organisation du code

| Fichier | Rôle |
|---|---|
| `src/commands.js`, `src/linux.js`, `src/dev.js` | Base des commandes |
| `src/recipes.js` | Recettes |
| `src/engine.js` | Analyse, explication et construction des commandes |
| `src/manual.js` | Lecture des manuels |
| `src/app.js` | Interface |
| `src/en.js` | Traduction anglaise |
| `src-tauri/` | Application (Tauri) |

## Licence

Copyright © 2026 Sébastien N. Contact : contact@cypherlux.com

[PolyForm Strict 1.0.0](LICENSE.md) : utilisation non commerciale autorisée, sans redistribution ni modification. Seul le texte de la licence fait foi.
