#!/bin/bash
# Screenshots of every protocol example in a gui-sandbox, into $1 (default: the scratch folder).
set -euo pipefail
here=$(cd "$(dirname "$0")/.." && pwd)
out=${1:-/mnt/scratch/omarchy-auth-prompts/remote-approval-slice4/cards}
mkdir -p "$out"
# Quickshell only imports from its own config folder: run a copy with the plugin files beside it.
stage=$(mktemp -d "${XDG_RUNTIME_DIR:-/tmp}/auth-cards-preview.XXXXXX")
trap 'rm -rf "$stage"' EXIT
cp "$here/tools/preview/shell.qml" "$here/plugin/Card.qml" "$here/plugin/AuthCard.qml" "$here/plugin/CardModel.js" "$here/plugin/Accent.js" "$stage/"
# The real shell theme module, so the preview uses the live theme.
cp -r /usr/share/omarchy/shell/Commons "$stage/Commons"
# shot <example> <png> <details 0|1>
shot() {
  local id=cards$RANDOM
  id=${id:0:8}
  gui-sandbox up --name "$id" --lifetime 2m -- env AUTH_CARDS_EXAMPLE="$1" AUTH_CARDS_MORE=1 \
    AUTH_CARDS_DETAILS="$3" AUTH_CARDS_PIN_HELPER="$here/tools/preview/card-pin-stub" \
    AUTH_CARDS_STUB_UNTRUSTED="${UNTRUSTED-0}" quickshell -p "$stage" >/dev/null
  sleep 3
  gui-sandbox exec "$id" -- grim "$2" || true
  # A PIN card: type a dummy PIN, shoot the masked field, then Enter sends it to the stub.
  if [[ ${PIN-} ]]; then
    local -a digits
    read -ra digits <<<"$PIN"
    gui-sandbox key "$id" "${digits[@]}"
    sleep 0.5
    gui-sandbox exec "$id" -- grim "${2%.png}-typed.png" || true
  fi
  if [[ ${4-} ]]; then
    gui-sandbox key "$id" "$4"
    sleep 0.5
    [[ ${PIN-} ]] && { gui-sandbox exec "$id" -- grim "${2%.png}-sent.png" || true; }
    grep -o "REPLY [A-Z-]*\( exit [0-9]*\)\?" "${XDG_RUNTIME_DIR}/gs-$id/state/app.log" | sed "s/^/$(basename "$2"): $4 -> /" || echo "$(basename "$2"): $4 -> no reply"
  fi
  gui-sandbox down "$id" >/dev/null
}
for ex in "$here"/protocol/examples/*.json; do
  name=$(basename "$ex" .json)
  [[ $name == close ]] && continue
  if [[ $name == pin ]]; then
    PIN="0 0 0 0" shot "$ex" "$out/pin.png" 0 Return
    UNTRUSTED=1 shot "$ex" "$out/pin-untrusted.png" 0 Escape
    continue
  fi
  if [[ $name == pin-root ]]; then
    PIN="0 0 0 0" shot "$ex" "$out/pin-root.png" 0 Return
    continue
  fi
  key=""
  [[ $name == approval ]] && key=Return
  [[ $name == queued ]] && key=Escape
  shot "$ex" "$out/$name.png" 0 "$key"
  if [[ $name == approval ]]; then shot "$ex" "$out/$name-details.png" 1; fi
done
ls -la "$out"
