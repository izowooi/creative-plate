import Capacitor
import GameKit

/// Game Center. 리더보드와 업적 ID 는 App Store Connect 에 `kmine_lb_<key>`, `kmine_ach_<key>` 로 만든다.
@objc(GamesPlugin)
public class GamesPlugin: CAPPlugin, CAPBridgedPlugin, GKGameCenterControllerDelegate {
    public let identifier = "GamesPlugin"
    public let jsName = "Games"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "signIn", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "submitScore", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "unlock", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "showLeaderboards", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "showAchievements", returnType: CAPPluginReturnPromise)
    ]

    private var handlerSet = false
    /// 로그인 화면. 사람이 버튼을 눌렀을 때만 띄운다
    private var loginScreen: UIViewController?
    private var waiting: [CAPPluginCall] = []
    /// 이미 달성한 업적. 다시 알리지 않는다
    private var done: Set<String>?

    private func answer() {
        let result: [String: Any] = ["available": true, "signedIn": GKLocalPlayer.local.isAuthenticated]
        waiting.forEach { $0.resolve(result) }
        waiting = []
    }

    @objc func signIn(_ call: CAPPluginCall) {
        let interactive = call.getBool("interactive") ?? false
        DispatchQueue.main.async {
            if GKLocalPlayer.local.isAuthenticated {
                call.resolve(["available": true, "signedIn": true])
                return
            }
            if self.handlerSet {
                if interactive, let screen = self.loginScreen, let host = self.bridge?.viewController, host.presentedViewController == nil {
                    self.waiting.append(call)
                    host.present(screen, animated: true)
                } else {
                    call.resolve(["available": true, "signedIn": false])
                }
                return
            }
            self.handlerSet = true
            self.waiting.append(call)
            GKLocalPlayer.local.authenticateHandler = { screen, _ in
                DispatchQueue.main.async {
                    if let screen = screen {
                        self.loginScreen = screen
                        if interactive, let host = self.bridge?.viewController, host.presentedViewController == nil {
                            host.present(screen, animated: true)
                            return
                        }
                    } else {
                        self.loginScreen = nil
                    }
                    self.answer()
                }
            }
        }
    }

    @objc func submitScore(_ call: CAPPluginCall) {
        guard GKLocalPlayer.local.isAuthenticated, let board = call.getString("board"), let score = call.getInt("score") else {
            call.resolve()
            return
        }
        // 시간 기록은 ms 로 온다. Game Center 의 '100분의 1초' 형식에 맞춘다
        let value = board.hasSuffix("_time") ? score / 10 : score
        GKLeaderboard.submitScore(value, context: 0, player: GKLocalPlayer.local, leaderboardIDs: ["kmine_lb_\(board)"]) { _ in call.resolve() }
    }

    private func report(_ id: String, _ call: CAPPluginCall) {
        if done?.contains(id) == true {
            call.resolve(["fresh": false])
            return
        }
        let achievement = GKAchievement(identifier: id)
        achievement.percentComplete = 100
        achievement.showsCompletionBanner = true
        GKAchievement.report([achievement]) { error in
            if error == nil { self.done?.insert(id) }
            call.resolve(["fresh": error == nil])
        }
    }

    @objc func unlock(_ call: CAPPluginCall) {
        guard GKLocalPlayer.local.isAuthenticated, let key = call.getString("id") else {
            call.resolve(["fresh": false])
            return
        }
        let id = "kmine_ach_\(key)"
        if done != nil {
            report(id, call)
            return
        }
        GKAchievement.loadAchievements { list, _ in
            if self.done == nil { self.done = Set((list ?? []).filter { $0.isCompleted }.map { $0.identifier }) }
            self.report(id, call)
        }
    }

    private func open(_ state: GKGameCenterViewControllerState, _ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard GKLocalPlayer.local.isAuthenticated, let host = self.bridge?.viewController else {
                call.reject("not signed in")
                return
            }
            let screen = GKGameCenterViewController(state: state)
            screen.gameCenterDelegate = self
            host.present(screen, animated: true)
            call.resolve()
        }
    }

    @objc func showLeaderboards(_ call: CAPPluginCall) { open(.leaderboards, call) }
    @objc func showAchievements(_ call: CAPPluginCall) { open(.achievements, call) }

    public func gameCenterViewControllerDidFinish(_ gameCenterViewController: GKGameCenterViewController) {
        gameCenterViewController.dismiss(animated: true)
    }
}
