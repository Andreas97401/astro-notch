

#import <Foundation/Foundation.h>
#import <dlfcn.h>

typedef void (*InfoFn)(dispatch_queue_t, void (^)(NSDictionary *));
typedef void (*JoueFn)(dispatch_queue_t, void (^)(Boolean));
typedef void (*ClientFn)(dispatch_queue_t, void (^)(id));
typedef Boolean (*CommandeFn)(int, NSDictionary *);
typedef NSString *(*IdFn)(id);

static void *mr(void) { static void *h; if (!h) h = dlopen("/System/Library/PrivateFrameworks/MediaRemote.framework/MediaRemote", RTLD_LAZY); return h; }

static void ecrire(id objet) {
  NSData *d = [NSJSONSerialization dataWithJSONObject:objet options:0 error:nil];
  if (d) { fwrite(d.bytes, 1, d.length, stdout); fputc('\n', stdout); fflush(stdout); }
}

void astro_lecture(void *a, void *b) {
  void *h = mr(); if (!h) { ecrire(@{ @"erreur": @"MediaRemote introuvable" }); return; }
  InfoFn info = (InfoFn)dlsym(h, "MRMediaRemoteGetNowPlayingInfo");
  JoueFn joue = (JoueFn)dlsym(h, "MRMediaRemoteGetNowPlayingApplicationIsPlaying");
  ClientFn client = (ClientFn)dlsym(h, "MRMediaRemoteGetNowPlayingClient");
  IdFn bundle = (IdFn)dlsym(h, "MRNowPlayingClientGetBundleIdentifier");
  IdFn parent = (IdFn)dlsym(h, "MRNowPlayingClientGetParentAppBundleIdentifier");
  if (!info) { ecrire(@{ @"erreur": @"API absente" }); return; }
  dispatch_queue_t q = dispatch_queue_create("astro.lecture", DISPATCH_QUEUE_SERIAL);
  dispatch_group_t g = dispatch_group_create();
  __block NSDictionary *infos = nil; __block BOOL enLecture = NO; __block NSString *app = nil;
  dispatch_group_enter(g); info(q, ^(NSDictionary *d) { infos = d; dispatch_group_leave(g); });
  if (joue) { dispatch_group_enter(g); joue(q, ^(Boolean b) { enLecture = b; dispatch_group_leave(g); }); }
  if (client && bundle) { dispatch_group_enter(g); client(q, ^(id c) { if (c) { app = (parent ? parent(c) : nil) ?: bundle(c); } dispatch_group_leave(g); }); }
  dispatch_group_wait(g, dispatch_time(DISPATCH_TIME_NOW, (int64_t)(1.5 * NSEC_PER_SEC)));
  NSString *titre = infos[@"kMRMediaRemoteNowPlayingInfoTitle"];
  if (!titre.length) { ecrire(@{ @"rien": @YES }); return; }
  NSNumber *vitesse0 = infos[@"kMRMediaRemoteNowPlayingInfoPlaybackRate"];
  NSMutableDictionary *r = [@{ @"titre": titre, @"lecture": @(enLecture || vitesse0.doubleValue > 0) } mutableCopy];
  NSString *artiste = infos[@"kMRMediaRemoteNowPlayingInfoArtist"], *album = infos[@"kMRMediaRemoteNowPlayingInfoAlbum"];
  if (artiste) r[@"artiste"] = artiste; if (album) r[@"album"] = album; if (app) r[@"app"] = app;
  NSNumber *duree = infos[@"kMRMediaRemoteNowPlayingInfoDuration"], *ecoule = infos[@"kMRMediaRemoteNowPlayingInfoElapsedTime"], *vitesse = infos[@"kMRMediaRemoteNowPlayingInfoPlaybackRate"];
  NSDate *quand = infos[@"kMRMediaRemoteNowPlayingInfoTimestamp"];
  if (duree) r[@"duree"] = duree;
  if (ecoule) { double e = ecoule.doubleValue; if (quand && vitesse.doubleValue > 0) e += -[quand timeIntervalSinceNow] * vitesse.doubleValue; r[@"position"] = @(e); }
  NSData *image = infos[@"kMRMediaRemoteNowPlayingInfoArtworkData"];
  if (image.length && image.length < 3000000) r[@"pochette"] = [image base64EncodedStringWithOptions:0];
  ecrire(r);
}

static void commande(int c) { void *h = mr(); CommandeFn f = h ? (CommandeFn)dlsym(h, "MRMediaRemoteSendCommand") : NULL; ecrire(@{ @"ok": @(f ? f(c, nil) : NO) }); }
void astro_bascule(void *a, void *b) {
  void *h = mr(); InfoFn info = h ? (InfoFn)dlsym(h, "MRMediaRemoteGetNowPlayingInfo") : NULL; if (!info) { ecrire(@{ @"ok": @NO }); return; }

  JoueFn joue = (JoueFn)dlsym(h, "MRMediaRemoteGetNowPlayingApplicationIsPlaying");
  __block double vitesse = 0; __block BOOL enLecture = NO; dispatch_group_t g = dispatch_group_create(); dispatch_queue_t q = dispatch_queue_create("astro.bascule", DISPATCH_QUEUE_SERIAL);
  dispatch_group_enter(g); info(q, ^(NSDictionary *d) { vitesse = [d[@"kMRMediaRemoteNowPlayingInfoPlaybackRate"] doubleValue]; dispatch_group_leave(g); });
  if (joue) { dispatch_group_enter(g); joue(q, ^(Boolean b) { enLecture = b; dispatch_group_leave(g); }); }
  dispatch_group_wait(g, dispatch_time(DISPATCH_TIME_NOW, (int64_t)(1.2 * NSEC_PER_SEC)));
  commande(vitesse > 0 || enLecture ? 1 : 0);
}
void astro_suivant(void *a, void *b) { commande(4); }
void astro_precedent(void *a, void *b) { commande(5); }
