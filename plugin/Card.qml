// One approval card: title, state line, labelled rows and two buttons. Presentation only; the
// host (shell.qml) owns replies. Colours and font come in as properties, so this file has no
// theme import: the host maps the shell's theme onto them.
import QtQuick

FocusScope {
    id: root
    property string title: ""
    property string state: "waiting"
    property var rows: []
    property int moreWaiting: 0
    property real secondsLeft: 0
    property color accent: "#e6a23c"
    property color background: "#1e1e1e"
    property color foreground: "#e0e0e0"
    property color muted: Qt.rgba(foreground.r, foreground.g, foreground.b, 0.6)
    property color warningFill: "#b91c1c"
    property string fontFamily: "monospace"
    property real unit: 1
    signal approveRequested
    signal cancelRequested

    readonly property real pad: 16 * unit
    implicitWidth: 560 * unit
    implicitHeight: column.implicitHeight + pad * 2
    focus: true

    function stateText() {
        if (state === "queued") return "Waiting for its turn"
        if (state === "touch") return "Touch your security key"
        if (state === "error") return "This request failed"
        if (state === "cancelled") return "Cancelled"
        return "Enter to approve, Escape to cancel" + (secondsLeft > 0 ? " · " + Math.ceil(secondsLeft) + " s" : "")
    }

    Keys.onReturnPressed: if (state === "waiting") root.approveRequested()
    Keys.onEnterPressed: if (state === "waiting") root.approveRequested()
    Keys.onEscapePressed: root.cancelRequested()

    Rectangle {
        anchors.fill: parent
        color: root.background
        border.color: root.accent
        border.width: Math.max(1, 2 * root.unit)
        radius: 6 * root.unit
    }

    Column {
        id: column
        x: root.pad
        y: root.pad
        width: root.width - root.pad * 2
        spacing: 10 * root.unit

        Rectangle {
            width: pillText.implicitWidth + 16 * root.unit
            height: pillText.implicitHeight + 8 * root.unit
            radius: 4 * root.unit
            color: root.accent
            Text {
                id: pillText
                anchors.centerIn: parent
                text: "Remote approval"
                color: "#111111"
                font.family: root.fontFamily
                font.bold: true
                font.pixelSize: 13 * root.unit
            }
        }

        Text {
            width: parent.width
            text: root.title
            color: root.foreground
            font.family: root.fontFamily
            font.pixelSize: 18 * root.unit
            font.bold: true
            wrapMode: Text.Wrap
            textFormat: Text.PlainText
        }

        Repeater {
            model: root.rows
            delegate: Rectangle {
                required property var modelData
                width: column.width
                height: rowText.implicitHeight + (modelData.kind === "warning" ? 12 : 4) * root.unit
                color: modelData.kind === "warning" ? root.warningFill : "transparent"
                radius: 3 * root.unit
                Text {
                    id: rowText
                    anchors.verticalCenter: parent.verticalCenter
                    x: modelData.kind === "warning" ? 6 * root.unit : 0
                    width: parent.width - x * 2
                    textFormat: Text.PlainText
                    wrapMode: Text.WrapAnywhere
                    font.family: root.fontFamily
                    font.pixelSize: 14 * root.unit
                    color: modelData.kind === "warning" ? "#ffffff"
                         : modelData.kind === "reported" ? root.muted : root.foreground
                    text: modelData.label + ": " + modelData.value
                          + (modelData.kind === "reported" ? "  (reported)"
                             : modelData.kind === "observed" ? "  (seen by this seat)" : "")
                }
            }
        }

        Text {
            width: parent.width
            text: root.stateText()
            color: root.state === "touch" ? root.accent : root.muted
            font.family: root.fontFamily
            font.pixelSize: 14 * root.unit
            font.bold: root.state === "touch"
            textFormat: Text.PlainText
            SequentialAnimation on opacity {
                running: root.state === "touch"
                loops: Animation.Infinite
                NumberAnimation { to: 0.35; duration: 450 }
                NumberAnimation { to: 1; duration: 450 }
            }
        }

        Text {
            visible: root.moreWaiting > 0
            text: root.moreWaiting + " more waiting"
            color: root.muted
            font.family: root.fontFamily
            font.pixelSize: 13 * root.unit
        }

        Row {
            spacing: 10 * root.unit
            visible: root.state === "waiting"
            Repeater {
                model: [{label: "Approve", primary: true}, {label: "Cancel", primary: false}]
                delegate: Rectangle {
                    required property var modelData
                    width: buttonText.implicitWidth + 24 * root.unit
                    height: buttonText.implicitHeight + 12 * root.unit
                    radius: 4 * root.unit
                    color: modelData.primary ? root.accent : "transparent"
                    border.color: root.accent
                    border.width: 1
                    Text {
                        id: buttonText
                        anchors.centerIn: parent
                        text: modelData.label
                        color: modelData.primary ? "#111111" : root.foreground
                        font.family: root.fontFamily
                        font.pixelSize: 14 * root.unit
                    }
                    MouseArea {
                        anchors.fill: parent
                        onClicked: modelData.primary ? root.approveRequested() : root.cancelRequested()
                    }
                }
            }
        }
    }
}
