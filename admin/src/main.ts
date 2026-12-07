// /admin — e-postayla sihirli bağlantı girişi ve düzenleyici kabuğu.
import { GitHubArka, YerelArka, SunucuHata, sunucu, type Arka } from './arka';
import { AYAR, ayarYukle, yerelMi } from './ayar';
import { T, dilAyarla } from './dil';
import { durum } from './durum';
import { h, bildirim } from './ui';
import * as secici from './secici';
import * as P from './paneller';

const $ = <E extends HTMLElement = HTMLElement>(s: string) => document.querySelector(s) as E;
const anahtar = (k: string) => `cms-${k}:${AYAR.depo.sahip}/${AYAR.depo.ad}`;

let arka: Arka;
let eposta = '';
let sekme = 'oge';
let sonSecim: secici.Secim | null = null;
let iframe: HTMLIFrameElement;

// ---------------- Görünüm metinleri ----------------
function metinleriYerlestir() {
  document.querySelectorAll<HTMLElement>('[data-t]').forEach((el) => { el.textContent = (T as any)[el.dataset.t!]; });
  document.querySelectorAll<HTMLElement>('[data-t-title]').forEach((el) => { el.title = (T as any)[el.dataset.tTitle!]; });
  document.querySelectorAll<HTMLInputElement>('[data-t-placeholder]').forEach((el) => { el.placeholder = (T as any)[el.dataset.tPlaceholder!]; });
  document.title = `${AYAR.ad} · ${T.yonetim}`;
  document.querySelectorAll<HTMLElement>('.site-adi').forEach((el) => { el.textContent = AYAR.ad; });
  if (AYAR.logo) document.querySelectorAll<HTMLImageElement>('img.logo').forEach((i) => { i.src = AYAR.logo!; i.hidden = false; });
  if (AYAR.renk) document.documentElement.style.setProperty('--vurgu', AYAR.renk);
}

// ---------------- Oturum ----------------
type Oturum = { oturum: string; eposta: string; son: number };
function oturumAl(): Oturum | null {
  try {
    const o = JSON.parse(localStorage.getItem(anahtar('oturum')) || 'null');
    if (o && o.son > Date.now() + 60e3) return o;
  } catch { /* yok */ }
  return null;
}
function oturumKaydet(o: Oturum) { try { localStorage.setItem(anahtar('oturum'), JSON.stringify(o)); } catch { /* yok */ } }
function oturumSil() { try { localStorage.removeItem(anahtar('oturum')); } catch { /* yok */ } }
function cikis() { oturumSil(); location.replace(location.pathname); }

function ekran(ad: 'giris' | 'kurulum' | 'yukleniyor' | 'uygulama') {
  for (const e of ['giris', 'kurulum', 'yukleniyor', 'uygulama']) $(`#${e}`).hidden = e !== ad;
}

async function basla() {
  try { await ayarYukle(); } catch (e) {
    ekran('kurulum'); $('#kurulum-metni').textContent = `${T.ayarYok}: ${(e as Error).message}`; return;
  }
  dilAyarla(AYAR.dil);
  metinleriYerlestir();
  if (yerelMi()) { arka = new YerelArka(); return uygulamayiAc('yerel'); }
  if (!AYAR.sunucu) { ekran('kurulum'); return; }
  // E-postadaki bağlantıdan gelindi mi?
  const kod = location.hash.match(/giris=([0-9a-f]{64})/)?.[1];
  if (kod) {
    history.replaceState(null, '', location.pathname);
    ekran('yukleniyor');
    $('#yukleniyor p').textContent = T.girisDogrulaniyor;
    try {
      const r = await sunucu<{ oturum?: string; eposta?: string; son?: number }>('dogrula', { kod });
      if (r.durum !== 200 || !r.oturum) throw new Error(r.hata || T.baglantiGecersiz);
      oturumKaydet({ oturum: r.oturum, eposta: r.eposta!, son: r.son! });
    } catch (e) {
      girisFormu((e as Error).message);
      return;
    }
  }
  const o = oturumAl();
  if (o) { arka = new GitHubArka(o.oturum); return uygulamayiAc(o.eposta); }
  girisFormu();
}

function girisFormu(hataMetni = '') {
  ekran('giris');
  const form = $<HTMLFormElement>('#giris form');
  const girdi = $<HTMLInputElement>('#eposta');
  const hata = $('#giris-hata');
  const gonderildi = $('#giris-gonderildi');
  hata.textContent = hataMetni;
  try { girdi.value = localStorage.getItem('cms-son-eposta') || ''; } catch { /* yok */ }
  girdi.focus();
  form.onsubmit = async (e) => {
    e.preventDefault();
    const adres = girdi.value.trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(adres)) { hata.textContent = T.gecersizEposta; return; }
    hata.textContent = ''; form.classList.add('bekliyor');
    try {
      const r = await sunucu('link', { eposta: adres });
      if (r.durum !== 200) throw new Error(r.hata || T.gonderilemedi);
      try { localStorage.setItem('cms-son-eposta', adres); } catch { /* yok */ }
      form.hidden = true;
      gonderildi.hidden = false;
      $('#gonderilen-adres').textContent = adres;
    } catch (err) {
      hata.textContent = (err as Error).message;
    } finally { form.classList.remove('bekliyor'); }
  };
  $('#yeniden').onclick = () => { gonderildi.hidden = true; form.hidden = false; girdi.focus(); };
}

