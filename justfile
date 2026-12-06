set shell := ["sh", "-eu", "-c"]
set positional-arguments

default:
    @just --list --unsorted

setup: setup-ts

setup-ts:
    npm ci

format-check: format-check-sh format-check-config

lint: lint-qml lint-ts lint-schema lint-json lint-sh lint-config

typecheck:
    npm run typecheck

test: test-js test-qml

check: format-check lint typecheck test docs-check agent-practice-sprawl

ci: check

test-js:
    node plugin/test-card-model.js

test-qml:
    #!/bin/sh
    set -eu
    q=${QMLTESTRUNNER:-/usr/lib/qt6/bin/qmltestrunner}
    command -v "$q" >/dev/null || { echo "install Qt 6.8 or later qmltestrunner, or set QMLTESTRUNNER" >&2; exit 1; }
    QT_FORCE_STDERR_LOGGING=1 QT_QPA_PLATFORM=offscreen QT_QUICK_BACKEND=software "$q" -input tests/qml -import tests/qml/stubs

lint-qml:
    #!/bin/sh
    set -euf
    IFS='
    '
    set -- $(git -c core.quotepath=off ls-files -- '*.qml')
    [ "$#" -gt 0 ] || { echo "lint-qml: no tracked .qml files" >&2; exit 1; }
    # Stage the preview's sibling imports exactly as preview.sh does, on scratch.
    stage=$(mktemp -d "${TMPDIR:-/mnt/scratch}/auth-cards-qmllint.XXXXXX")
    trap 'rm -rf "$stage"' EXIT
    cp .qmllint.ini "$stage/"
    for f in "$@"; do
        if [ "$f" = tools/preview/shell.qml ]; then
            cp plugin/Card.qml plugin/AuthCard.qml plugin/CardModel.js plugin/Accent.js "$stage/"
            cp "$f" "$stage/shell.qml"
            just qmllint --max-warnings 0 -I plugin -I tests/qml/stubs "$stage/shell.qml"
        else
            case "$f" in
                tests/qml/stubs/qs/Commons/*)
                    just qmllint --max-warnings 0 -I plugin -I tests/qml/stubs -i tests/qml/stubs/qs/Commons/qmldir "$f" ;;
                *) just qmllint --max-warnings 0 -I plugin -I tests/qml/stubs "$f" ;;
            esac
        fi
    done

qmllint *args:
    #!/bin/sh
    set -eu
    q=${QMLLINT:-}
    if [ -z "$q" ]; then
        for c in qmllint6 qmllint-qt6 qmllint /usr/lib/qt6/bin/qmllint /usr/lib64/qt6/bin/qmllint; do
            if command -v "$c" >/dev/null 2>&1; then q=$c; break; fi
        done
    fi
    command -v "$q" >/dev/null 2>&1 || { echo "install Qt 6.8 or later qmllint, or set QMLLINT" >&2; exit 1; }
    exec "$q" --json - "$@"

lint-ts:
    npm run lint

lint-schema:
    #!/bin/sh
    set -euf
    command -v uvx >/dev/null || { echo "install uv (for pinned check-jsonschema)" >&2; exit 1; }
    uvx --from check-jsonschema==0.35.0 check-jsonschema --check-metaschema protocol/card-v1.schema.json
    IFS='
    '
    set -- $(git ls-files -- 'protocol/examples/*.json')
    [ "$#" -gt 0 ] || { echo "lint-schema: no tracked examples" >&2; exit 1; }
    uvx --from check-jsonschema==0.35.0 check-jsonschema --schemafile protocol/card-v1.schema.json "$@"

lint-json:
    git ls-files -z -- '*.json' | xargs -0 -r node -e 'const fs = require("node:fs"); for (const f of process.argv.slice(1)) JSON.parse(fs.readFileSync(f, "utf8"));'

lint-sh:
    #!/bin/sh
    set -euf
    for t in shfmt shellcheck; do
        command -v "$t" >/dev/null || { echo "install $t" >&2; exit 1; }
    done
    IFS='
    '
    set -- $(git ls-files -z | xargs -0 -r shfmt -f)
    [ "$#" -gt 0 ] || { echo "lint-sh: no tracked shell scripts" >&2; exit 1; }
    shellcheck "$@"

format-check-sh:
    #!/bin/sh
    set -euf
    command -v shfmt >/dev/null || { echo "install shfmt" >&2; exit 1; }
    IFS='
    '
    set -- $(git ls-files -z | xargs -0 -r shfmt -f)
    [ "$#" -gt 0 ] || { echo "format-check-sh: no tracked shell scripts" >&2; exit 1; }
    shfmt -d "$@"

format-sh:
    #!/bin/sh
    set -euf
    command -v shfmt >/dev/null || { echo "install shfmt" >&2; exit 1; }
    IFS='
    '
    set -- $(git ls-files -z | xargs -0 -r shfmt -f)
    [ "$#" -gt 0 ] || { echo "format-sh: no tracked shell scripts" >&2; exit 1; }
    shfmt -w "$@"

format-check-config: format-check-just-config format-check-toml-config

lint-config: lint-md-config lint-yaml-config lint-toml-config

format-check-just-config:
    #!/bin/sh
    set -euf
    IFS='
    '
    set -- $(git ls-files -- '*justfile' '*Justfile' '*.just')
    for f in "$@"; do just --unstable --fmt --check --justfile "$f"; done

format-check-toml-config:
    #!/bin/sh
    set -euf
    IFS='
    '
    set -- $(git ls-files -- '*.toml')
    [ "$#" -gt 0 ] || { echo "no TOML files; skipping"; exit 0; }
    command -v taplo >/dev/null || { echo "install taplo" >&2; exit 1; }
    taplo fmt --check "$@"

lint-toml-config:
    #!/bin/sh
    set -euf
    IFS='
    '
    set -- $(git ls-files -- '*.toml')
    [ "$#" -gt 0 ] || { echo "no TOML files; skipping"; exit 0; }
    command -v taplo >/dev/null || { echo "install taplo" >&2; exit 1; }
    taplo lint "$@"

lint-md-config:
    #!/bin/sh
    set -euf
    IFS='
    '
    set -- $(git ls-files -- '*.md')
    [ "$#" -gt 0 ] || { echo "no Markdown files; skipping"; exit 0; }
    [ -x node_modules/.bin/markdownlint-cli2 ] || { echo "run just setup-ts" >&2; exit 1; }
    node_modules/.bin/markdownlint-cli2 "$@"

lint-yaml-config:
    #!/bin/sh
    set -euf
    IFS='
    '
    set -- $(git ls-files -- '*.yaml' '*.yml')
    [ "$#" -gt 0 ] || { echo "no YAML files; skipping"; exit 0; }
    command -v uvx >/dev/null || { echo "install uv (for pinned yamllint)" >&2; exit 1; }
    uvx --from yamllint==1.37.1 yamllint --strict "$@"

fmt: format-sh
    just --unstable --fmt
    git ls-files -z -- '*.toml' | xargs -0 -r taplo fmt

docs-check:
    command -v agent-practice-docs >/dev/null || { echo "install agent-practice-docs" >&2; exit 1; }
    agent-practice-docs check --strict

docs: docs-check

# Observe mode reports policy findings; strict still fails on missing fast sources.
agent-practice-sprawl *args:
    command -v agent-practice-sprawl >/dev/null || { echo "install agent-practice-sprawl" >&2; exit 1; }
    agent-practice-sprawl check --no-update --strict "$@"
