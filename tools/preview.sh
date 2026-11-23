#!/bin/bash
# Screenshots of every protocol example in a gui-sandbox, into $1 (default: the scratch folder).
set -euo pipefail
here=$(cd "$(dirname "$0")/.." && pwd)
out=${1:-/mnt/scratch/omarchy-auth-prompts/remote-approval-slice4/cards}
mkdir -p "$out"
# Quickshell only imports from its own config folder: run a copy with the plugin files beside it.
stage=$(mktemp -d "${XDG_RUNTIME_DIR:-/tmp}/auth-cards-preview.XXXXXX")
trap 'rm -rf "$stage"' EXIT
cp "$here/tools/preview/shell.qml" "$here/plugin/Card.qml" "$here/plugin/AuthCard.qml" "$here/plugin/CardModel.js" "$stage/"
# The real shell theme module, so the preview uses the live theme.
cp -r /usr/share/omarchy/shell/Commons "$stage/Commons"
# shot <example> <png> <details 0|1>
shot() {
  local id=cards$RANDOM
  id=${id:0:8}
  gui-sandbox up --name "$id" --lifetime 2m -- env AUTH_CARDS_EXAMPLE="$1" AUTH_CARDS_MORE=1 \
    AUTH_CARDS_DETAILS="$3" quickshell -p "$stage" >/dev/null
  sleep 3
  gui-sandbox exec "$id" -- grim "$2" || true
  if [[ ${4-} ]]; then
    gui-sandbox key "$id" "$4"
    sleep 0.5
    grep -o "REPLY [A-Z]*" "${XDG_RUNTIME_DIR}/gs-$id/state/app.log" | sed "s/^/$(basename "$2"): $4 -> /" || echo "$(basename "$2"): $4 -> no reply"
  fi
  gui-sandbox down "$id" >/dev/null
}
for ex in "$here"/protocol/examples/*.json; do
  name=$(basename "$ex" .json)
  [[ $name == close ]] && continue
  key=""
  [[ $name == approval ]] && key=Return
  [[ $name == queued ]] && key=Escape
  shot "$ex" "$out/$name.png" 0 "$key"
  if [[ $name == approval ]]; then shot "$ex" "$out/$name-details.png" 1; fi
done
ls -la "$out"
