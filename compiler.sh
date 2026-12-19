#!/usr/bin/env bash
# bash-help : compile les paquets depuis le PC Linux.
#   ./compiler.sh            .deb Linux + exe Windows portable
#   ./compiler.sh linux      .deb seulement
#   ./compiler.sh windows    exe seulement
# Résultat : livraison/ (bash-help_<version>_amd64.deb, bash-help-<version>.exe, SHA256SUMS).
# Les fichiers des versions précédentes sont rangés dans livraison/old/.
set -euo pipefail
cd "$(dirname "$0")"

cible="${1:-tout}"
case "$cible" in tout | linux | windows) ;; *) echo "Usage : $0 [linux|windows]" >&2; exit 1 ;; esac
version="$(node -p "require('./package.json').version")"
mkdir -p livraison/old

echo "== Anciennes versions rangées dans livraison/old/"
for f in livraison/bash-help_*_amd64.deb livraison/bash-help-*.exe; do
  [ -f "$f" ] || continue
  case "$(basename "$f")" in
    "bash-help_${version}_amd64.deb" | "bash-help-${version}.exe") ;;
    *) mv -n -- "$f" livraison/old/ && echo "  $(basename "$f")" ;;
  esac
done

echo "== Tests"
npm test --silent

echo "== Licences des composants (Linux et Windows)"
npm run --silent licenses >/dev/null

if [[ "$cible" == tout || "$cible" == linux ]]; then
  echo "== Linux (.deb)"
  npm run --silent build
  cp "src-tauri/target/release/bundle/deb/bash-help_${version}_amd64.deb" livraison/
fi

if [[ "$cible" == tout || "$cible" == windows ]]; then
  echo "== Windows (exe portable, cible msvc via cargo-xwin)"
  # llvm-rc (icône et informations de l'exe) : celui d'Ubuntu est installé sous un nom versionné.
  for d in /usr/lib/llvm-*/bin; do [[ -x "$d/llvm-rc" ]] && export PATH="$PATH:$d"; done
  for outil in cargo-xwin llvm-rc lld-link clang; do
    command -v "$outil" >/dev/null || { echo "Outil manquant : $outil" >&2; exit 1; }
  done
  npm run --silent build:windows
  cp src-tauri/target/x86_64-pc-windows-msvc/release/bash-help.exe "livraison/bash-help-${version}.exe"
fi

echo "== Empreintes"
(cd livraison && sha256sum -- bash-help_"${version}"_amd64.deb bash-help-"${version}".exe 2>/dev/null > SHA256SUMS || true; cat SHA256SUMS)
echo "== Terminé"
ls -lh livraison
