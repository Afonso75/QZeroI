import UIKit
import Capacitor
import FirebaseCore
import FirebaseMessaging
import UserNotifications
import os.log

@UIApplicationMain
class AppDelegate: UIResponder, UIApplicationDelegate, MessagingDelegate, UNUserNotificationCenterDelegate {
    var window: UIWindow?
    
    private let fcmTokenKey = "CapacitorStorage.fcm_token"
    private let fcmTokenErrorKey = "CapacitorStorage.fcm_token_error"
    private let debugMetaKey = "CapacitorStorage.push_debug_meta"
    
    private let logger = Logger(subsystem: Bundle.main.bundleIdentifier ?? "com.afonso.qzerocerto", category: "Push")

    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        logger.notice("🚀 QZero: didFinishLaunchingWithOptions START")
        storeDebugMeta("app_launch", "didFinishLaunchingWithOptions called")
        
        FirebaseApp.configure()
        logger.notice("🔥 QZero: Firebase configured")
        storeDebugMeta("firebase", "configured")
        
        UNUserNotificationCenter.current().delegate = self
        Messaging.messaging().delegate = self
        logger.notice("🔔 QZero: Delegates set")
        
        let options: UNAuthorizationOptions = [.alert, .badge, .sound]
        UNUserNotificationCenter.current().requestAuthorization(options: options) { granted, error in
            self.logger.notice("🔔 QZero: Authorization granted=\(granted)")
            self.storeDebugMeta("auth", "granted=\(granted), error=\(String(describing: error))")
            
            DispatchQueue.main.async {
                UIApplication.shared.registerForRemoteNotifications()
                self.logger.notice("🔔 QZero: registerForRemoteNotifications called")
            }
            
            if let error = error {
                self.storeError("AUTH_ERROR: \(error.localizedDescription)")
            }
        }
        
        application.registerForRemoteNotifications()
        logger.notice("🚀 QZero: didFinishLaunchingWithOptions END")
        
