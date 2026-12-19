import ExpoModulesCore

/// The notification React Native's `RCTLinkingManager` turns into a JS `url` event. The name is
/// private to `RCTLinkingManager.mm`; expo-router and Expo's scene delegate spell it out the same way.
private let reactNativeOpenURL = Notification.Name("RCTOpenURLNotification")

/**
 Delivers a Home Screen quick action as the deep link in its `userInfo["url"]` (written to
 Info.plist by `plugins/app-shortcuts.ts`), so expo-router opens it like any other link.

 UIKit hands quick actions to the app delegate, never to Linking. Expo's scene delegate forwards
 them here both when one cold-starts the app and when the app is already running.
 */
public class AppShortcutsAppDelegateSubscriber: ExpoAppDelegateSubscriber {
  public func application(
    _ application: UIApplication,
    performActionFor shortcutItem: UIApplicationShortcutItem,
    completionHandler: @escaping (Bool) -> Void
  ) {
    guard let link = shortcutItem.userInfo?["url"] as? String, let url = URL(string: link) else {
      completionHandler(false)
      return
    }

    // Opened as a URL: expo-linking keeps it as the launch link, which is where expo-router looks
    // on a cold start, before JS listens for `url` events.
    let observer = OpenURLObserver(link: link)
    _ = application.delegate?.application?(application, open: url, options: [:])

    // While the app runs, expo-router follows React Native's `url` events. Under the scene life
    // cycle `RCTLinkingManager` posts nothing for an app-delegate URL, so announce it here.
    if !observer.wasNotified {
      NotificationCenter.default.post(name: reactNativeOpenURL, object: self, userInfo: ["url": link])
    }
    completionHandler(true)
  }
}

/// Notes whether something already announced `link` to React Native, so it isn't opened twice.
private final class OpenURLObserver: NSObject {
  private let link: String
  private(set) var wasNotified = false

  init(link: String) {
    self.link = link
    super.init()
    NotificationCenter.default.addObserver(
      self,
      selector: #selector(didOpenURL(_:)),
      name: reactNativeOpenURL,
      object: nil
    )
  }

  deinit {
    NotificationCenter.default.removeObserver(self)
  }

  @objc
  private func didOpenURL(_ notification: Notification) {
    wasNotified = wasNotified || notification.userInfo?["url"] as? String == link
  }
}