// ---------------- Düzenleyici ----------------
async function uygulamayiAc(kim: string) {
  ekran('yukleniyor');
  $('#yukleniyor p').textContent = T.icerikYukleniyor;
  eposta = kim;
  try {
    await durum.yukle(arka);
  } catch (e) {
    if (e instanceof SunucuHata && e.durum === 401) { oturumSil(); girisFormu(T.oturumDoldu); return; }
    girisFormu(`${T.icerikYuklenemedi}: ${(e as Error).message}`);
    return;
  }
  ekran('uygulama');
  iframe = $<HTMLIFrameElement>('#onizleme');
  secici.baslat(iframe, (s) => { sonSecim = s; if (s) sekmeAc('oge'); else if (sekme === 'oge') ciz(); }, sayfaSeciciGuncelle);
  iframe.addEventListener('load', () => { sayfaSeciciGuncelle(); taslagiGonder(); });
  iframe.src = AYAR.sayfalar![0]?.yol ?? '/';
  ustCubuk();
  durum.dinle(() => { rozetGuncelle(); if (!durum.yerinde) taslagiGonder(); });
  window.addEventListener('message', (e) => {
    if (e.origin === location.origin && e.source === iframe.contentWindow && e.data?.tip === 'cms-hazir') taslagiGonder();
  });
  rozetGuncelle();
  sekmeAc('oge');
  if (durum.taslakVar) bildirim(T.taslakGeri(durum.bekleyenSayisi), 'bilgi');
}

/**
 * Canlı önizleme köprüsü: site isterse { tip: 'cms-icerik', dosyalar } mesajını dinleyip
 * kendini taslak içerikle yeniden çizer (bkz. docs/ENTEGRASYON.md). Dinlemeyen sitelerde etkisizdir.
 */
function taslagiGonder() {
  try {
    if (!durum.bekleyenSayisi) return;
    const dosyalar = Object.fromEntries(durum.kirliDosyalar.filter((k) => durum.calisma[k] !== undefined).map((k) => [k, durum.calisma[k]]));
    iframe.contentWindow?.postMessage({ tip: 'cms-icerik', dosyalar }, location.origin);
  } catch { /* başka kökene geçilmiş */ }
}

const baglam: P.Baglam = {
  sayfaYolu: () => { try { const l = iframe.contentWindow!.location; return (l.pathname || '/') + l.hash; } catch { return '/'; } },
  git: (yol) => { secici.sec(null); iframe.src = yol; },
  panelAc: (ad) => sekmeAc(ad),
  yayinla: (m) => yayinla(m),
};

const sekmeler = (): [string, string][] => [['oge', T.oge], ...AYAR.paneller!.map((p): [string, string] => [p.ad, p.baslik]), ['dosyalar', T.dosyalar], ['degisiklikler', T.degisiklikler]];

function sekmeAc(ad: string) {
  sekme = ad;
  $('#sekmeler').replaceChildren(...sekmeler().map(([k, a]) =>
    h('button', { type: 'button', class: k === ad ? 'aktif' : '', 'aria-pressed': k === ad, 'data-sekme': k, on: { click: () => sekmeAc(k) } },
      a, k === 'degisiklikler' && durum.bekleyenSayisi ? h('span', { class: 'sayi' }, String(durum.bekleyenSayisi)) : '')));
  ciz();
}

function ciz() {
  const p = $('#panel');
  const panel = AYAR.paneller!.find((x) => x.ad === sekme);
  const icerik =
    sekme === 'oge' ? P.ogePaneli(sonSecim, baglam)
    : panel ? P.semaPaneli(panel, baglam)
    : sekme === 'dosyalar' ? P.dosyalarPaneli()
    : P.degisikliklerPaneli(baglam);
  p.replaceChildren(icerik);
  p.scrollTop = 0;
}

function rozetGuncelle() {
  const n = durum.bekleyenSayisi;
  $('#bekleyen').textContent = n ? T.degisiklikN(n) : T.degisiklikYok;
  $<HTMLButtonElement>('#yayinla').disabled = !n;
  const s = document.querySelector('#sekmeler button[data-sekme="degisiklikler"]');
  if (s) { s.querySelector('.sayi')?.remove(); if (n) s.append(h('span', { class: 'sayi' }, String(n))); }
}