        return true
    }
    
    private func fetchFCMToken() {
        logger.notice("🔥 QZero: Fetching FCM token...")
        Messaging.messaging().token { [weak self] token, error in
            guard let self = self else { return }
            
            if let error = error {
                self.logger.error("❌ QZero: FCM token fetch error: \(error.localizedDescription)")
                self.storeError("FCM_ERROR: \(error.localizedDescription)")
                return
            }
            
            guard let token = token else {
                self.logger.warning("⚠️ QZero: FCM token is nil")
                self.storeDebugMeta("fcm_fetch", "token is nil")
                return
            }
            
            self.logger.notice("🔥 QZero: FCM token received (length: \(token.count))")
            self.storeFCMToken(token)
        }
    }
    
    private func storeFCMToken(_ token: String) {
        let defaults = UserDefaults.standard
        
        // Store with multiple key formats to ensure Capacitor Preferences can find it
        defaults.set(token, forKey: fcmTokenKey)  // CapacitorStorage.fcm_token
        defaults.set(token, forKey: "fcm_token")  // Also store without prefix as backup
        defaults.removeObject(forKey: fcmTokenErrorKey)
        defaults.synchronize()
        
        logger.notice("✅ QZero: FCM token stored (length: \(token.count))")
        logger.notice("✅ QZero: Token preview: \(String(token.prefix(50)))...")
        storeDebugMeta("fcm_stored", "length=\(token.count), prefix=\(String(token.prefix(20)))")
        
        NotificationCenter.default.post(
            name: Notification.Name("FCMToken"),
            object: nil,
            userInfo: ["token": token]
        )
    }
    
    private func storeError(_ error: String) {
        let defaults = UserDefaults.standard
        defaults.set(error, forKey: fcmTokenErrorKey)
        defaults.synchronize()
        logger.error("❌ QZero: Error stored: \(error)")
        storeDebugMeta("error", error)
    }
    
    private func storeDebugMeta(_ key: String, _ value: String) {
        let defaults = UserDefaults.standard
        var meta = defaults.dictionary(forKey: debugMetaKey) as? [String: String] ?? [:]
        let timestamp = ISO8601DateFormatter().string(from: Date())
        meta[key] = "\(timestamp): \(value)"
        defaults.set(meta, forKey: debugMetaKey)
        defaults.synchronize()
    }
    
    func applicationWillEnterForeground(_ application: UIApplication) {
        logger.notice("🔥 QZero: App entering foreground")
        storeDebugMeta("foreground", "entered")
        fetchFCMToken()
    }
    
    func applicationWillResignActive(_ application: UIApplication) {}
    func applicationDidEnterBackground(_ application: UIApplication) {}
    func applicationDidBecomeActive(_ application: UIApplication) {}
    func applicationWillTerminate(_ application: UIApplication) {}
    
    func application(_ app: UIApplication, open url: URL, options: [UIApplication.OpenURLOptionsKey: Any] = [:]) -> Bool {
        return ApplicationDelegateProxy.shared.application(app, open: url, options: options)
    }
    
    func application(_ application: UIApplication, continue userActivity: NSUserActivity, restorationHandler: @escaping ([UIUserActivityRestoring]?) -> Void) -> Bool {
        return ApplicationDelegateProxy.shared.application(application, continue: userActivity, restorationHandler: restorationHandler)
    }
    
    func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
        let tokenString = deviceToken.map { String(format: "%02.2hhx", $0) }.joined()
        logger.notice("🔔 QZero: APNs token received! Length: \(tokenString.count)")
        storeDebugMeta("apns_token", "received, length=\(tokenString.count)")
        
        #if DEBUG
        let apnsType: MessagingAPNSTokenType = .sandbox
        logger.notice("🔔 QZero: Using APNs SANDBOX")
        storeDebugMeta("apns_env", "sandbox")
        #else
        let apnsType: MessagingAPNSTokenType = .prod
        logger.notice("🔔 QZero: Using APNs PRODUCTION")
        storeDebugMeta("apns_env", "production")
        #endif
        
        Messaging.messaging().setAPNSToken(deviceToken, type: apnsType)
        logger.notice("🔔 QZero: APNs token passed to Firebase")
        storeDebugMeta("apns_to_firebase", "setAPNSToken called")
        
        DispatchQueue.main.asyncAfter(deadline: .now() + 2.0) {
            self.fetchFCMToken()
        }
        
        NotificationCenter.default.post(name: .capacitorDidRegisterForRemoteNotifications, object: deviceToken)
    }
    
    func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
        logger.error("❌ QZero: Failed to register: \(error.localizedDescription)")
        storeError("APNS_REG_ERROR: \(error.localizedDescription)")
        storeDebugMeta("apns_failed", error.localizedDescription)
        NotificationCenter.default.post(name: .capacitorDidFailToRegisterForRemoteNotifications, object: error)
    }
    
    func messaging(_ messaging: Messaging, didReceiveRegistrationToken fcmToken: String?) {
        guard let token = fcmToken else {
            logger.warning("⚠️ QZero: MessagingDelegate received nil token")
            storeDebugMeta("fcm_delegate", "nil token")
            return
        }
        logger.notice("🔥 QZero: FCM token via delegate (length: \(token.count))")
        storeDebugMeta("fcm_delegate", "received, length=\(token.count)")
        storeFCMToken(token)
    }
    
    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification, withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void) {
        let userInfo = notification.request.content.userInfo
        logger.notice("📬 QZero: Notification in foreground")
        storeDebugMeta("notification", "foreground received")
        
        if #available(iOS 14.0, *) {
            completionHandler([.banner, .sound, .badge])
        } else {
            completionHandler([.alert, .sound, .badge])
        }
    }
    
    func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse, withCompletionHandler completionHandler: @escaping () -> Void) {
        logger.notice("👆 QZero: Notification tapped")
        storeDebugMeta("notification", "tapped")
        completionHandler()
    }
}
