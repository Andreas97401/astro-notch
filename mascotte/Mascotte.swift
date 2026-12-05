

import Cocoa
import WebKit
import Carbon
import notify
import EventKit
import CoreAudio
import CoreMotion
import AVFoundation

let args = CommandLine.arguments

let NODE: String = {
    let voulu = args.count > 1 ? args[1] : "/usr/local/bin/node", f = FileManager.default, m = NSHomeDirectory()
    if f.isExecutableFile(atPath: voulu) { return voulu }
    var c = ["/opt/homebrew/bin/node", "/usr/local/bin/node", m + "/.volta/bin/node", m + "/.local/bin/node"]
    let nvm = m + "/.nvm/versions/node"
    c += ((try? f.contentsOfDirectory(atPath: nvm)) ?? []).sorted { $0.compare($1, options: .numeric) == .orderedDescending }.map { nvm + "/" + $0 + "/bin/node" }
    return c.first { f.isExecutableFile(atPath: $0) } ?? voulu
}()
let DUET = args.count > 2 ? args[2] : ""
let PORT = args.count > 3 ? Int(args[3]) ?? 4419 : 4419
let DEMO = args.contains("--demo")
let COIN = args.contains("--coin")
let BASE = "http://127.0.0.1:\(PORT)"

final class Vue: WKWebView {
    override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }
}

final class Panneau: NSPanel {
    override var canBecomeKey: Bool { true }
}

final class Racine: NSView { override var isFlipped: Bool { true } }

final class Cible: NSView {
    var zones: [(cle: String, r: NSRect)] = []
    weak var couche: Couche?
    var survolee: String?
    override var isFlipped: Bool { true }
    override init(frame: NSRect) {
        super.init(frame: frame); isHidden = true
        registerForDraggedTypes([.fileURL, .URL, .string, .tiff, .png, NSPasteboard.PasteboardType("public.jpeg")])
    }
    required init?(coder: NSCoder) { fatalError() }
    func cle(_ s: NSDraggingInfo) -> String? { let p = convert(s.draggingLocation, from: nil); return zones.first { $0.r.contains(p) }?.cle }
    func signaler(_ c: String?) { if c == survolee { return }; survolee = c; couche?.web.evaluateJavaScript("window.depotSurvol && window.depotSurvol(\(c.map { "'\($0)'" } ?? "null"))", completionHandler: nil) }
    override func draggingEntered(_ s: NSDraggingInfo) -> NSDragOperation { let c = cle(s); signaler(c); print("depot: entre \(c ?? "hors zone")"); fflush(stdout); return c == nil ? [] : .copy }
    override func draggingUpdated(_ s: NSDraggingInfo) -> NSDragOperation { let c = cle(s); signaler(c); return c == nil ? [] : .copy }
    override func draggingExited(_ s: NSDraggingInfo?) { signaler(nil) }
    override func performDragOperation(_ s: NSDraggingInfo) -> Bool {
        guard let c = cle(s), let couche else { print("depot: lâché hors zone"); fflush(stdout); return false }
        signaler(nil)
        let pb = s.draggingPasteboard, types = pb.types ?? []
        let fichiers = (pb.readObjects(forClasses: [NSURL.self], options: [.urlReadingFileURLsOnly: true]) as? [URL]) ?? []
        let lien = ((pb.readObjects(forClasses: [NSURL.self], options: nil) as? [URL]) ?? []).first { !$0.isFileURL }
        let aImage = types.contains(.tiff) || types.contains(.png) || types.contains(NSPasteboard.PasteboardType("public.jpeg"))
        var corps: [String: Any] = [:]
        if c == "analyse" { corps = ["texte": lien?.absoluteString ?? pb.string(forType: .string) ?? ""] }
        else if !fichiers.isEmpty { corps = ["chemins": fichiers.map { $0.path }] }
        else if aImage, let img = NSImage(pasteboard: pb), let tiff = img.tiffRepresentation, let rep = NSBitmapImageRep(data: tiff), let png = rep.representation(using: .png, properties: [:]) {
            corps = ["image": png.base64EncodedString(), "url": lien?.absoluteString ?? "", "nom": lien?.deletingPathExtension().lastPathComponent ?? "Image"]
        }
        else if let lien { corps = ["url": lien.absoluteString, "titre": pb.string(forType: NSPasteboard.PasteboardType("public.url-name")) ?? ""] }
        else if let t = pb.string(forType: .string) { corps = ["texte": t] }
        else { return false }
        print("depot: lâché sur \(c), clés \(corps.keys.sorted())"); fflush(stdout)
        couche.poster(c == "analyse" ? "/api/lien" : "/api/shelf", corps) { code, json in
            print("depot: serveur \(code)"); fflush(stdout)
            couche.web.evaluateJavaScript("window.depotFait && window.depotFait(\(code), '\(c)', \(json))", completionHandler: nil)
        }
        return true
    }
}

final class Couche: NSObject, WKScriptMessageHandler, WKNavigationDelegate, NSWindowDelegate, NSDraggingSource {
    let cible = Cible(frame: .zero)
    var surTirer: (() -> Void)?
    let fenetre: Panneau
    let web: WKWebView
    var chemin: String
    var zones: [NSRect] = []
    var garde = false
    var glisse = false
    var depot = false
    var derniereSouris = NSPoint(x: -1, y: -1)
    var etaitDedans = false
    var suitSouris = false
    var dernierRegard: TimeInterval = 0
    var surMessage: ((Couche, [String: Any]) -> Void)?
    var surPerteFocus: (() -> Void)?
    var dernierClic: NSEvent?

