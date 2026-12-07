// Yan paneller: Öğe (önizlemede tıkla-düzenle), ayardan gelen şema panelleri, Dosyalar (ham JSON), Değişiklikler.
import { durum } from './durum';
import { h, alan, onay, secim, dugme, gorselAlani, liste, bildirim } from './ui';
import { Secim, turAdi, panelAdi, alanEtiketi, onizle, listeIslem } from './secici';
import { ayir, kopya, slugla, temizHtml } from './yol';
import { AYAR, yerelMi, type Alan, type Panel } from './ayar';
import { T } from './dil';

export type Baglam = {
  sayfaYolu: () => string;
  git: (yol: string) => void;
  panelAc: (ad: string) => void;
  yayinla: (mesaj: string) => void;
};

const baslik = (b: string, alt?: string) => h('div', { class: 'p-bas' }, h('h2', {}, b), alt ? h('p', {}, alt) : null);
const kutu = (...c: (Node | string | null | false)[]) => h('section', { class: 'kutu' }, ...c);
const not = (m: string) => h('p', { class: 'not' }, m);
const birlestir = (a: string, b: string | number) => (a ? `${a}.${b}` : String(b));

// ===================== Öğe =====================
export function ogePaneli(s: Secim | null, b: Baglam) {
  if (!s) return h('div', {},
    baslik(T.oge, T.ogeBos),
    kutu(
      h('ul', { class: 'aciklama' },
        h('li', {}, h('b', {}, T.ipucuMavi), T.ipucuMaviM),
        h('li', {}, h('b', {}, T.ipucuGorsel), T.ipucuGorselM),
        h('li', {}, h('b', {}, T.ipucuListe), T.ipucuListeM),
        h('li', {}, h('b', {}, T.ipucuGezin), T.ipucuGezinM),
      )));
  const govde = h('div', {});
  if (s.alan) {
    const { dosya, yol } = ayir(s.alan);
    if (!durum.duzenlenebilir(dosya)) return h('div', {}, baslik(turAdi(s.tur), alanEtiketi(s.alan)), kutu(not(T.duzenlenemez)));
    const deger = durum.al(dosya, yol);
    const kaydet = (v: unknown) => { durum.ayarla(dosya, yol, v, alanEtiketi(s.alan!)); onizle(s.alan!, v); };
    govde.append(baslik(turAdi(s.tur) || T.alan, alanEtiketi(s.alan)));
    if (s.tur === 'image') govde.append(kutu(gorselAlani(deger, kaydet)));
    else if (s.tur === 'link') {
      let v = { ...(deger ?? { metin: '', link: '' }) };
      govde.append(kutu(
        alan(T.yazi, v.metin, (x) => { v = { ...v, metin: x }; kaydet(v); }),
        alan(T.baglanti, v.link, (x) => { v = { ...v, link: x }; kaydet(v); }, { tur: 'url', ipucu: T.baglantiIpucu }),
      ));
    } else if (s.tur === 'html') {
      govde.append(kutu(alan(T.icerik, deger, (x) => kaydet(temizHtml(x)), { tur: 'textarea', ipucu: T.htmlIpucu })));
    } else if (s.tur === 'number') {
      govde.append(kutu(alan(T.deger, deger, (x) => { const n = Number(x); kaydet(Number.isFinite(n) && x !== '' ? n : x); }, { tur: 'number' })));
    } else {
      govde.append(kutu(alan(T.metin, deger, (x) => kaydet(x), { tur: String(deger ?? '').length > 60 ? 'textarea' : 'text', ipucu: T.metinIpucu })));
    }
    // Önizlemede yerinde yazılınca paneldeki kutu da güncellensin
    const g = govde.querySelector<HTMLInputElement | HTMLTextAreaElement>('.kutu input:not([type=file]), .kutu textarea');
    const dinle = (e: Event) => {
      const { alan: a, deger: v } = (e as CustomEvent).detail;
      if (!govde.isConnected) { window.removeEventListener('cms-yerinde', dinle); return; }
      if (a === s.alan && g && document.activeElement !== g) g.value = String(v ?? '');
    };
    if (g && s.tur !== 'image' && s.tur !== 'link') window.addEventListener('cms-yerinde', dinle);
  } else {
    govde.append(baslik(s.panel ? T.bolumu(panelAdi(s.panel)) : T.listeOgesi));
  }
  if (s.baglanti) {
    const { dosya, yol } = ayir(s.baglanti);
    govde.append(kutu(alan(T.kartBaglantisi, durum.al(dosya, yol), (v) => durum.ayarla(dosya, yol, v, alanEtiketi(s.baglanti!)), { tur: 'url' })));
  }
  const panelYonetir = s.panel && s.el.closest('[data-cms-panel]')?.contains(s.ogeEl ?? s.el);
  if (s.liste && s.oge !== null && !panelYonetir) {
    govde.append(kutu(h('span', { class: 'alan-ad' }, `${alanEtiketi(s.liste)} › ${T.ogeN(s.oge + 1)}`),
      h('div', { class: 'satir' },
        dugme(T.yukari, () => listeIslem(s, 'yukari')), dugme(T.asagi, () => listeIslem(s, 'asagi')),
        dugme(T.cogalt, () => listeIslem(s, 'kopyala')), dugme(T.sil, () => listeIslem(s, 'sil'), 'tehlike'))));
  }
  if (s.panel && AYAR.paneller!.some((p) => p.ad === s.panel)) govde.append(kutu(not(T.panelYonetir(panelAdi(s.panel))),
    dugme(T.paneliAc(panelAdi(s.panel)), () => b.panelAc(s.panel!), 'ana')));
  return govde;
}