function sayfaSeciciGuncelle() {
  const sel = $<HTMLSelectElement>('#sayfa-sec');
  const su = baglam.sayfaYolu();
  const tum = AYAR.sayfalar!.map((s) => [s.yol, s.ad]);
  const esit = (a: string, b: string) => a.replace(/#\/?$/, '') === b.replace(/#\/?$/, '');
  if (!tum.some(([y]) => esit(y, su))) tum.push([su, su]);
  sel.replaceChildren(...tum.map(([y, a]) => h('option', { value: y, selected: esit(y, su) }, a)));
}

function ustCubuk() {
  $<HTMLSelectElement>('#sayfa-sec').onchange = (e) => baglam.git((e.target as HTMLSelectElement).value);
  const mod = $<HTMLButtonElement>('#mod');
  let secMod = true;
  mod.onclick = () => {
    secMod = !secMod; secici.modAyarla(secMod);
    mod.textContent = secMod ? T.sec : T.gezin;
    mod.classList.toggle('aktif', secMod);
    mod.title = secMod ? T.secIpucu : T.gezinIpucu;
  };
  document.querySelectorAll<HTMLButtonElement>('[data-cihaz]').forEach((b) => (b.onclick = () => {
    $('#cerceve').dataset.cihaz = b.dataset.cihaz!;
    document.querySelectorAll('[data-cihaz]').forEach((x) => x.classList.toggle('aktif', x === b));
  }));
  $('#yenile').onclick = () => { const y = baglam.sayfaYolu(); const [p, hs = ''] = y.split('#'); iframe.src = `${p}?v=${Date.now()}${hs ? '#' + hs : ''}`; };
  $('#siteyi-ac').onclick = () => window.open((yerelMi() ? '' : AYAR.site) + baglam.sayfaYolu(), '_blank', 'noopener');
  $('#bekleyen').onclick = () => sekmeAc('degisiklikler');
  $('#yayinla').onclick = () => sekmeAc('degisiklikler');
  $('#cikis').hidden = yerelMi();
  $('#cikis').onclick = () => { if (!durum.bekleyenSayisi || confirm(T.cikisOnay)) cikis(); };
  $('#kim').textContent = eposta;
}

// ---------------- Yayın ----------------
let yayinda = false;
async function yayinla(mesaj: string) {
  if (yayinda || !durum.bekleyenSayisi) return;
  yayinda = true;
  const durumYaz = (m: string, tur = '') => { const e = $('#yayin-durumu'); e.textContent = m; e.className = `yayin-durumu ${tur}`; e.hidden = !m; };
  try {
    durumYaz(T.kontrol, 'calisiyor');
    const cakisan = await durum.cakismaVarMi();
    if (cakisan.length) { durumYaz(''); bildirim(T.cakisma(cakisan.join(', ')), 'hata'); return; }
    const ozet = durum.degisiklikler.slice(0, 6).map((d) => `- ${d.etiket}`).join('\n') + (durum.degisiklikler.length > 6 ? `\n- … (+${durum.degisiklikler.length - 6})` : '');
    durumYaz(T.kaydediliyor, 'calisiyor');
    const sha = await arka.commit(`CMS: ${mesaj || 'content updated'}\n\n${ozet}`, durum.paket());
    await durum.yukle(arka);
    sekmeAc(sekme === 'degisiklikler' ? 'oge' : sekme);
    if (yerelMi() || AYAR.yayinTakibi === false) {
      durumYaz(T.kaydedildi, 'iyi'); bildirim(T.kaydedildi, 'ok');
      iframe.src = baglam.sayfaYolu();
      setTimeout(() => durumYaz(''), 6000);
      return;
    }
    durumYaz(T.yayinlaniyor, 'calisiyor');
    bildirim(T.kaydedildiGunc, 'ok');
    const bas = Date.now();
    while (Date.now() - bas < 8 * 60e3) {
      await new Promise((r) => setTimeout(r, 6000));
      const r = await arka.yayinDurumu(sha).catch(() => null);
      if (r?.status === 'completed') {
        if (r.conclusion === 'success') {
          durumYaz(T.yayinda, 'iyi');
          bildirim(T.yayindaBildirim, 'ok');
          baglam.git(baglam.sayfaYolu());
          setTimeout(() => durumYaz(''), 8000);
        } else {
          durumYaz(T.yayinHatasi, 'hata');
          bildirim(T.yayinHatasiMetin, 'hata');
        }
        return;
      }
    }
    durumYaz(T.uzunSuruyor, 'uyari');
  } catch (e) {
    durumYaz(T.hata, 'hata');
    if (e instanceof SunucuHata && e.durum === 401) { bildirim(T.oturumBitti, 'hata'); setTimeout(cikis, 2500); return; }
    bildirim(`${T.yayinlanamadi}: ${(e as Error).message}`, 'hata');
  } finally { yayinda = false; }
}

// Bağlantı, panel açıkken aynı sekmede açılırsa da girişi yap
window.addEventListener('hashchange', () => { if (/giris=/.test(location.hash)) location.reload(); });
basla().catch((e) => girisFormu((e as Error).message));