    init(cadre: NSRect, chemin: String, niveau: NSWindow.Level) {
        self.chemin = chemin
        fenetre = Panneau(contentRect: cadre, styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
        fenetre.isOpaque = false
        fenetre.backgroundColor = .clear
        fenetre.hasShadow = false
        fenetre.level = niveau
        fenetre.collectionBehavior = [.canJoinAllSpaces, .stationary, .fullScreenAuxiliary, .ignoresCycle]
        fenetre.isMovable = false
        fenetre.hidesOnDeactivate = false
        let conf = WKWebViewConfiguration()
        web = Vue(frame: NSRect(origin: .zero, size: cadre.size), configuration: conf)
        super.init()
        conf.userContentController.add(self, name: "duet")
        web.setValue(false, forKey: "drawsBackground")
        web.navigationDelegate = self
        web.autoresizingMask = [.width, .height]
        let racine = Racine(frame: NSRect(origin: .zero, size: cadre.size))
        racine.autoresizesSubviews = true
        racine.addSubview(web)
        cible.couche = self; racine.addSubview(cible, positioned: .above, relativeTo: web)
        fenetre.contentView = racine
        fenetre.delegate = self
        fenetre.ignoresMouseEvents = true
        fenetre.acceptsMouseMovedEvents = true
        fenetre.orderFrontRegardless()
        NSEvent.addLocalMonitorForEvents(matching: [.leftMouseDown, .leftMouseDragged]) { [weak self] e in if let self, e.window === self.fenetre { self.dernierClic = e }; return e }
    }

    func charger() { zones = []; fenetre.ignoresMouseEvents = true; web.load(URLRequest(url: URL(string: "\(BASE)\(chemin)")!)) }

    func webViewWebContentProcessDidTerminate(_ w: WKWebView) { print("page tuée", chemin); fflush(stdout); garde = false; charger() }
    func webView(_ w: WKWebView, didFinish n: WKNavigation!) { print("chargé", chemin); fflush(stdout); garde = false; zones = []; if fenetre.isKeyWindow { fenetre.resignKey() }; surCharge?() }
    var surCharge: (() -> Void)?
    func webView(_ w: WKWebView, didFail n: WKNavigation!, withError e: Error) { DispatchQueue.main.asyncAfter(deadline: .now() + 3) { self.charger() } }
    func webView(_ w: WKWebView, didFailProvisionalNavigation n: WKNavigation!, withError e: Error) { DispatchQueue.main.asyncAfter(deadline: .now() + 3) { self.charger() } }
    func windowDidResignKey(_ n: Notification) { surPerteFocus?() }

    func webView(_ w: WKWebView, decidePolicyFor a: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        let url = a.request.url
        let locale = url?.scheme == "http" && url?.host == "127.0.0.1" && url?.port == PORT && url?.user == nil && url?.password == nil
        guard let u = url?.absoluteString, !locale, url?.scheme != "about" else { decisionHandler(.allow); return }
        decisionHandler(.cancel)
        if let j = try? JSONSerialization.data(withJSONObject: [u]), let s = String(data: j, encoding: .utf8) { w.evaluateJavaScript("window.deposerLien && window.deposerLien(\(s)[0])", completionHandler: nil) }
    }

    func poster(_ chemin: String, _ corps: [String: Any], fini: @escaping (Int, String) -> Void) {
        var r = URLRequest(url: URL(string: "\(BASE)\(chemin)")!); r.httpMethod = "POST"; r.timeoutInterval = 20
        r.setValue("1", forHTTPHeaderField: "x-duet"); r.setValue("application/json", forHTTPHeaderField: "content-type")
        r.httpBody = try? JSONSerialization.data(withJSONObject: corps)
        URLSession.shared.dataTask(with: r) { d, rep, _ in
            let code = (rep as? HTTPURLResponse)?.statusCode ?? 0
            let s = d.flatMap { String(data: $0, encoding: .utf8) } ?? ""
            let json = (s.first == "{" || s.first == "[") ? s : "{}"
            DispatchQueue.main.async { fini(code, json) }
        }.resume()
    }

    func placerCible(_ z: [[String: Any]]) {
        let zs: [(String, NSRect)] = z.compactMap { o in
            guard let k = o["cle"] as? String, let r = o["r"] as? [Double], r.count == 4 else { return nil }
            return (k, NSRect(x: r[0], y: r[1], width: r[2], height: r[3]))
        }
        guard depot, let premier = zs.first else { cible.isHidden = true; return }
        let u = zs.dropFirst().reduce(premier.1) { $0.union($1.1) }
        cible.frame = u
        cible.zones = zs.map { (cle: $0.0, r: $0.1.offsetBy(dx: -u.minX, dy: -u.minY)) }
        cible.isHidden = false
        print("depot: cible \(zs.map { $0.0 }) \(NSStringFromRect(u))"); fflush(stdout)
    }

    func tirer(_ o: [String: Any]) {

        var ev = NSApp.currentEvent.flatMap { [.leftMouseDragged, .leftMouseDown].contains($0.type) && $0.window === fenetre ? $0 : nil }
        if ev == nil, NSEvent.pressedMouseButtons & 1 == 1 { ev = dernierClic }
        guard let ev else { print("shelf: glisser ignoré (bouton relâché)"); fflush(stdout); return }
        var objet: NSPasteboardWriting?, icone: NSImage?
        if let c = o["chemin"] as? String, FileManager.default.fileExists(atPath: c) {
            objet = NSURL(fileURLWithPath: c); icone = (o["sorte"] as? String) == "image" ? NSImage(contentsOfFile: c) : nil
            if icone == nil { icone = NSWorkspace.shared.icon(forFile: c) }
        } else if let u = o["url"] as? String, let url = NSURL(string: u) {
            objet = url; icone = NSImage(systemSymbolName: "link", accessibilityDescription: nil)
        } else if let t = o["texte"] as? String {
            objet = t as NSString; icone = NSImage(systemSymbolName: "text.alignleft", accessibilityDescription: nil)
        }
        guard let objet else { return }
        let p = web.convert(ev.locationInWindow, from: nil)
        let it = NSDraggingItem(pasteboardWriter: objet)
        it.setDraggingFrame(NSRect(x: p.x - 28, y: p.y - 28, width: 56, height: 56), contents: icone)
        web.beginDraggingSession(with: [it], event: ev, source: self)
        surTirer?()
    }
    func draggingSession(_ s: NSDraggingSession, sourceOperationMaskFor c: NSDraggingContext) -> NSDragOperation { .copy }

    func copierShelf(_ o: [String: Any]) {
        let pb = NSPasteboard.general; pb.clearContents()
        if let c = o["chemin"] as? String, FileManager.default.fileExists(atPath: c) {
            var objs: [NSPasteboardWriting] = [NSURL(fileURLWithPath: c)]
            if (o["sorte"] as? String) == "image", let img = NSImage(contentsOfFile: c) { objs.append(img) }
            pb.writeObjects(objs)
        } else if let u = o["url"] as? String { pb.declareTypes([.URL, .string], owner: nil); pb.setString(u, forType: .URL); pb.setString(u, forType: .string) }
        else if let t = o["texte"] as? String { pb.setString(t, forType: .string) }
    }

    func tic() {
        let m = NSEvent.mouseLocation, f = fenetre.frame
        let local = NSPoint(x: m.x - f.minX, y: f.height - (m.y - f.minY))
        let dedans = zones.contains { $0.contains(local) }
        let bouge = m != derniereSouris

        if bouge, dedans != etaitDedans { etaitDedans = dedans; web.evaluateJavaScript("window.survol && window.survol(\(dedans))", completionHandler: nil) }

        let surZone = depot && !cible.isHidden && cible.frame.insetBy(dx: -24, dy: -24).contains(local)
        let dessus = dedans || glisse || surZone
        if fenetre.ignoresMouseEvents == dessus { fenetre.ignoresMouseEvents = !dessus }
        if bouge {
            derniereSouris = m
            let t = ProcessInfo.processInfo.systemUptime
            if suitSouris, t - dernierRegard > 1.0 / 15 { dernierRegard = t; web.evaluateJavaScript("window.souris && window.souris(\(Int(local.x)), \(Int(local.y)))", completionHandler: nil) }
        }
    }

    static var sons: [String: NSSound] = [:]
    static func chargerSons() {
        let d = (DUET as NSString).deletingLastPathComponent + "/sons"
        DispatchQueue.global(qos: .utility).async {
            let l = ((try? FileManager.default.contentsOfDirectory(atPath: d)) ?? []).filter { $0.hasSuffix(".wav") }.compactMap { n in NSSound(contentsOfFile: d + "/" + n, byReference: false).map { (String(n.dropLast(4)), $0) } }
            DispatchQueue.main.async { for (n, s) in l { sons[n] = s } }
        }
    }
    func userContentController(_ c: WKUserContentController, didReceive message: WKScriptMessage) {
        let fi = message.frameInfo, so = fi.securityOrigin
        guard fi.isMainFrame, so.protocol == "http", so.host == "127.0.0.1", so.port == PORT else { return }
        guard let o = message.body as? [String: Any], let type = o["type"] as? String else { return }
        if type == "zones" { zones = (o["rects"] as? [[Double]] ?? []).compactMap { $0.count == 4 ? NSRect(x: $0[0], y: $0[1], width: $0[2], height: $0[3]) : nil }; tic() }
        else if type == "haptique" {
            let sorte = o["sorte"] as? String ?? "generic"
            let p: NSHapticFeedbackManager.FeedbackPattern = sorte == "alignment" ? .alignment : sorte == "levelChange" ? .levelChange : .generic
            NSHapticFeedbackManager.defaultPerformer.perform(p, performanceTime: .now)
        }
        else if type == "copier", let t = o["texte"] as? String, t.count <= 200_000 { NSPasteboard.general.clearContents(); NSPasteboard.general.setString(t, forType: .string) }
        else if type == "son", let nom = o["nom"] as? String, nom.range(of: "^[A-Za-z0-9-]{1,40}$", options: .regularExpression) != nil {

            let livre = (DUET as NSString).deletingLastPathComponent + "/sons/\(nom).wav"
            let f = FileManager.default.fileExists(atPath: livre) ? livre : NSHomeDirectory() + "/.local/share/astro/sons/\(nom).wav"
            let repli = ["dictation-begin": "Pop", "dictation-end": "Bottle", "runningmisterygame": "Submarine", "runningspaceship": "Blow", "running": "Pop", "hud-cran-up-03": "Tink", "hud-cran-down-03": "Bottle", "runningtap": "Pop", "succes": "Glass", "permission": "Hero", "respondfuturistic1": "Purr", "permissionshortwarning": "Basso", "hud-cran-release-03": "Morse", "respondfuturistic2": "Tink"]

            if Couche.sons[nom] == nil, FileManager.default.fileExists(atPath: f) { Couche.sons[nom] = NSSound(contentsOfFile: f, byReference: false) }
            let son = Couche.sons[nom].flatMap { $0.copy() as? NSSound } ?? NSSound(named: NSSound.Name(repli[nom] ?? nom))
            let v = Float((o["volume"] as? Double) ?? 0.4); son?.volume = nom == "permission" || nom == "succes" ? v * 0.6 : v; son?.play()
        }
        else if type == "garde" { glisse = (o["on"] as? Bool) ?? false }
        else if type == "depotZones" { placerCible(o["zones"] as? [[String: Any]] ?? []) }
        else if type == "shelfTirer" { tirer(o) }
        else if type == "shelfCopier" { copierShelf(o) }
        else if type == "log" { print("page:", o["texte"] ?? ""); fflush(stdout) }
        else { surMessage?(self, o) }
    }
}

final class Tete: NSObject, CMHeadphoneMotionManagerDelegate {
    let m = CMHeadphoneMotionManager()
    var envoyer: ((String) -> Void)?
    var tampon: [String] = [], dernierEnvoi = 0.0, vu = Date.distantPast, garde: Timer?
    override init() { super.init(); m.delegate = self }
    func etat(_ e: String) { envoyer?("window.tete && window.tete({etat:'\(e)'})") }
    func ecouter(_ on: Bool) {
        guard on else { arreter(); return }
        vu = Date()
        let a = CMHeadphoneMotionManager.authorizationStatus()
        if a == .denied || a == .restricted { etat("refuse"); return }
        if m.isDeviceMotionActive { if garde != nil { return }; m.stopDeviceMotionUpdates() }
        guard m.isDeviceMotionAvailable else { etat("indisponible"); return }
        m.startDeviceMotionUpdates(to: .main) { [weak self] d, err in
            guard let self else { return }
            if let err { print("tete:", err.localizedDescription); fflush(stdout); self.etat((err as NSError).code == Int(CMErrorMotionActivityNotAuthorized.rawValue) || CMHeadphoneMotionManager.authorizationStatus() == .denied ? "refuse" : "indisponible"); return }
            guard let d else { return }
            let k = 180 / Double.pi
            self.tampon.append(String(format: "[%.3f,%.2f,%.2f,%.2f]", d.timestamp, d.attitude.pitch * k, d.attitude.yaw * k, d.attitude.roll * k))
            if d.timestamp - self.dernierEnvoi > 0.08 { self.dernierEnvoi = d.timestamp; let t = self.tampon.joined(separator: ","); self.tampon = []; self.envoyer?("window.tete && window.tete({e:[\(t)]})") }
        }
        etat("attente")
        garde = Timer.scheduledTimer(withTimeInterval: 3, repeats: true) { [weak self] _ in if let s = self, Date().timeIntervalSince(s.vu) > 12 { s.arreter() } }
    }

