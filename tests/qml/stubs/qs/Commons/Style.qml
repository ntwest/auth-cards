pragma Singleton
import QtQuick
QtObject {
    component Spacing: QtObject { property int panelPadding: 16; property int controlHeight: 42 }
    component FontSizes: QtObject { property string menuFamily: "sans-serif"; property int body: 18; property int bodySmall: 14; property int iconLarge: 22 }
    property int cornerRadius: 8
    property int gapsOut: 16
    property Spacing spacing: Spacing {}
    property FontSizes font: FontSizes {}
    function space(value) { return value }
}
