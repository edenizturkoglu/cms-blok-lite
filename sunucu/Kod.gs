/**
 * CMS BLOK lite sunucusu — Google Apps Script web uygulaması (ücretsiz, kendi Google hesabında çalışır).
 *
 * Görevleri:
 *  1. Yetkili e-postalara tek kullanımlık giriş bağlantısı göndermek (MailApp, hesabın Gmail'inden).
 *  2. Bağlantıyı doğrulayıp imzalı oturum vermek.
 *  3. Panelin GitHub isteklerini, GitHub anahtarını tarayıcıya hiç vermeden iletmek
 *     (yalnızca tek depo, tek dal, yalnızca içerik okuma/yazma uçları).
 *
 * Script Properties (Proje Ayarları → Komut dosyası özellikleri):
 *  GITHUB_TOKEN  : fine-grained token (yalnızca bu depo; Contents: Read and write, Actions: Read)
 *  GITHUB_DEPO   : sahip/depo  (ör. kullanici/benim-sitem)
 *  GITHUB_DAL    : dal adı (boşsa main)
 *  YETKILILER    : virgülle ayrılmış e-postalar
 *  SITE          : https://benimsitem.com  (giriş bağlantısı SITE/admin/ adresine gider)
 *  PANEL_YOLU    : panelin yolu, boşsa /admin/
 *  AD            : e-postada görünen site adı
 *  DIL           : tr ya da en (e-posta dili)
 *  YAZILABILIR   : isteğe bağlı; virgülle ayrılmış yol önekleri (ör. public/content/,public/uploads/).
 *                  Verilirse panel yalnızca bu yollara yazabilir. Önerilir.
 *  GIZLI         : boş bırak; ilk çalışmada otomatik üretilir. Silersen tüm oturumlar kapanır.
 *
 * Dağıtım: Dağıt → Yeni dağıtım → Web uygulaması · Yürüten: Ben · Erişim: Herkes.
 */
var LINK_SURE_SN = 15 * 60;          // giriş bağlantısı 15 dk geçerli
var OTURUM_SURE_SN = 7 * 24 * 3600;  // oturum 7 gün
var BEKLEME_SN = 60;                 // aynı adrese iki bağlantı arası

var METIN = {
  tr: {
    calisiyor: 'CMS sunucusu çalışıyor.', konu: function (ad) { return ad + ' yönetim paneli giriş bağlantın'; },
    govde: function (ad) { return '<p>Merhaba,</p><p>' + ad + ' yönetim paneline girmek için aşağıdaki düğmeye bas. Bağlantı <b>15 dakika</b> geçerli ve tek kullanımlık.</p>'; },
    dugme: 'Panele giriş yap', istemediysen: 'Bu girişi sen istemediysen bu e-postayı yok sayabilirsin.',
    duz: function (ad, link) { return ad + ' yönetim paneline giriş bağlantın (15 dakika geçerli): ' + link; },
    gecersiz: 'Bağlantı geçersiz.', suresi: 'Bağlantının süresi dolmuş ya da daha önce kullanılmış. Yeni bağlantı iste.',
    yetkiYok: 'Bu adresin yetkisi yok.', oturum: 'Oturumun süresi doldu. Yeniden giriş yap.', izinYok: 'Bu işleme izin yok: ',
    yolIzinYok: 'Bu dosyaya yazma izni yok: ', tokenYok: 'Sunucuda GITHUB_TOKEN tanımlı değil.', depoYok: 'Sunucuda GITHUB_DEPO tanımlı değil.',
  },
  en: {
    calisiyor: 'CMS server is running.', konu: function (ad) { return 'Your sign-in link for ' + ad; },
    govde: function (ad) { return '<p>Hello,</p><p>Press the button below to sign in to the ' + ad + ' admin panel. The link is valid for <b>15 minutes</b> and works once.</p>'; },
    dugme: 'Sign in', istemediysen: 'If you did not request this, you can ignore this email.',
    duz: function (ad, link) { return 'Your ' + ad + ' admin sign-in link (valid for 15 minutes): ' + link; },
    gecersiz: 'Invalid link.', suresi: 'The link expired or was already used. Request a new one.',
    yetkiYok: 'This address is not authorised.', oturum: 'Your session expired. Sign in again.', izinYok: 'Not allowed: ',
    yolIzinYok: 'Not allowed to write this file: ', tokenYok: 'GITHUB_TOKEN is not set on the server.', depoYok: 'GITHUB_DEPO is not set on the server.',
  },
};
function M() { return METIN[ozellik('DIL') === 'en' ? 'en' : 'tr']; }