    func demander() {
        guard m.isDeviceMotionAvailable else { envoyer?("window.acces && window.acces({tete:'sans'})"); return }
        if m.isDeviceMotionActive { return }
        m.startDeviceMotionUpdates(to: .main) { _, _ in }
        DispatchQueue.main.asyncAfter(deadline: .now() + 20) { [weak self] in if let s = self, s.garde == nil, s.m.isDeviceMotionActive { s.m.stopDeviceMotionUpdates() } }
    }
    func arreter() { garde?.invalidate(); garde = nil; if m.isDeviceMotionActive { m.stopDeviceMotionUpdates() }; tampon = []; etat("arret") }
    func headphoneMotionManagerDidConnect(_ manager: CMHeadphoneMotionManager) { etat("connecte") }
    func headphoneMotionManagerDidDisconnect(_ manager: CMHeadphoneMotionManager) { etat("deconnecte") }
}

var appli: Appli!
final class Appli: NSObject, NSApplicationDelegate {
    var ile: Couche!
    var effets: Couche!
    var coin: Couche?
    var serveur: Process?
    var raccourci: EventHotKeyRef?
    var ecranIle: NSScreen!
    var minuteurEcran: Timer?
    var echecsServeur = 0
    let magasin = EKEventStore()

    let NAVIGATEURS = [("com.google.Chrome", "Chrome"), ("com.apple.Safari", "Safari"), ("com.brave.Browser", "Brave"), ("com.microsoft.edgemac", "Edge")]
    func navigateurOuvert() -> (String, String)? { NAVIGATEURS.first { !NSRunningApplication.runningApplications(withBundleIdentifier: $0.0).isEmpty } }
    func automatisation(_ id: String, demander: Bool) -> String {
        var cible = AEAddressDesc(); let d = id.data(using: .utf8)!
        let e = d.withUnsafeBytes { AECreateDesc(typeApplicationBundleID, $0.baseAddress, d.count, &cible) }; guard e == noErr else { return "ferme" }
        defer { AEDisposeDesc(&cible) }
        let r = AEDeterminePermissionToAutomateTarget(&cible, typeWildCard, typeWildCard, demander)
        return r == noErr ? "ok" : r == OSStatus(errAEEventNotPermitted) ? "refuse" : r == OSStatus(procNotFound) ? "ferme" : "demander"
    }
    func direAcces() {
        let r = EKEventStore.authorizationStatus(for: .reminder), m = CMHeadphoneMotionManager.authorizationStatus(), n = navigateurOuvert()
        DispatchQueue.global().async { [weak self] in
            guard let self else { return }
            let nav = n.map { self.automatisation($0.0, demander: false) } ?? "ferme"
            let js = "window.acces && window.acces({rappels:'\(r == .fullAccess ? "ok" : r == .notDetermined ? "demander" : "refuse")',tete:'\(m == .authorized ? "ok" : m == .notDetermined ? "demander" : "refuse")',navigateur:'\(nav)',nomNavigateur:'\(n?.1 ?? "")'})"
            DispatchQueue.main.async { self.ile.web.evaluateJavaScript(js, completionHandler: nil) }
        }
    }
    func demanderAcces(_ quoi: String) {
        if quoi == "rappels" { rappelsDemandes = false; demanderRappels() }
        else if quoi == "tete" { tete.demander() }
        else if quoi == "navigateur", let n = navigateurOuvert() { DispatchQueue.global().async { [weak self] in _ = self?.automatisation(n.0, demander: true); DispatchQueue.main.async { self?.direAcces() } } }
    }
    let voix = AVSpeechSynthesizer()

