import CoreHaptics
import Foundation
import UIKit
import Capacitor

/// What a player feels in the hand. When that is so is the web layer's
/// decision (src/platform/vibration.ts); iOS leaves it out where the player
/// has turned off System Haptics, and an iPad has nothing to do it with.
@objc(VibrationPlugin)
public class VibrationPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "VibrationPlugin"
    public let jsName = "Vibration"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "isAvailable", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "feel", returnType: CAPPluginReturnPromise),
    ]

    private lazy var card = UIImpactFeedbackGenerator(style: .light)
    private lazy var strong = UIImpactFeedbackGenerator(style: .heavy)
    private lazy var win = UINotificationFeedbackGenerator()

    @objc func isAvailable(_ call: CAPPluginCall) {
        call.resolve(["available": CHHapticEngine.capabilitiesForHardware().supportsHaptics])
    }

    @objc func feel(_ call: CAPPluginCall) {
        let what = call.getString("what")
        DispatchQueue.main.async {
            switch what {
            case "win":
                self.win.notificationOccurred(.success)
            case "strong":
                self.strong.impactOccurred()
            default:
                self.card.impactOccurred()
                // Ready for the next one, which then comes without a delay
                self.card.prepare()
            }
            call.resolve()
        }
    }
}
