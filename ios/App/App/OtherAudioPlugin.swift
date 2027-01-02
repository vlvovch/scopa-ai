import AVFoundation
import Foundation
import UIKit
import Capacitor

/// Whether the player listens to something of their own: the table music then
/// stays silent (src/platform/otherAudio.ts). Asked is what iOS has for just
/// this, the hint that another app plays and does not want to be mixed with;
/// the web view's own sounds are mixable and do not count. The system's
/// notification comes only to an app whose audio session is active, and here
/// that is the web view's, in another process, so the app also looks itself.
@objc(OtherAudioPlugin)
public class OtherAudioPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "OtherAudioPlugin"
    public let jsName = "OtherAudio"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "isPlaying", returnType: CAPPluginReturnPromise),
    ]

    private static let every: TimeInterval = 3
    /// Asking the audio session can take a moment: never on the main thread
    private let queue = DispatchQueue(label: "net.vvlabs.scopa.other-audio", qos: .utility)
    private var playing = false
    private var timer: Timer?

    override public func load() {
        let center = NotificationCenter.default
        center.addObserver(self, selector: #selector(look), name: UIApplication.didBecomeActiveNotification, object: nil)
        center.addObserver(self, selector: #selector(look), name: AVAudioSession.silenceSecondaryAudioHintNotification, object: nil)
        DispatchQueue.main.async {
            let timer = Timer(timeInterval: Self.every, repeats: true) { [weak self] _ in
                if UIApplication.shared.applicationState == .active { self?.look() }
            }
            timer.tolerance = 1
            RunLoop.main.add(timer, forMode: .common)
            self.timer = timer
        }
    }

    deinit {
        timer?.invalidate()
    }

    @objc func isPlaying(_ call: CAPPluginCall) {
        queue.async {
            self.playing = AVAudioSession.sharedInstance().secondaryAudioShouldBeSilencedHint
            call.resolve(["playing": self.playing])
        }
    }

    @objc private func look() {
        queue.async {
            let now = AVAudioSession.sharedInstance().secondaryAudioShouldBeSilencedHint
            guard now != self.playing else { return }
            self.playing = now
            self.notifyListeners("change", data: ["playing": now])
        }
    }
}