    func parler(_ t: String) {
        var dev = AudioDeviceID(0), n = UInt32(MemoryLayout<AudioDeviceID>.size)
        var a = AudioObjectPropertyAddress(mSelector: kAudioHardwarePropertyDefaultOutputDevice, mScope: kAudioObjectPropertyScopeGlobal, mElement: kAudioObjectPropertyElementMain)
        guard AudioObjectGetPropertyData(AudioObjectID(kAudioObjectSystemObject), &a, 0, nil, &n, &dev) == noErr else { return }
        var tr: UInt32 = 0; n = UInt32(MemoryLayout<UInt32>.size); a.mSelector = kAudioDevicePropertyTransportType
        guard AudioObjectGetPropertyData(dev, &a, 0, nil, &n, &tr) == noErr, tr == kAudioDeviceTransportTypeBluetooth || tr == kAudioDeviceTransportTypeBluetoothLE else { return }
        voix.stopSpeaking(at: .immediate)
        let u = AVSpeechUtterance(string: t); u.voice = AVSpeechSynthesisVoice(language: "en-US"); u.rate = 0.54; u.volume = 0.8; voix.speak(u)
    }
    lazy var tete: Tete = { let t = Tete(); t.envoyer = { [weak self] js in self?.ile.web.evaluateJavaScript(js, completionHandler: nil) }; return t }()
    var rappelsDemandes = false
    func demanderRappels() {
        guard !rappelsDemandes else { return }; rappelsDemandes = true
        guard EKEventStore.authorizationStatus(for: .reminder) == .notDetermined else { return }
        magasin.requestFullAccessToReminders { ok, _ in print("rappels:", ok ? "autorisés" : "refusés"); fflush(stdout) }
    }
    var barreCachee: Bool?
    var derniereApp: NSRunningApplication?
    var autreAvant: Bool?
    let cleePosition = DEMO ? "positionDemo" : "position"

