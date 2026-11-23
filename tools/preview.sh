#!/bin/bash
# Screenshots of every protocol example in a gui-sandbox, into $1 (default: the scratch folder).
set -euo pipefail
here=$(cd "$(dirname "$0")/.." && pwd)
out=${1:-/mnt/scratch/omarchy-auth-prompts/remote-approval-slice4/cards}
mkdir -p "$out"
# Quickshell only imports from its own config folder: run a copy with the plugin files beside it.
stage=$(mktemp -d "${XDG_RUNTIME_DIR:-/tmp}/auth-cards-preview.XXXXXX")
trap 'rm -rf "$stage"' EXIT
cp "$here/tools/preview/shell.qml" "$here/plugin/Card.qml" "$here/plugin/CardModel.js" "$stage/"
for ex in "$here"/protocol/examples/*.json; do
  name=$(basename "$ex" .json)
  [[ $name == close ]] && continue
  id=cards$RANDOM
  id=${id:0:8}
  gui-sandbox up --name "$id" --lifetime 2m -- env AUTH_CARDS_EXAMPLE="$ex" AUTH_CARDS_MORE=1 \
    quickshell -p "$stage" >/dev/null
  sleep 3
  gui-sandbox exec "$id" -- grim "$out/$name.png" || true
  if [[ $name == approval ]]; then
    gui-sandbox key "$id" Escape
    sleep 0.5
  fi
  gui-sandbox down "$id" >/dev/null
done
ls -la "$out"