function doGet() {
  return ContentService.createTextOutput(M().calisiyor);
}

function doPost(e) {
  var g;
  try { g = JSON.parse(e.postData.contents); } catch (_) { return yanit({ hata: 'Bad request' }, 400); }
  try {
    if (g.islem === 'link') return linkGonder(g.eposta);
    if (g.islem === 'dogrula') return dogrula(g.kod);
    if (g.islem === 'ben') { var o = oturumCoz(g.oturum); return o ? yanit({ eposta: o.e }) : yanit({ hata: M().oturum }, 401); }
    if (g.islem === 'github') return github(g);
    return yanit({ hata: 'Unknown operation' }, 400);
  } catch (err) {
    return yanit({ hata: String((err && err.message) || err) }, 500);
  }
}

// ---------- yardımcılar ----------
function yanit(o, durum) {
  o.durum = durum || 200;
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
function ozellik(k) { return PropertiesService.getScriptProperties().getProperty(k); }
function liste(k) { return (ozellik(k) || '').split(/[,\s;]+/).map(function (x) { return x.trim(); }).filter(String); }
function dal() { return ozellik('GITHUB_DAL') || 'main'; }
function siteAdi() { return ozellik('AD') || 'CMS'; }
function gizli() {
  var p = PropertiesService.getScriptProperties();
  var g = p.getProperty('GIZLI');
  if (!g) { g = Utilities.getUuid() + Utilities.getUuid(); p.setProperty('GIZLI', g); }
  return g;
}
function yetkililer() { return liste('YETKILILER').map(function (x) { return x.toLowerCase(); }); }
function rastgele() { return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''); }
function b64(x) { return Utilities.base64EncodeWebSafe(x).replace(/=+$/, ''); }
function imzala(o) {
  var p = b64(JSON.stringify(o));
  return p + '.' + b64(Utilities.computeHmacSha256Signature(p, gizli()));
}
function oturumCoz(t) {
  if (!t || typeof t !== 'string' || t.indexOf('.') < 0) return null;
  var parca = t.split('.');
  if (b64(Utilities.computeHmacSha256Signature(parca[0], gizli())) !== parca[1]) return null;
  var o;
  try { o = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(parca[0])).getDataAsString()); } catch (_) { return null; }
  if (!o || o.exp < Math.floor(Date.now() / 1000)) return null;
  if (yetkililer().indexOf(o.e) < 0) return null; // listeden çıkarılan kişinin oturumu hemen kapanır
  return o;
}
function kacis(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

// ---------- sihirli bağlantı ----------
function linkGonder(eposta) {
  var e = String(eposta || '').trim().toLowerCase();
  // Yanıt her durumda aynı: yetkili olmayan adresler ifşa edilmez
  if (yetkililer().indexOf(e) < 0) return yanit({ tamam: true });
  var onbellek = CacheService.getScriptCache();
  if (onbellek.get('bekle_' + e)) return yanit({ tamam: true });
  var kod = rastgele();
  onbellek.put('ml_' + kod, e, LINK_SURE_SN);
  onbellek.put('bekle_' + e, '1', BEKLEME_SN);
  var site = (ozellik('SITE') || '').replace(/\/+$/, '');
  var link = site + (ozellik('PANEL_YOLU') || '/admin/') + '#giris=' + kod;
  var ad = siteAdi(), m = M();
  MailApp.sendEmail({
    to: e,
    name: ad,
    subject: m.konu(ad),
    htmlBody:
      '<div style="font-family:Arial,sans-serif;font-size:15px;color:#222;max-width:480px">' + m.govde(kacis(ad)) +
      '<p style="margin:28px 0"><a href="' + kacis(link) + '" style="background:#1c1f26;color:#fff;padding:13px 22px;border-radius:999px;text-decoration:none;font-weight:bold">' + m.dugme + '</a></p>' +
      '<p style="color:#666;font-size:13px">' + m.istemediysen + '</p></div>',
    body: m.duz(ad, link),
  });
  return yanit({ tamam: true });
}

function dogrula(kod) {
  if (!kod || !/^[0-9a-f]{64}$/.test(kod)) return yanit({ hata: M().gecersiz }, 401);
  var onbellek = CacheService.getScriptCache();
  var e = onbellek.get('ml_' + kod);
  if (!e) return yanit({ hata: M().suresi }, 401);
  onbellek.remove('ml_' + kod);
  if (yetkililer().indexOf(e) < 0) return yanit({ hata: M().yetkiYok }, 401);
  var exp = Math.floor(Date.now() / 1000) + OTURUM_SURE_SN;
  return yanit({ oturum: imzala({ e: e, exp: exp }), eposta: e, son: exp * 1000 });
}

// ---------- GitHub vekili ----------
// Yalnızca içerik okuma/yazma ve yayın durumu için gereken uçlar açık; dal ayardan gelir.
function izinler() {
  var d = dal().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return [
    ['GET', new RegExp('^/git/ref/heads/' + d + '$')],
    ['GET', /^\/git\/commits\/[0-9a-f]{40}$/],
    ['GET', /^\/git\/trees\/[0-9a-f]{40}(\?recursive=1)?$/],
    ['GET', /^\/git\/blobs\/[0-9a-f]{40}$/],
    ['GET', /^\/actions\/runs\?head_sha=[0-9a-f]{40}&per_page=1$/],
    ['POST', /^\/git\/blobs$/],
    ['POST', /^\/git\/trees$/],
    ['POST', /^\/git\/commits$/],
    ['PATCH', new RegExp('^/git/refs/heads/' + d + '$')],
  ];
}

function github(g) {
  var o = oturumCoz(g.oturum);
  if (!o) return yanit({ hata: M().oturum }, 401);
  var depo = ozellik('GITHUB_DEPO');
  if (!depo) return yanit({ hata: M().depoYok }, 500);
  var yontem = String(g.yontem || 'GET').toUpperCase();
  var yol = String(g.yol || '');
  var izinli = izinler().some(function (k) { return k[0] === yontem && k[1].test(yol); });
  if (!izinli) return yanit({ hata: M().izinYok + yontem + ' ' + yol }, 403);
  var govde = g.govde;
  if (yontem === 'POST' && yol === '/git/trees' && govde) {
    // Yazılabilir yollar tanımlıysa ağaçtaki her dosya bu öneklerden biriyle başlamalı
    var onekler = liste('YAZILABILIR');
    var kotu = (govde.tree || []).filter(function (t) {
      return !onekler.length ? false : !onekler.some(function (p) { return String(t.path).indexOf(p) === 0; }) || String(t.path).indexOf('..') >= 0;
    });
    if (kotu.length) return yanit({ hata: M().yolIzinYok + kotu.map(function (t) { return t.path; }).join(', ') }, 403);
  }
  if (yontem === 'POST' && yol === '/git/commits' && govde) {
    // Commit'i değişikliği yapan kişinin adıyla imzala (kayıt için)
    govde.author = { name: o.e.split('@')[0], email: o.e, date: new Date().toISOString() };
  }
  if (yontem === 'PATCH' && govde) govde.force = false;
  var token = ozellik('GITHUB_TOKEN');
  if (!token) return yanit({ hata: M().tokenYok }, 500);
  var secenek = {
    method: yontem.toLowerCase(),
    headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
    muteHttpExceptions: true,
  };
  if (govde) { secenek.contentType = 'application/json'; secenek.payload = JSON.stringify(govde); }
  var r = UrlFetchApp.fetch('https://api.github.com/repos/' + depo + yol, secenek);
  var metin = r.getContentText();
  var veri = null;
  try { veri = metin ? JSON.parse(metin) : null; } catch (_) { veri = { message: metin.slice(0, 300) }; }
  return yanit({ gdurum: r.getResponseCode(), veri: veri });
}

/** Kurulumdan sonra editörde bir kez çalıştır: e-posta izni ve GitHub erişimi kontrol edilir. */
function kurulumuDene() {
  gizli();
  Logger.log('Depo: ' + ozellik('GITHUB_DEPO') + ' · dal: ' + dal());
  Logger.log('Yetkililer: ' + yetkililer().join(', '));
  Logger.log('Yazılabilir: ' + (liste('YAZILABILIR').join(', ') || '(sınırsız)'));
  var r = UrlFetchApp.fetch('https://api.github.com/repos/' + ozellik('GITHUB_DEPO'), {
    headers: { Authorization: 'Bearer ' + ozellik('GITHUB_TOKEN'), Accept: 'application/vnd.github+json' }, muteHttpExceptions: true });
  var d = JSON.parse(r.getContentText());
  Logger.log('GitHub: ' + r.getResponseCode() + ' yazma izni: ' + (d.permissions && d.permissions.push));
  Logger.log('Kalan e-posta kotası: ' + MailApp.getRemainingDailyQuota());
}
