import UIKit
import WebKit
import UserNotifications
import AlarmKit
import SwiftUI
import EventKit
import EventKitUI

@main
final class App: UIResponder, UIApplicationDelegate, UNUserNotificationCenterDelegate {
    var window: UIWindow?
    func application(_ application: UIApplication,
                     didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        let w = UIWindow(frame: UIScreen.main.bounds)
        w.rootViewController = Planner()
        w.makeKeyAndVisible()
        window = w
        UNUserNotificationCenter.current().delegate = self
        return true
    }
    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification,
                                withCompletionHandler callback: @escaping (UNNotificationPresentationOptions) -> Void) {
        callback([.banner, .sound])
    }
}
@available(iOS 26.0, *)
struct WakeInfo: AlarmMetadata {}

struct Entry: Decodable {
    let at: Double
    let title: String
    let kind: String
    let id: String
    var date: Date { Date(timeIntervalSince1970: at / 1000) }
}

final class Planner: UIViewController, WKScriptMessageHandler, WKUIDelegate, WKNavigationDelegate, EKEventEditViewDelegate {
    let prefs = UserDefaults.standard
    let centre = UNUserNotificationCenter.current()
    let store = EKEventStore()
    var web: WKWebView!
    var entries: [Entry] = []
    var pending = false
    var writing = false

