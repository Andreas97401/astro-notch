

#import <Foundation/Foundation.h>
#import <dlfcn.h>
#import <objc/message.h>

typedef void (*ClientsFn)(dispatch_queue_t, void (^)(NSArray *));
typedef int (*PidFn)(id);
typedef NSString *(*IdFn)(id);
typedef id (*OrigineFn)(void);

static void *mr(void) { static void *h; if (!h) h = dlopen("/System/Library/PrivateFrameworks/MediaRemote.framework/MediaRemote", RTLD_LAZY); return h; }
static void ecrire(id objet) {
  NSData *d = [NSJSONSerialization isValidJSONObject:objet] ? [NSJSONSerialization dataWithJSONObject:objet options:0 error:nil] : nil;
  if (d) { fwrite(d.bytes, 1, d.length, stdout); fputc('\n', stdout); fflush(stdout); }
}
static dispatch_queue_t file(void) { static dispatch_queue_t q; if (!q) q = dispatch_queue_create("astro.lecture", DISPATCH_QUEUE_SERIAL); return q; }

static NSArray *clients(void) {
  ClientsFn f = mr() ? (ClientsFn)dlsym(mr(), "MRMediaRemoteGetNowPlayingClients") : NULL; if (!f) return nil;
  __block NSArray *r = nil; dispatch_semaphore_t s = dispatch_semaphore_create(0);
  f(file(), ^(NSArray *c) { r = c; dispatch_semaphore_signal(s); });
  dispatch_semaphore_wait(s, dispatch_time(DISPATCH_TIME_NOW, (int64_t)(1.2 * NSEC_PER_SEC)));
  return r;
}
static int pidDe(id c) { PidFn f = (PidFn)dlsym(mr(), "MRNowPlayingClientGetProcessIdentifier"); return f ? f(c) : 0; }
static id requete(id client) {
  Class P = NSClassFromString(@"MRPlayerPath"), R = NSClassFromString(@"MRNowPlayingRequest"); if (!P || !R) return nil;
  SEL i1 = NSSelectorFromString(@"initWithOrigin:client:player:"), i2 = NSSelectorFromString(@"initWithPlayerPath:");
  if (![P instancesRespondToSelector:i1] || ![R instancesRespondToSelector:i2]) return nil;
  OrigineFn o = (OrigineFn)dlsym(mr(), "MRMediaRemoteGetLocalOrigin");
  id chemin = ((id (*)(id, SEL, id, id, id))objc_msgSend)([P alloc], i1, o ? o() : nil, client, nil);
  return ((id (*)(id, SEL, id))objc_msgSend)([R alloc], i2, chemin);
}
static void demander(id req, NSString *sel, id bloc, dispatch_group_t g) {
  SEL s = NSSelectorFromString(sel); if (![req respondsToSelector:s]) return;
  dispatch_group_enter(g); ((void (*)(id, SEL, id, id))objc_msgSend)(req, s, file(), bloc);
}

