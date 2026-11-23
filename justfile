# Model tests and QML lint.
check:
    node plugin/test-card-model.js
    /usr/lib/qt6/bin/qmllint -I plugin plugin/*.qml || true
