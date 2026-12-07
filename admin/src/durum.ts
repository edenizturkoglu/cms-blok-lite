// CMS durumu: depodan yüklenen içerik dosyaları, üzerinde çalışılan kopyalar, bekleyen değişiklikler.
import type { Arka, YazilacakDosya } from './arka';
import { AYAR, siteAdresi } from './ayar';
import { oku, yaz, kopya } from './yol';

export type Degisiklik = { dosya: string; yol: string; once: unknown; sonra: unknown; etiket: string };
export type Yukleme = { yol: string; src: string; base64: string; onizleme: string };

const GORSEL = /\.(jpe?g|png|webp|gif|avif|svg)$/i;

class Durum {
  arka!: Arka;
  tabanCommit = '';
  /** dosya anahtarı ('articles', 'pages/about') → depodaki yol ve blob sha */
  kaynak: Record<string, { yol: string; sha: string }> = {};
  orijinal: Record<string, any> = {};
  calisma: Record<string, any> = {};
  degisiklikler: Degisiklik[] = [];
  yuklemeler: Yukleme[] = [];
  yeniDosyalar = new Set<string>();
  silinenler = new Set<string>();
  /** sitedeki görsellerin adresleri (seçici için) */
  gorseller: string[] = [];
  /** Son değişiklik önizlemede yerinde yazılarak mı yapıldı (site yeniden çizilmesin) */
  yerinde = false;
  private dinleyiciler = new Set<() => void>();

  private get taslakAnahtari() { return `cms-taslak:${AYAR.depo.sahip}/${AYAR.depo.ad}`; }

  dinle(f: () => void) { this.dinleyiciler.add(f); return () => this.dinleyiciler.delete(f); }
  bildir() { this.taslakKaydet(); this.dinleyiciler.forEach((f) => f()); this.yerinde = false; }

  /** Dosya düzenlenebilir mi (haric listesinde değilse) */
  duzenlenebilir(anahtar: string) { return !AYAR.haric!.some((h) => h === anahtar || h === `${anahtar}.json`); }

  async yukle(arka: Arka) {
    this.arka = arka;
    const son = await arka.son();
    this.tabanCommit = son.commit;
    const klasorler = AYAR.gorselKlasorleri!.map((k) => (AYAR.statikKlasor ? `${AYAR.statikKlasor}/` : '') + k.replace(/^\/+|\/+$/g, '') + '/');
    this.gorseller = son.dosyalar.filter((x) => GORSEL.test(x.yol) && klasorler.some((k) => x.yol.startsWith(k))).map((x) => siteAdresi(x.yol));
    const ik = AYAR.icerikKlasoru;
    const jsonlar = son.dosyalar.filter((x) => x.yol.startsWith(ik) && x.yol.endsWith('.json'));
    this.kaynak = {}; this.orijinal = {}; this.calisma = {};
    await Promise.all(jsonlar.map(async (x) => {
      const anahtar = x.yol.slice(ik.length, -5);
      this.kaynak[anahtar] = { yol: x.yol, sha: x.sha };
      if (!this.duzenlenebilir(anahtar)) return; // otomatik üretilen büyük dosyaları indirme
      const veri = JSON.parse(await arka.metin(x));
      this.orijinal[anahtar] = veri;
      this.calisma[anahtar] = kopya(veri);
    }));
    this.degisiklikler = []; this.yuklemeler = []; this.yeniDosyalar.clear(); this.silinenler.clear();
    this.taslakYukle();
    this.bildir();
  }

  al(dosya: string, yol = '') { return oku(this.calisma[dosya], yol); }

  /** Bir alanı değiştir. Aynı alanın önceki değişikliği birleştirilir; orijinale dönerse listeden düşer. */
  ayarla(dosya: string, yol: string, deger: unknown, etiket = '') {
    if (!this.calisma[dosya] || !this.duzenlenebilir(dosya)) return;
    const once = this.yeniDosyalar.has(dosya) ? undefined : oku(this.orijinal[dosya], yol);
    if (yol) yaz(this.calisma[dosya], yol, kopya(deger)); else this.calisma[dosya] = kopya(deger);
    // Üst yolda değişiklik varsa alt yollardaki kayıtlar onun içinde kalır
    this.degisiklikler = this.degisiklikler.filter((d) => !(d.dosya === dosya && (d.yol === yol || (yol === '' || d.yol.startsWith(yol + '.')))));
    if (JSON.stringify(once) !== JSON.stringify(deger)) this.degisiklikler.push({ dosya, yol, once, sonra: kopya(deger), etiket: etiket || yol || dosya });
    this.bildir();
  }