    override func viewDidLoad() {
        super.viewDidLoad()
        let config = WKWebViewConfiguration()
        config.userContentController.add(self, name: "taskify")
        web = WKWebView(frame: .zero, configuration: config)
        web.uiDelegate = self
        web.navigationDelegate = self
        view.backgroundColor = .black
        web.isOpaque = false
        web.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(web)
        let area = view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([web.topAnchor.constraint(equalTo: area.topAnchor),
                                     web.bottomAnchor.constraint(equalTo: area.bottomAnchor),
                                     web.leadingAnchor.constraint(equalTo: area.leadingAnchor),
                                     web.trailingAnchor.constraint(equalTo: area.trailingAnchor)])
        if let page = Bundle.main.url(forResource: "Taskify", withExtension: "html") {
            web.loadFileURL(page, allowingReadAccessTo: page)
        }
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        decisionHandler(action.request.url?.isFileURL == true && action.navigationType == .other ? .allow : .cancel)
    }
    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let alert = UIAlertController(title: "Taskify", message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in completionHandler(false) })
        alert.addAction(UIAlertAction(title: "Continue", style: .default) { _ in completionHandler(true) })
        present(alert, animated: true)
    }
    func webView(_ webView: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String, defaultText: String?,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (String?) -> Void) {
        let alert = UIAlertController(title: "Taskify", message: prompt, preferredStyle: .alert)
        alert.addTextField { $0.text = defaultText }
        alert.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in completionHandler(nil) })
        alert.addAction(UIAlertAction(title: "Save", style: .default) { [weak alert] _ in completionHandler(alert?.textFields?.first?.text) })
        present(alert, animated: true)
    }
    func note(_ text: String) {
        web.callAsyncJavaScript("window.dispatchEvent(new CustomEvent('taskify',{detail:msg}))",
                                arguments: ["msg": text], in: nil, in: .page, completionHandler: nil)
    }
    func userContentController(_ handler: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, let string = message.body as? String,
              let data = string.data(using: .utf8), data.count < 2000000,
              let body = try? JSONSerialization.jsonObject(with: data) as? [String:Any],
              let action = body["action"] as? String else { return }
        if (action == "sync" || action == "enable"), let list = body["value"] as? [[String:Any]], let raw = try? JSONSerialization.data(withJSONObject: list),
           let rows = try? JSONDecoder().decode([Entry].self, from: raw) { entries = rows }
        Task { @MainActor in
            switch action {
            case "enable":
                let yes = (try? await centre.requestAuthorization(options: [.alert,.sound])) ?? false
                prefs.set(yes, forKey: "notify")
                note(yes ? "Notifications enabled." : "Notifications off. Check Settings.")
            case "alarms":
                if #available(iOS 26, *) {
                    let allowed = (try? await AlarmManager.shared.requestAuthorization()) == .authorized
                    prefs.set(allowed, forKey: "ring")
                    note(allowed ? "Alarm permission granted." : "Alarms off. Enable notifications to use reminders.")
                } else { note("Ringing alarms require iOS 26. Use Clock and enable notifications.") }
            case "disable":
                prefs.set(false, forKey: "ring")
                prefs.set(false, forKey: "notify")
            case "link", "mirror":
                guard let rows = body["value"] as? [[String:String]] else { return }
                if action == "link" {
                    do {
                        guard try await store.requestFullAccessToEvents(), let calendar = store.defaultCalendarForNewEvents else {
                            note("No writable calendar. Use the individual calendar button.")
                            return
                        }
                        prefs.set(calendar.calendarIdentifier, forKey: "diary")
                        note("Linked to " + calendar.title + ". Edit linked events in Taskify.")
                    } catch { note("No calendar access. Use the individual calendar button."); return }
                }
                syncEvents(rows)
                return
            case "unlink":
                prefs.removeObject(forKey: "diary")
                note("Updates stopped. Existing copies stay in Calendar.")
                return
            case "calendar":
                if let event = body["value"] as? [String:String] { edit(event) }
                return
            case "sync": break
            default: return
            }
            pending = true
            guard !writing else { return }
            writing = true
            while pending {
                pending = false
                await replaceSchedule(entries)
            }
            writing = false
        }
    }
    func replaceSchedule(_ rows: [Entry]) async {
        centre.removeAllPendingNotificationRequests()
        var ids = prefs.dictionary(forKey: "wakeIDs") as? [String:String] ?? [:]
        let active = rows.filter { $0.date > Date() }
        var canRing = false
        if #available(iOS 26, *) {
            let manager = AlarmManager.shared
            canRing = prefs.bool(forKey:"ring") && manager.authorizationState == .authorized
            let current = Set((try? manager.alarms.map(\.id)) ?? [])
            let wanted = Set(active.filter { $0.kind == "Alarm" && canRing }.map { $0.id + String($0.at) })
            for (key,value) in ids {
                if let id = UUID(uuidString: value), current.contains(id) {
                    if wanted.contains(key) { continue }
                    do { try manager.cancel(id: id) }
                    catch { note("Check alarm cancellation in Settings."); continue }
                }
                ids.removeValue(forKey: key)
            }
        }
        for item in active.prefix(60) {
            if #available(iOS 26, *), item.kind == "Alarm", canRing {
                let key = item.id + String(item.at)
                if ids[key] != nil { continue }
                let id = UUID()
                let stop = AlarmButton(text: "Stop", textColor: .white, systemImageName: "stop.circle")
                let alert = AlarmPresentation.Alert(title: "Taskify alarm", stopButton: stop)
                let attributes = AlarmAttributes(presentation: AlarmPresentation(alert: alert),
                                                 metadata: WakeInfo(), tintColor: .white)
                let config = AlarmManager.AlarmConfiguration<WakeInfo>.alarm(schedule: .fixed(item.date), attributes: attributes)
                do {
                    _ = try await AlarmManager.shared.schedule(id: id, configuration: config)
                    ids[key] = id.uuidString
                    prefs.set(ids, forKey: "wakeIDs")
                    continue
                } catch { note("Alarm unavailable. Check Clock or use notifications.") }
            }
            if prefs.bool(forKey: "notify") {
                let content = UNMutableNotificationContent()
                content.title = "Taskify"
                content.body = item.title
                content.sound = .default
                let time = Calendar.current.dateComponents([.year,.month,.day,.hour,.minute], from: item.date)
                let trigger = UNCalendarNotificationTrigger(dateMatching: time, repeats: false)
                do { try await centre.add(UNNotificationRequest(identifier: item.id, content: content, trigger: trigger)) }
                catch { note("Could not save a notification.") }
            }
        }
        prefs.set(ids, forKey: "wakeIDs")
    }

    private func syncEvents(_ rows: [[String:String]]) {
        guard let id = prefs.string(forKey: "diary") else { return }
        guard EKEventStore.authorizationStatus(for: .event) == .fullAccess,
              let calendar = store.calendar(withIdentifier: id), calendar.allowsContentModifications else {
            note("Calendar sync paused. Check calendar access.")
            return
        }
        let key = "taskifyLinks-" + id
        let links = prefs.dictionary(forKey: key) as? [String:String] ?? [:]
        let kept = Set(rows.compactMap { $0["id"] })
        var updated = links
        do {
            for row in rows {
                guard let item = row["id"], let url = URL(string: "taskify://item/" + item) else { continue }
                let event: EKEvent
                if let old = links[item], let previous = store.event(withIdentifier: old),
                   previous.calendar.calendarIdentifier == id, previous.url == url {
                    event = previous
                } else {
                    event = EKEvent(eventStore: store)
                    event.calendar = calendar
                    event.url = url
                }
                guard configure(event, row) else { continue }
                if event.hasChanges { try store.save(event, span: .futureEvents) }
                updated[item] = event.eventIdentifier
                prefs.set(updated, forKey: key)
            }
            for (item,old) in links where !kept.contains(item) {
                if let event = store.event(withIdentifier: old), event.calendar.calendarIdentifier == id,
                   event.url?.absoluteString == "taskify://item/" + item {
                    try store.remove(event, span: .futureEvents)
                }
                updated.removeValue(forKey: item)
                prefs.set(updated, forKey: key)
            }
        } catch { note("Calendar updates incomplete. Check your calendar settings.") }
    }

    private func configure(_ event: EKEvent, _ row: [String:String]) -> Bool {
        let format = DateFormatter()
        format.locale = Locale(identifier: "en_US_POSIX")
        format.dateFormat = "yyyy-MM-dd'T'HH:mm:ss"
        guard let start = format.date(from: row["start"] ?? ""), let end = format.date(from: row["stop"] ?? "") else { return false }
        event.recurrenceRules = nil
        event.title = row["title"]
        event.startDate = start
        event.endDate = end
        if let rule = row["rrule"], !rule.isEmpty {
            let frequency: EKRecurrenceFrequency = rule.contains("DAILY") ? .daily : rule.contains("MONTHLY") ? .monthly : .weekly
            let workdays: [EKWeekday] = [.monday,.tuesday,.wednesday,.thursday,.friday]
            let days = rule.contains("BYDAY") ? workdays.map { EKRecurrenceDayOfWeek($0) } : nil
            var limit: EKRecurrenceEnd?
            if let last = rule.components(separatedBy: "UNTIL=").dropFirst().first {
                format.dateFormat = "yyyyMMdd'T'HHmmss"
                if let date = format.date(from: last) { limit = EKRecurrenceEnd(end: date) }
            }
            event.addRecurrenceRule(EKRecurrenceRule(recurrenceWith: frequency, interval: 1, daysOfTheWeek: days,
                daysOfTheMonth: nil, monthsOfTheYear: nil, weeksOfTheYear: nil, daysOfTheYear: nil, setPositions: nil, end: limit))
        }
        return true
    }

    func edit(_ row: [String:String]) {
        let event = EKEvent(eventStore: store)
        guard configure(event, row) else { return }
        let editor = EKEventEditViewController()
        editor.eventStore = store
        editor.event = event
        editor.editViewDelegate = self
        present(editor, animated: true)
    }
    func eventEditViewController(_ controller: EKEventEditViewController, didCompleteWith action: EKEventEditViewAction) {
        controller.dismiss(animated: true)
        note(action == .saved ? "Saved to Calendar." : "Calendar closed.")
    }
}