void astro_lecture(void *a, void *b) {
  NSArray *cs = clients(); if (!cs) { ecrire(@{ @"erreur": @"API absente" }); return; }
  IdFn bundle = (IdFn)dlsym(mr(), "MRNowPlayingClientGetBundleIdentifier"), parent = (IdFn)dlsym(mr(), "MRNowPlayingClientGetParentAppBundleIdentifier");
  NSMutableArray *pistes = [NSMutableArray array];
  for (id c in cs) {
    id req = requete(c); if (!req) continue;
    __block NSDictionary *infos = nil; __block BOOL enLecture = NO; __block NSDate *dernier = nil; __block NSArray *cmds = nil; __block NSData *image = nil;
    dispatch_group_t g = dispatch_group_create();
    demander(req, @"requestNowPlayingInfoOnQueue:completion:", ^(id d, id e) { infos = [d isKindOfClass:NSDictionary.class] ? d : nil; dispatch_group_leave(g); }, g);
    demander(req, @"requestIsPlayingOnQueue:completion:", ^(BOOL p, id e) { enLecture = p; dispatch_group_leave(g); }, g);
    demander(req, @"requestLastPlayingDateOnQueue:completion:", ^(id d, id e) { dernier = [d isKindOfClass:NSDate.class] ? d : nil; dispatch_group_leave(g); }, g);
    demander(req, @"requestSupportedCommandsOnQueue:completion:", ^(id d, id e) { cmds = [d isKindOfClass:NSArray.class] ? d : nil; dispatch_group_leave(g); }, g);

    demander(req, @"requestNowPlayingItemArtworkOnQueue:completion:", ^(id d, id e) { if ([d isKindOfClass:NSData.class]) image = d; else if ([d respondsToSelector:NSSelectorFromString(@"imageData")]) image = [d valueForKey:@"imageData"]; dispatch_group_leave(g); }, g);
    dispatch_group_wait(g, dispatch_time(DISPATCH_TIME_NOW, (int64_t)(0.9 * NSEC_PER_SEC)));
    NSString *titre = infos[@"kMRMediaRemoteNowPlayingInfoTitle"]; if (!titre.length) continue;
    NSNumber *duree = infos[@"kMRMediaRemoteNowPlayingInfoDuration"], *ecoule = infos[@"kMRMediaRemoteNowPlayingInfoElapsedTime"], *vitesse = infos[@"kMRMediaRemoteNowPlayingInfoPlaybackRate"];
    NSDate *quand = infos[@"kMRMediaRemoteNowPlayingInfoTimestamp"];
    BOOL joue = enLecture || vitesse.doubleValue > 0;
    NSMutableDictionary *r = [@{ @"titre": titre, @"lecture": @(joue), @"pid": @(pidDe(c)) } mutableCopy];
    NSString *artiste = infos[@"kMRMediaRemoteNowPlayingInfoArtist"], *album = infos[@"kMRMediaRemoteNowPlayingInfoAlbum"], *app = (parent ? parent(c) : nil) ?: (bundle ? bundle(c) : nil);
    if (artiste) r[@"artiste"] = artiste; if (album) r[@"album"] = album; if (app) r[@"app"] = app;
    if (duree && isfinite(duree.doubleValue)) r[@"duree"] = duree;
    if (ecoule) { double e = ecoule.doubleValue; if (quand && vitesse.doubleValue > 0) e += -[quand timeIntervalSinceNow] * vitesse.doubleValue; if (isfinite(e)) r[@"position"] = @(e); }
    if (quand) r[@"debut"] = @(quand.timeIntervalSince1970);
    if (dernier) r[@"dernier"] = @(dernier.timeIntervalSince1970);
    NSMutableArray *n = [NSMutableArray array];
    for (id k in cmds) { SEL sc = NSSelectorFromString(@"command"), se = NSSelectorFromString(@"isEnabled"); if ([k respondsToSelector:sc] && [k respondsToSelector:se] && ((BOOL (*)(id, SEL))objc_msgSend)(k, se)) [n addObject:@(((int (*)(id, SEL))objc_msgSend)(k, sc))]; }
    r[@"commandes"] = n;
    if (!image) image = infos[@"kMRMediaRemoteNowPlayingInfoArtworkData"];
    if (image.length && image.length < 3000000) r[@"pochette"] = [image base64EncodedStringWithOptions:0];
    [pistes addObject:r];
  }
  ecrire(@{ @"pistes": pistes });
}

void astro_commande(void *a, void *b) {
  int pid = atoi(getenv("ASTRO_PID") ?: "0"), cmd = atoi(getenv("ASTRO_CMD") ?: "-1"); const char *val = getenv("ASTRO_VAL");
  if (cmd != 0 && cmd != 1 && cmd != 4 && cmd != 5 && cmd != 24) { ecrire(@{ @"ok": @NO }); return; }
  for (id c in clients()) {
    if (pidDe(c) != pid) continue;
    id req = requete(c); SEL s = NSSelectorFromString(@"sendCommand:options:queue:completion:"); if (![req respondsToSelector:s]) break;
    NSDictionary *o = cmd == 24 && val ? @{ @"kMRMediaRemoteOptionPlaybackPosition": @(atof(val)) } : nil;
    dispatch_semaphore_t f = dispatch_semaphore_create(0);
    ((void (*)(id, SEL, unsigned int, id, id, id))objc_msgSend)(req, s, (unsigned int)cmd, o, file(), ^(id r) { dispatch_semaphore_signal(f); });
    dispatch_semaphore_wait(f, dispatch_time(DISPATCH_TIME_NOW, (int64_t)(1.2 * NSEC_PER_SEC)));
    ecrire(@{ @"ok": @YES }); return;
  }
  ecrire(@{ @"ok": @NO });
}