    func applicationDidFinishLaunching(_ n: Notification) {

        let barre = NSMenu(), edition = NSMenuItem(), sous = NSMenu(title: "Edit")
        for (titre, action, touche) in [("Undo", "undo:", "z"), ("Redo", "redo:", "Z"), ("Cut", "cut:", "x"), ("Copy", "copy:", "c"), ("Paste", "paste:", "v"), ("Select All", "selectAll:", "a")] {
            sous.addItem(NSMenuItem(title: titre, action: Selector(titre == "Redo" ? "redo:" : action), keyEquivalent: touche))
        }
        edition.submenu = sous; barre.addItem(edition); NSApp.mainMenu = barre

        let ecran = NSScreen.screens.first { $0.safeAreaInsets.top > 0 } ?? NSScreen.main ?? NSScreen.screens[0]
        ecranIle = ecran
        let f = ecran.frame
        let nh = ecran.safeAreaInsets.top > 0 ? ecran.safeAreaInsets.top : 32
        let ilot = ecran.safeAreaInsets.top > 0 ? "" : "&ilot=1"
        var nw: CGFloat = 200
        if let g = ecran.auxiliaryTopLeftArea, let d = ecran.auxiliaryTopRightArea { nw = f.width - g.width - d.width }
        let taille = NSSize(width: 940, height: min(780, f.height - 40))

        let k = ecran.backingScaleFactor, cale = { (v: CGFloat) in (v * k).rounded() / k }
        ile = Couche(cadre: NSRect(x: cale(f.midX - taille.width / 2), y: cale(f.maxY - taille.height), width: taille.width, height: taille.height),
                     chemin: "/ile?nw=\(Int(nw))&nh=\(Int(nh))&ailes=1\(ilot)", niveau: NSWindow.Level(rawValue: NSWindow.Level.statusBar.rawValue + 1))
        ile.suitSouris = true
        ile.surTirer = { [unowned self] in self.tireJusqua = Date().addingTimeInterval(0.8); self.dragVu = NSPasteboard(name: .drag).changeCount; self.lienEnVol = false }
        ile.surMessage = { [unowned self] c, o in
            if o["type"] as? String == "ouvert" {
                let ouvert = o["ouvert"] as? Bool ?? false
                c.garde = ouvert
                if !ouvert, c.fenetre.isKeyWindow { c.fenetre.resignKey(); if NSApp.isActive { self.derniereApp?.activate() } }
            } else if o["type"] as? String == "effets", let e = o["etat"], let j = try? JSONSerialization.data(withJSONObject: e), let js = String(data: j, encoding: .utf8) {
                self.effets.web.evaluateJavaScript("window.etatIle && window.etatIle(\(js))", completionHandler: nil)
            } else if o["type"] as? String == "parler", let t = o["texte"] as? String {
                self.parler(String(t.prefix(400)))
            } else if o["type"] as? String == "taire" {
                self.voix.stopSpeaking(at: .immediate)
            } else if o["type"] as? String == "tete" {
                self.tete.ecouter(o["on"] as? Bool ?? false)
            } else if o["type"] as? String == "acces" {
                self.direAcces()
            } else if o["type"] as? String == "accesDemander" {
                self.demanderAcces(o["quoi"] as? String ?? "")
            } else if o["type"] as? String == "demanderRappels" {
                self.demanderRappels()
            } else if o["type"] as? String == "raccourcisDemande" {
                self.raccourcisDemandes(o["on"] as? Bool ?? false)
            } else if o["type"] as? String == "quitter" {
                self.quitter()
            } else if o["type"] as? String == "clavier", !c.fenetre.isKeyWindow {

                c.fenetre.makeKeyAndOrderFront(nil)
            }
        }
        ile.surPerteFocus = { [weak self] in self?.ile.web.evaluateJavaScript("window.basculer && window.basculer(false)", completionHandler: nil) }

        effets = Couche(cadre: f, chemin: "/effets?nw=\(Int(nw))&nh=\(Int(nh))\(ilot)", niveau: NSWindow.Level(rawValue: NSWindow.Level.statusBar.rawValue))
        effets.fenetre.ignoresMouseEvents = true

        NotificationCenter.default.addObserver(forName: NSApplication.didChangeScreenParametersNotification, object: nil, queue: .main) { _ in
            self.minuteurEcran?.invalidate(); self.minuteurEcran = Timer.scheduledTimer(withTimeInterval: 0.8, repeats: false) { _ in self.replacer() } }
        NSWorkspace.shared.notificationCenter.addObserver(forName: NSWorkspace.didWakeNotification, object: nil, queue: .main) { _ in
            DispatchQueue.main.asyncAfter(deadline: .now() + 2) { self.replacer() } }

        if COIN {
            let v = NSScreen.main?.visibleFrame ?? f, t = NSSize(width: 340, height: 240)
            var o = NSPoint(x: v.maxX - t.width - 12, y: v.minY + 8)
            if let s = UserDefaults.standard.string(forKey: cleePosition) { let p = NSPointFromString(s); if NSScreen.screens.contains(where: { $0.frame.contains(p) }) { o = p } }
            let c = Couche(cadre: NSRect(origin: o, size: t), chemin: "/mascotte", niveau: .floating)
            c.suitSouris = true
            c.surMessage = { [weak self] c, o in self?.messageCoin(c, o) }
            coin = c
        }

        demarrerServeurSiBesoin { self.ile.charger(); self.effets.charger(); self.coin?.charger() }

        let mouvements: NSEvent.EventTypeMask = [.mouseMoved, .leftMouseDragged, .rightMouseDragged]
        NSEvent.addGlobalMonitorForEvents(matching: .leftMouseDown) { _ in self.boutonEnfonce(self.ecranIle) }
        NSEvent.addGlobalMonitorForEvents(matching: mouvements) { e in if e.type == .leftMouseDragged { self.suivreGlisser(self.ecranIle) }; self.ile.tic(); self.coin?.tic(); self.menusSurvol(self.ecranIle) }
        NSEvent.addLocalMonitorForEvents(matching: mouvements) { e in if e.type == .leftMouseDragged { self.suivreGlisser(self.ecranIle) }; self.ile.tic(); self.coin?.tic(); self.menusSurvol(self.ecranIle); return e }
        dragVu = NSPasteboard(name: .drag).changeCount
        let moi = ProcessInfo.processInfo.processIdentifier
        derniereApp = NSWorkspace.shared.frontmostApplication.flatMap { $0.processIdentifier == moi ? nil : $0 }

        Timer.scheduledTimer(withTimeInterval: 10, repeats: true) { _ in
            var r = URLRequest(url: URL(string: "\(BASE)/api/etat")!); r.timeoutInterval = 2
            URLSession.shared.dataTask(with: r) { _, rep, _ in
                if (rep as? HTTPURLResponse)?.statusCode == 200 { DispatchQueue.main.async { self.echecsServeur = 0 }; return }
                DispatchQueue.main.async {
                    self.echecsServeur += 1

                    if self.echecsServeur >= 3 {
                        self.serveur?.terminate()
                        let k = Process(); k.executableURL = URL(fileURLWithPath: "/usr/bin/pkill"); k.arguments = ["-f", "duet.mjs serveur \(PORT)"]; try? k.run(); k.waitUntilExit()
                        self.echecsServeur = 0; self.serveur = nil
                    } else if self.serveur?.isRunning == true { return }
                    self.serveur = nil; self.demarrerServeurSiBesoin { self.ile.charger(); self.effets.charger(); self.coin?.charger() }
                }
            }.resume()
        }
        Couche.chargerSons()
        installerRaccourci()

        let verifierPleinEcran = {
            let plein = self.appEnPleinEcran(self.ecranIle)
            for c in [self.ile, self.effets] { guard let c else { continue }; if plein, c.fenetre.isVisible { c.fenetre.orderOut(nil) } else if !plein, !c.fenetre.isVisible { c.fenetre.orderFrontRegardless() } }
        }
        let centre = NSWorkspace.shared.notificationCenter
        centre.addObserver(forName: NSWorkspace.didActivateApplicationNotification, object: nil, queue: .main) { n in
            if let a = n.userInfo?[NSWorkspace.applicationUserInfoKey] as? NSRunningApplication, a.processIdentifier != moi { self.derniereApp = a }
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.6) { verifierPleinEcran() }
        }
        centre.addObserver(forName: NSWorkspace.activeSpaceDidChangeNotification, object: nil, queue: .main) { _ in DispatchQueue.main.asyncAfter(deadline: .now() + 0.8) { verifierPleinEcran() } }
        Timer.scheduledTimer(withTimeInterval: 5, repeats: true) { _ in verifierPleinEcran(); self.signalerMicro() }

