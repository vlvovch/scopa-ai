import Foundation
import UIKit
import Capacitor

/// The system's share sheet with the invitation to an online game
/// (src/platform/invitePlugin.ts).
@objc(InvitePlugin)
public class InvitePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "InvitePlugin"
    public let jsName = "Invite"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "share", returnType: CAPPluginReturnPromise),
    ]

    @objc func share(_ call: CAPPluginCall) {
        guard let text = call.getString("text"), let url = call.getString("url").flatMap(URL.init(string:)) else {
            call.reject("text and url are needed")
            return
        }
        let button = CGRect(
            x: call.getDouble("x") ?? 0, y: call.getDouble("y") ?? 0,
            width: call.getDouble("width") ?? 0, height: call.getDouble("height") ?? 0
        )
        DispatchQueue.main.async {
            guard let controller = self.bridge?.viewController, controller.presentedViewController == nil,
                  let view = self.bridge?.webView ?? controller.view else {
                call.resolve()
                return
            }
            let sheet = UIActivityViewController(activityItems: [text, url], applicationActivities: nil)
            // An iPad shows it beside the button, and stops the app if it does not know where that is
            sheet.popoverPresentationController?.sourceView = view
            sheet.popoverPresentationController?.sourceRect = button.isEmpty
                ? CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 1, height: 1)
                : button
            controller.present(sheet, animated: true) { call.resolve() }
        }
    }
}