  geriAl(i: number) {
    const d = this.degisiklikler[i];
    if (!d) return;
    if (d.yol) yaz(this.calisma[d.dosya], d.yol, kopya(oku(this.orijinal[d.dosya], d.yol)));
    else this.calisma[d.dosya] = kopya(this.orijinal[d.dosya]);
    this.degisiklikler.splice(i, 1);
    this.bildir();
  }

  tumunuAt() {
    for (const k of Object.keys(this.orijinal)) this.calisma[k] = kopya(this.orijinal[k]);
    this.degisiklikler = []; this.yuklemeler = []; this.yeniDosyalar.clear(); this.silinenler.clear();
    this.bildir();
  }

  yuklemeEkle(y: Yukleme) { this.yuklemeler.push(y); if (!this.gorseller.includes(y.src)) this.gorseller.unshift(y.src); this.bildir(); }

  get bekleyenSayisi() { return this.degisiklikler.length; }
  get kirliDosyalar() { return [...new Set(this.degisiklikler.map((d) => d.dosya))]; }

  /** Commit edilecek dosyalar */
  paket(): YazilacakDosya[] {
    const dosyalar: YazilacakDosya[] = [];
    for (const k of this.kirliDosyalar) {
      if (this.silinenler.has(k)) { dosyalar.push({ yol: this.kaynak[k].yol, sil: true }); continue; }
      dosyalar.push({ yol: this.kaynak[k]?.yol ?? `${AYAR.icerikKlasoru}${k}.json`, metin: JSON.stringify(this.calisma[k], null, 2) + '\n' });
    }
    // Yalnızca hâlâ kullanılan yüklemeler gönderilir
    const tumMetin = JSON.stringify(this.calisma);
    for (const y of this.yuklemeler) if (tumMetin.includes(y.src)) dosyalar.push({ yol: y.yol, base64: y.base64 });
    return dosyalar;
  }

  /** Değişen dosyalar biz çalışırken başka yerden değişti mi? */
  async cakismaVarMi() {
    const son = await this.arka.son();
    if (son.commit === this.tabanCommit) return [];
    return this.kirliDosyalar.filter((k) => {
      const uzak = son.dosyalar.find((x) => x.yol === (this.kaynak[k]?.yol ?? `${AYAR.icerikKlasoru}${k}.json`));
      return this.kaynak[k] ? uzak?.sha !== this.kaynak[k].sha : !!uzak;
    });
  }

  // ---- Taslak: yayınlanmamış değişiklikler tarayıcıda saklanır (sayfa yenilense de kaybolmaz) ----
  private taslakKaydet() {
    try {
      if (!this.degisiklikler.length) { localStorage.removeItem(this.taslakAnahtari); return; }
      const kirli = this.kirliDosyalar;
      localStorage.setItem(this.taslakAnahtari, JSON.stringify({
        taban: Object.fromEntries(kirli.map((k) => [k, this.kaynak[k]?.sha ?? null])),
        calisma: Object.fromEntries(kirli.filter((k) => this.calisma[k]).map((k) => [k, this.calisma[k]])),
        degisiklikler: this.degisiklikler, yuklemeler: this.yuklemeler,
      }));
    } catch { /* depolama dolu ya da kapalı: taslak tutulmaz */ }
  }

  taslakVar = false;
  private taslakYukle() {
    try {
      const t = JSON.parse(localStorage.getItem(this.taslakAnahtari) || 'null');
      if (!t) return;
      // Depodaki dosya o arada değiştiyse taslak uygulanmaz (eski sürümün üstüne yazmayalım)
      const uyumlu = Object.entries(t.taban as Record<string, string | null>).every(([k, sha]) => (this.kaynak[k]?.sha ?? null) === sha);
      if (!uyumlu) { localStorage.removeItem(this.taslakAnahtari); return; }
      Object.assign(this.calisma, t.calisma);
      this.degisiklikler = t.degisiklikler; this.yuklemeler = t.yuklemeler || [];
      this.taslakVar = this.degisiklikler.length > 0;
    } catch { /* bozuk taslak yok sayılır */ }
  }
}

export const durum = new Durum();