        var jeton: Int32 = 0
        notify_register_dispatch("io.github.astro-notch.basculer", &jeton, .main) { _ in self.ile.web.evaluateJavaScript("window.basculer && window.basculer()", completionHandler: nil) }
    }

    var dragVu = 0
    var lienEnVol = false
    var sorteEnVol = ""
    var depotPres = false
    var finGlisser: Timer?
    var tireJusqua = Date.distantPast
    func suivreGlisser(_ ecran: NSScreen) {
        let pb = NSPasteboard(name: .drag)
        if pb.changeCount != dragVu {
            dragVu = pb.changeCount
            if Date() < tireJusqua { lienEnVol = false; return }
            let types = pb.types ?? []
            let lien = pb.string(forType: .URL) ?? (pb.readObjects(forClasses: [NSURL.self], options: nil) as? [URL])?.first { !$0.isFileURL }?.absoluteString
            let texte = lien ?? pb.string(forType: .string) ?? ""
            let post = texte.range(of: #"(?!)"#, options: [.regularExpression, .caseInsensitive]) != nil
            sorteEnVol = types.contains(.fileURL) ? "fichier" : post ? "post" : (types.contains(.tiff) || types.contains(.png)) ? "image" : lien != nil ? "lien" : types.contains(.string) ? "texte" : ""
            lienEnVol = !sorteEnVol.isEmpty
            if lienEnVol { print("depot: glisser \(sorteEnVol)"); fflush(stdout) }
            if lienEnVol {

                finGlisser?.invalidate()
                finGlisser = Timer.scheduledTimer(withTimeInterval: 0.2, repeats: true) { [weak self] t in
                    guard let self, NSEvent.pressedMouseButtons & 1 == 0 else { return }

                    t.invalidate(); let vu = self.dragVu
                    DispatchQueue.main.asyncAfter(deadline: .now() + 0.6) { guard self.dragVu == vu, NSEvent.pressedMouseButtons & 1 == 0 else { return }; self.lienEnVol = false; self.majDepot(false, fin: true) }
                }
            }
        }

        guard lienEnVol else { return }
        majDepot(true, fin: false)
    }

    var veille: Timer?
    func boutonEnfonce(_ ecran: NSScreen) {
        let depart = NSEvent.mouseLocation
        veille?.invalidate()
        veille = Timer.scheduledTimer(withTimeInterval: 1.0 / 25, repeats: true) { [weak self] t in
            guard let self else { t.invalidate(); return }
            if NSEvent.pressedMouseButtons & 1 == 0 { t.invalidate(); return }
            let m = NSEvent.mouseLocation
            if hypot(m.x - depart.x, m.y - depart.y) > 4 { self.suivreGlisser(ecran); if self.lienEnVol { self.ile.tic() } }
        }
    }
    func majDepot(_ pres: Bool, fin: Bool) {
        if pres == depotPres && !fin { return }
        depotPres = pres; ile.depot = pres; ile.tic()
        if !pres { ile.cible.isHidden = true; ile.cible.survolee = nil }
        ile.web.evaluateJavaScript("window.lienApproche && window.lienApproche('\(fin ? "fin" : pres ? "pres" : "loin")', '\(sorteEnVol)')", completionHandler: nil)
    }

    func installerRaccourci() {
        var type = EventTypeSpec(eventClass: OSType(kEventClassKeyboard), eventKind: UInt32(kEventHotKeyPressed))
        InstallEventHandler(GetApplicationEventTarget(), { _, ev, _ in
            var hk = EventHotKeyID()
            GetEventParameter(ev, EventParamName(kEventParamDirectObject), EventParamType(typeEventHotKeyID), nil, MemoryLayout<EventHotKeyID>.size, nil, &hk)
            let js = hk.id == 2 ? "window.raccourciDemande && window.raccourciDemande('oui')" : hk.id == 3 ? "window.raccourciDemande && window.raccourciDemande('non')" : hk.id == 4 ? "window.raccourciDemande && window.raccourciDemande('ouvrir')" : "window.basculer && window.basculer()"
            DispatchQueue.main.async { appli.ile.web.evaluateJavaScript(js, completionHandler: nil) }
            return noErr
        }, 1, &type, nil, nil)
        let id = EventHotKeyID(signature: OSType(0x44554554), id: 1)
        RegisterEventHotKey(UInt32(kVK_ANSI_D), UInt32(controlKey | optionKey), id, GetApplicationEventTarget(), 0, &raccourci)
    }

    var raccourcisDemande: [EventHotKeyRef] = []
    func raccourcisDemandes(_ on: Bool) {
        if on == !raccourcisDemande.isEmpty { return }
        if on {
            for (n, touche) in [(UInt32(2), kVK_ANSI_Y), (3, kVK_ANSI_N), (4, kVK_ANSI_O)] {
                var ref: EventHotKeyRef?
                if RegisterEventHotKey(UInt32(touche), UInt32(controlKey | optionKey), EventHotKeyID(signature: OSType(0x44554554), id: n), GetApplicationEventTarget(), 0, &ref) == noErr, let r = ref { raccourcisDemande.append(r) }
            }
        } else { raccourcisDemande.forEach { UnregisterEventHotKey($0) }; raccourcisDemande = [] }
    }

    func replacer() {
        let ecran = NSScreen.screens.first { $0.safeAreaInsets.top > 0 } ?? NSScreen.main ?? NSScreen.screens[0]
        let f = ecran.frame, nh = ecran.safeAreaInsets.top > 0 ? ecran.safeAreaInsets.top : 32, ilot = ecran.safeAreaInsets.top > 0 ? "" : "&ilot=1"
        var nw: CGFloat = 200
        if let g = ecran.auxiliaryTopLeftArea, let d = ecran.auxiliaryTopRightArea { nw = f.width - g.width - d.width }
        let taille = NSSize(width: 940, height: min(780, f.height - 40)), k = ecran.backingScaleFactor, cale = { (v: CGFloat) in (v * k).rounded() / k }
        ecranIle = ecran; barreCachee = nil
        ile.fenetre.setFrame(NSRect(x: cale(f.midX - taille.width / 2), y: cale(f.maxY - taille.height), width: taille.width, height: taille.height), display: true)
        effets.fenetre.setFrame(f, display: true)
        let ci = "/ile?nw=\(Int(nw))&nh=\(Int(nh))&ailes=1\(ilot)", ce = "/effets?nw=\(Int(nw))&nh=\(Int(nh))\(ilot)"
        if ci != ile.chemin { ile.chemin = ci; ile.charger() }
        if ce != effets.chemin { effets.chemin = ce; effets.charger() }
        print("écran recalé", ci); fflush(stdout)
    }

    var menusVus = false
    func menusSurvol(_ ecran: NSScreen) {
        let p = NSEvent.mouseLocation, f = ecran.frame, h = max(ecran.safeAreaInsets.top, 32) + 4
        let dans = f.contains(p) && p.y >= f.maxY - h && abs(p.x - f.midX) > 215
        if dans == menusVus { return }; menusVus = dans
        effets.web.evaluateJavaScript("window.menus && window.menus(\(dans))", completionHandler: nil)
    }

    var microAvant: Bool?
    func signalerMicro() {
        var dev = AudioDeviceID(0), taille = UInt32(MemoryLayout<AudioDeviceID>.size)
        var adr = AudioObjectPropertyAddress(mSelector: kAudioHardwarePropertyDefaultInputDevice, mScope: kAudioObjectPropertyScopeGlobal, mElement: kAudioObjectPropertyElementMain)
        guard AudioObjectGetPropertyData(AudioObjectID(kAudioObjectSystemObject), &adr, 0, nil, &taille, &dev) == noErr else { return }
        var actif: UInt32 = 0; taille = UInt32(MemoryLayout<UInt32>.size)
        adr.mSelector = kAudioDevicePropertyDeviceIsRunningSomewhere
        guard AudioObjectGetPropertyData(dev, &adr, 0, nil, &taille, &actif) == noErr else { return }
        let cachee = ecranIle.visibleFrame.maxY >= ecranIle.frame.maxY - 1
        if cachee != barreCachee { barreCachee = cachee; effets.web.evaluateJavaScript("window.barreCachee && window.barreCachee(\(cachee))", completionHandler: nil) }
        let on = actif != 0; microAvant = on
        ile.web.evaluateJavaScript("window.micro && window.micro(\(on))", completionHandler: nil)
    }

    func appEnPleinEcran(_ ecran: NSScreen) -> Bool {
        guard let app = NSWorkspace.shared.frontmostApplication, app.processIdentifier != ProcessInfo.processInfo.processIdentifier else { return false }

        let tout = CGWindowListCopyWindowInfo([.optionOnScreenOnly], kCGNullWindowID) as? [[String: Any]] ?? []
        if tout.contains(where: { ($0[kCGWindowOwnerName as String] as? String) == "Window Server" && ($0[kCGWindowLayer as String] as? Int) == Int(CGWindowLevelForKey(.mainMenuWindow)) }) { return false }
        let infos = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID) as? [[String: Any]] ?? []
        let f = ecran.frame
        return infos.contains { w in
            guard (w[kCGWindowOwnerPID as String] as? Int32) == app.processIdentifier, (w[kCGWindowLayer as String] as? Int) == 0,
                  let b = w[kCGWindowBounds as String] as? [String: CGFloat] else { return false }
            return (b["Width"] ?? 0) >= f.width && (b["Height"] ?? 0) >= f.height - ecran.safeAreaInsets.top - 1
        }
    }