// ===================== Şema panelleri (cms.config.json → paneller) =====================
function bosDeger(a: Alan): unknown {
  switch (a.tur) {
    case 'boolean': return false;
    case 'list': case 'strings': return [];
    case 'object': return bosNesne(a.alanlar ?? []);
    case 'image': return { src: '', alt: '' };
    case 'date': return new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    case 'select': { const s = a.secenekler?.[0]; return Array.isArray(s) ? s[0] : s ?? ''; }
    default: return '';
  }
}
const bosNesne = (alanlar: Alan[]) => Object.fromEntries(alanlar.map((a) => [a.ad, bosDeger(a)]));

/**
 * Bir alanın formunu çizer. `yol` dosya içindeki tam yoldur; her değişiklik o yola kaydedilir
 * (değişiklik listesinde ayrı satır olur) ve `yerel` ile üstteki nesne/dizi güncel tutulur.
 */
function alanFormu(dosya: string, yol: string, a: Alan, deger: any, yerel: (v: any) => void, ust: () => any): Node {
  const tam = `${dosya}:${yol}`;
  const etiket = a.etiket ?? a.ad;
  const kaydet = (v: unknown) => { yerel(v); durum.ayarla(dosya, yol, v, alanEtiketi(tam)); onizle(tam, v); };
  const o = { ipucu: a.ipucu, sayac: a.sayac };
  switch (a.tur) {
    case 'textarea': return alan(etiket, deger, kaydet, { ...o, tur: 'textarea' });
    case 'html': return alan(etiket, deger, (x) => kaydet(temizHtml(x)), { ...o, tur: 'textarea', ipucu: a.ipucu ?? T.htmlIpucu });
    case 'number': return alan(etiket, deger, (x) => { const n = Number(x); kaydet(Number.isFinite(n) && x !== '' ? n : x); }, { ...o, tur: 'number' });
    case 'date': return alan(etiket, deger, kaydet, { ...o, tur: 'date' });
    case 'url': return alan(etiket, deger, kaydet, { ...o, tur: 'url' });
    case 'boolean': return onay(etiket, !!deger, kaydet, a.ipucu);
    case 'select': return secim(etiket, String(deger ?? ''), (a.secenekler ?? []).map((s) => (Array.isArray(s) ? s : [s, s])), kaydet);
    case 'image': return gorselAlani(deger, kaydet, etiket);
    case 'slug': {
      const girdi = h('input', { value: deger ?? '', on: { input: () => kaydet(girdi.value), change: () => { girdi.value = slugla(girdi.value); kaydet(girdi.value); } } });
      return h('label', { class: 'alan' }, h('span', { class: 'alan-ad' }, etiket),
        h('div', { class: 'satir slug' }, girdi, a.kaynak ? dugme(T.uret, () => { girdi.value = slugla(String(ust()?.[a.kaynak!] ?? '')); kaydet(girdi.value); }) : ''),
        h('small', {}, a.ipucu ?? T.slugIpucu));
    }
    case 'strings': {
      const dizi: string[] = Array.isArray(deger) ? [...deger] : [];
      return h('div', { class: 'alan' }, h('span', { class: 'alan-ad' }, etiket),
        liste(dizi, (x, i) => h('textarea', { rows: 3, value: x ?? '', 'aria-label': `${etiket} ${i + 1}`,
          on: { input: (e: any) => { dizi[i] = e.target.value; yerel(dizi); durum.ayarla(dosya, birlestir(yol, i), e.target.value, alanEtiketi(`${tam}.${i}`)); onizle(`${tam}.${i}`, e.target.value); } } }),
        (y) => { dizi.splice(0, dizi.length, ...y); kaydet([...dizi]); }, { yeni: () => '', ekleMetni: T.satirEkle }),
        a.ipucu ? h('small', {}, a.ipucu) : null);
    }
    case 'object': {
      const n = deger && typeof deger === 'object' ? deger : bosNesne(a.alanlar ?? []);
      return h('fieldset', { class: 'grup-alan' }, h('legend', {}, etiket), nesneFormu(dosya, yol, a.alanlar ?? [], n, yerel));
    }
    case 'list': {
      const dizi: any[] = Array.isArray(deger) ? deger.map(kopya) : [];
      return h('div', { class: 'alan' }, h('span', { class: 'alan-ad' }, etiket),
        listeFormu(dosya, yol, a, dizi, (y) => kaydet(y), yerel),
        a.ipucu ? h('small', {}, a.ipucu) : null);
    }
    default: return alan(etiket, deger, kaydet, { ...o, tur: String(deger ?? '').length > 80 ? 'textarea' : 'text' });
  }
}

