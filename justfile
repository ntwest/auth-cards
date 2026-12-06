# Model tests, the card's Qt behavior tests (offscreen, with qs.* stubs) and QML lint.
check:
    node plugin/test-card-model.js
    QT_FORCE_STDERR_LOGGING=1 QT_QPA_PLATFORM=offscreen QT_QUICK_BACKEND=software /usr/lib/qt6/bin/qmltestrunner -input tests/qml -import tests/qml/stubs
    /usr/lib/qt6/bin/qmllint -I plugin plugin/*.qml

# Growth limits. Observe mode reports findings and does not fail.
agent-practice-sprawl *ARGS:
    agent-practice-sprawl check {{ ARGS }}
