

import EventKit
import Foundation

func dire(_ s: String) { FileHandle.standardError.write((s + "\n").data(using: .utf8)!) }
let magasin = EKEventStore(), a = CommandLine.arguments
guard a.count > 1 else { dire("usage: show-lists | show <list> --format json | complete <list> <id>"); exit(2) }
let statut = EKEventStore.authorizationStatus(for: .reminder)
var permis = statut == .fullAccess || statut.rawValue == 3
if !permis && a[1] != "status" { dire("Reminders access not granted"); exit(3) }
func listes() -> [EKCalendar] { magasin.calendars(for: .reminder) }
func ouverts(_ l: EKCalendar) -> [EKReminder] {
  let s = DispatchSemaphore(value: 0); var r: [EKReminder] = []
  magasin.fetchReminders(matching: magasin.predicateForIncompleteReminders(withDueDateStarting: nil, ending: nil, calendars: [l])) { r = $0 ?? []; s.signal() }
  _ = s.wait(timeout: .now() + 7); return r
}
switch a[1] {
case "status": print(permis ? "granted" : statut == .notDetermined ? "notDetermined" : "denied")
case "show-lists": for l in listes() { print(l.title) }
case "show":
  guard a.count > 2, let l = listes().first(where: { $0.title == a[2] }) else { dire("No reminders list matching \(a.count > 2 ? a[2] : "")"); exit(1) }
  let iso = ISO8601DateFormatter()
  let d = ouverts(l).map { r -> [String: Any] in
    var o: [String: Any] = ["title": r.title ?? "", "list": l.title, "isCompleted": r.isCompleted, "priority": r.priority, "externalId": r.calendarItemExternalIdentifier ?? ""]
    if let n = r.notes { o["notes"] = n }
    if let c = r.dueDateComponents, let j = Calendar.current.date(from: c) { o["dueDate"] = iso.string(from: j) }
    return o
  }
  print(String(data: try! JSONSerialization.data(withJSONObject: d), encoding: .utf8)!)
case "complete":
  guard a.count > 3, let l = listes().first(where: { $0.title == a[2] }), let r = ouverts(l).first(where: { $0.calendarItemExternalIdentifier == a[3] }) else { dire("Reminder not found"); exit(1) }
  r.isCompleted = true
  do { try magasin.save(r, commit: true); print("Completed '\(r.title ?? "")'") } catch { dire(error.localizedDescription); exit(1) }
default: dire("unknown command"); exit(2)
}