function nesneFormu(dosya: string, yol: string, alanlar: Alan[], nesne: any, yerel: (v: any) => void) {
  return h('div', { class: 'alt-form' }, ...alanlar.map((a) =>
    alanFormu(dosya, birlestir(yol, a.ad), a, nesne[a.ad], (v) => { nesne[a.ad] = v; yerel(nesne); }, () => nesne)));
}

function listeFormu(dosya: string, yol: string, a: Pick<Alan, 'alanlar' | 'ogeBasligi' | 'etiket'>, dizi: any[], yapiDegisti: (y: any[]) => void, yerel: (v: any) => void = () => {}) {
  const alanlar = a.alanlar ?? [];
  return liste(dizi, (x, i) => nesneFormu(dosya, birlestir(yol, i), alanlar, x, (y) => { dizi[i] = y; yerel(dizi); }),
    (y) => { dizi.splice(0, dizi.length, ...y); yapiDegisti(dizi.map(kopya)); }, {
      baslik: (x, i) => String((a.ogeBasligi && x?.[a.ogeBasligi]) || `${a.etiket ?? T.yeniKayit} ${i + 1}`),
      yeni: () => bosNesne(alanlar), ekleMetni: T.ekle,
    });
}

export function semaPaneli(p: Panel, b: Baglam) {
  const yol = p.yol ?? '';
  const veri = durum.al(p.dosya, yol);
  const ust = h('div', {}, baslik(p.baslik, p.aciklama), p.sayfa ? h('div', { class: 'satir' }, dugme(T.sayfayiAc, () => b.git(p.sayfa!))) : '');
  if (durum.calisma[p.dosya] === undefined) return h('div', {}, ust, kutu(not(T.dosyaYok(`${AYAR.icerikKlasoru}${p.dosya}.json`))));
  if (p.tur === 'liste') {
    const dizi: any[] = Array.isArray(veri) ? veri.map(kopya) : [];
    ust.append(listeFormu(p.dosya, yol, { alanlar: p.alanlar, ogeBasligi: p.ogeBasligi, etiket: p.baslik }, dizi,
      (y) => { durum.ayarla(p.dosya, yol, y, `${p.baslik} ${T.sira}`); }));
  } else {
    ust.append(kutu(nesneFormu(p.dosya, yol, p.alanlar, kopya(veri ?? {}), () => {})));
  }
  return ust;
}

