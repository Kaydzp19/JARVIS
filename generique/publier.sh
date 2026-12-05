#!/usr/bin/env bash
# Construction Vercel : interface/ à la racine du site, la démo (generique-demo/site, À CÔTÉ de ce dossier) dans /demo/.
# Si Vercel n'a pas fourni le dossier voisin, il est téléchargé depuis le dépôt public, au même commit.
set -euo pipefail
rm -rf publie && cp -R interface publie
D=../generique-demo/site
if [ ! -d "$D" ] && [ -n "${VERCEL_GIT_COMMIT_SHA:-}" ]; then
  T=$(mktemp -d)
  curl -sfL "https://codeload.github.com/${VERCEL_GIT_REPO_OWNER}/${VERCEL_GIT_REPO_SLUG}/tar.gz/${VERCEL_GIT_COMMIT_SHA}" \
    | tar -xz -C "$T" --strip-components=1 --wildcards '*/generique-demo/site/*'
  D="$T/generique-demo/site"
fi
if [ -d "$D" ]; then cp -R "$D" publie/demo; echo "Démo publiée dans /demo/."
elif [ -n "${VERCEL:-}" ]; then echo "Démo introuvable : /demo/ ne serait pas publié." >&2; exit 1
fi
