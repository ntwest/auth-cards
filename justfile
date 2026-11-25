# Model tests and QML lint.
check:
    node plugin/test-card-model.js
    /usr/lib/qt6/bin/qmllint -I plugin plugin/*.qml

# Growth limits. Observe mode reports findings and does not fail.
sprawl *ARGS:
    /home/ntw/.claude/plugins/marketplaces/agent-plugins-local/plugins/sprawl/scripts/sprawl check {{ARGS}}