// ===================== Dosyalar (ham JSON) =====================
let seciliDosya = '';
export function dosyalarPaneli() {
  const anahtarlar = Object.keys(durum.kaynak).sort();
  if (!seciliDosya || !anahtarlar.includes(seciliDosya)) seciliDosya = anahtarlar.find((k) => durum.duzenlenebilir(k)) ?? '';
  const alanYeri = h('div', {});
  const ciz = () => {
    const k = seciliDosya;
    if (!durum.duzenlenebilir(k)) { alanYeri.replaceChildren(not(T.duzenlenemez)); return; }
    const hata = h('p', { class: 'hata' });
    const ta = h('textarea', { class: 'json', spellcheck: false, value: JSON.stringify(durum.calisma[k], null, 2) });
    ta.addEventListener('input', () => {
      try { const v = JSON.parse(ta.value); hata.textContent = ''; durum.ayarla(k, '', v, `${k}.json`); }
      catch (e) { hata.textContent = `${T.jsonHatali}: ${(e as Error).message}`; }
    });
    alanYeri.replaceChildren(ta, hata);
  };
  ciz();
  return h('div', {}, baslik(T.dosyalar, T.dosyalarAciklama),
    kutu(secim(T.dosyalar, seciliDosya, anahtarlar.map((k) => [k, `${k}.json${durum.duzenlenebilir(k) ? '' : ' 🔒'}`]), (v) => { seciliDosya = v; ciz(); }), alanYeri));
}

// ===================== Değişiklikler =====================
const kisalt = (v: unknown) => {
  const s = typeof v === 'string' ? v.replace(/<[^>]+>/g, '') : v && typeof v === 'object' && 'src' in (v as any) ? `${T.gorsel}: ${String((v as any).src).split('/').pop()}` : JSON.stringify(v);
  return (s ?? '—').length > 70 ? s!.slice(0, 68) + '…' : s ?? '—';
};

export function degisikliklerPaneli(b: Baglam) {
  const mesaj = h('input', { placeholder: T.neDegisti, value: '' });
  return h('div', {},
    baslik(T.degisiklikler, durum.bekleyenSayisi ? T.yayinBekleyen(durum.bekleyenSayisi) : T.yayinBekleyenYok),
    durum.bekleyenSayisi ? kutu(
      h('ol', { class: 'degisiklik' }, ...durum.degisiklikler.map((d, i) => h('li', {},
        h('div', {}, h('b', {}, d.etiket), h('div', { class: 'once-sonra' }, h('del', {}, kisalt(d.once)), ' → ', h('ins', {}, kisalt(d.sonra)))),
        h('button', { type: 'button', class: 'geri', title: T.geriAl, on: { click: () => { durum.geriAl(i); b.panelAc('degisiklikler'); } } }, T.geriAl)))),
      durum.yuklemeler.length ? not(T.yeniGorselN(durum.yuklemeler.length)) : '',
      h('label', { class: 'alan' }, h('span', { class: 'alan-ad' }, T.not), mesaj),
      h('div', { class: 'satir' },
        dugme(T.yayinla, () => b.yayinla(mesaj.value.trim()), 'ana buyuk'),
        dugme(T.tumunuAt, () => { if (confirm(T.tumunuAtOnay)) { durum.tumunuAt(); location.reload(); } }, 'tehlike')),
      not(yerelMi() ? T.yerelAciklama : T.yayinlaAciklama),
    ) : '',
  );
}

export { bildirim };
