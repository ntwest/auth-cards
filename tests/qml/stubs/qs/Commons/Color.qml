pragma Singleton
import QtQuick
QtObject {
    property string sshOverride: ""
    component PolkitColors: QtObject {
        property color background: "#101315"
        property color text: "#e6e9eb"
        property color accent: "#e68e0d"
        property color textError: "#ee6666"
        property color scrim: "#80101315"
    }
    property color scrim: "#80101315"
    property PolkitColors polkit: PolkitColors {}
    function alpha(value, opacity) { return Qt.rgba(value.r, value.g, value.b, opacity) }
    function pick(key, fallback) {
        if (key === "ssh-askpass.accent" && sshOverride)
            return sshOverride
        return fallback
    }
}