    func messageCoin(_ c: Couche, _ o: [String: Any]) {
        switch o["type"] as? String {
        case "glisse":
            if o["debut"] != nil { c.glisse = true }
            if let dx = o["dx"] as? Double, let dy = o["dy"] as? Double { var p = c.fenetre.frame.origin; p.x += dx; p.y -= dy; c.fenetre.setFrameOrigin(p) }
            if o["fin"] != nil { c.glisse = false; UserDefaults.standard.set(NSStringFromPoint(c.fenetre.frame.origin), forKey: cleePosition) }
        case "ouvrir": ile.web.evaluateJavaScript("window.basculer && window.basculer(true)", completionHandler: nil)
        case "menu":
            let menu = NSMenu()
            menu.addItem(withTitle: "Open Astro", action: #selector(ouvrirPage), keyEquivalent: "").target = self
            menu.addItem(withTitle: "Check now", action: #selector(verifier), keyEquivalent: "").target = self
            menu.addItem(.separator())
            menu.addItem(withTitle: "Quit Astro", action: #selector(quitter), keyEquivalent: "").target = self
            menu.popUp(positioning: nil, at: c.fenetre.mouseLocationOutsideOfEventStream, in: c.web)
        default: break
        }
    }
    @objc func ouvrirPage() { NSWorkspace.shared.open(URL(string: "http://localhost:\(PORT)/")!) }
    @objc func verifier() { coin?.web.evaluateJavaScript("window.verifier && window.verifier()", completionHandler: nil) }
    @objc func quitter() { NSApp.terminate(nil) }

    func demarrerServeurSiBesoin(_ ensuite: @escaping () -> Void) {
        var r = URLRequest(url: URL(string: "\(BASE)/api/etat")!); r.timeoutInterval = 1.5
        URLSession.shared.dataTask(with: r) { _, rep, _ in
            DispatchQueue.main.async {
                let ok = (rep as? HTTPURLResponse)?.statusCode == 200
                if ok || DUET.isEmpty { ensuite(); return }
                let p = Process()
                p.executableURL = URL(fileURLWithPath: NODE)
                p.arguments = [DUET, "serveur", String(PORT)] + args.filter { $0.hasPrefix("--") && $0 != "--coin" }
                var env = ProcessInfo.processInfo.environment; env["DUET_PARENT"] = "1"; p.environment = env
                try? p.run()
                self.serveur = p
                DispatchQueue.main.asyncAfter(deadline: .now() + 1.2) { ensuite() }
            }
        }.resume()
    }

    func applicationWillTerminate(_ n: Notification) {
        var r = URLRequest(url: URL(string: "\(BASE)/api/confiance/oublier")!); r.httpMethod = "POST"; r.timeoutInterval = 0.8; r.setValue("1", forHTTPHeaderField: "x-duet"); r.httpBody = Data("{}".utf8)
        let fait = DispatchSemaphore(value: 0); URLSession.shared.dataTask(with: r) { _, _, _ in fait.signal() }.resume(); _ = fait.wait(timeout: .now() + 0.9)
        serveur?.terminate()
    }
}

signal(SIGTERM, SIG_IGN)

if args.count <= 1 {
    let k = Process(); k.executableURL = URL(fileURLWithPath: "/bin/launchctl")
    k.arguments = ["kickstart", "gui/\(getuid())/io.github.astro-notch"]
    try? k.run(); k.waitUntilExit()
    if k.terminationStatus != 0 {
        let b = Process(); b.executableURL = URL(fileURLWithPath: "/bin/launchctl")
        b.arguments = ["bootstrap", "gui/\(getuid())", NSHomeDirectory() + "/Library/LaunchAgents/io.github.astro-notch.plist"]; try? b.run(); b.waitUntilExit()
    }
    exit(0)
}
let arret = DispatchSource.makeSignalSource(signal: SIGTERM, queue: .main)
arret.setEventHandler { appli?.serveur?.terminate(); exit(0) }
arret.resume()
let app = NSApplication.shared
appli = Appli()
app.delegate = appli
app.setActivationPolicy(.accessory)
app.run()
