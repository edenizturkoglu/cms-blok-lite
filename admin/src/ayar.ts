// Site ayarı: panelin yanındaki cms.config.json dosyasından çalışma anında okunur.
// Böylece aynı derlenmiş panel her sitede kullanılır; siteye özel her şey bu dosyadadır.

export type AlanTuru = 'text' | 'textarea' | 'html' | 'number' | 'date' | 'url' | 'boolean' | 'select' | 'image' | 'slug' | 'strings' | 'list' | 'object';

export type Alan = {
  ad: string;              // JSON anahtarı
  etiket?: string;         // formda görünen ad
  tur: AlanTuru;
  ipucu?: string;
  secenekler?: (string | [string, string])[]; // select için: "değer" ya da ["değer", "görünen ad"]
  kaynak?: string;         // slug için: hangi alandan üretilecek (ör. "title")
  alanlar?: Alan[];        // list ve object için alt alanlar
  ogeBasligi?: string;     // list için: öğe başlığında gösterilecek alt alan
  sayac?: [number, number];// metin uzunluğu göstergesi: [en az, en çok]
};

export type Panel = {
  ad: string;              // iç ad (data-cms-panel ile eşleşir)
  baslik: string;          // sekmede görünen ad
  aciklama?: string;
  dosya: string;           // içerik dosyası (klasöre göre, .json'suz): "articles"
  yol?: string;            // dosya içindeki yol ("" = kök). liste için bir dizi olmalı
  tur: 'form' | 'liste';
  alanlar: Alan[];
  ogeBasligi?: string;     // liste için: öğe başlığı alanı
  sayfa?: string;          // "Sayfayı aç" düğmesi için önizleme adresi
};

export type Ayar = {
  ad: string;              // panelde görünen site adı
  dil?: 'tr' | 'en';
  site: string;            // canlı site adresi (https://…)
  sunucu: string;          // Apps Script /exec adresi; "yerel" = bu bilgisayarda deneme modu
  depo: { sahip: string; ad: string; dal?: string };
  icerikKlasoru: string;   // depoda içerik JSON klasörü, ör. "src/content/" ya da "public/content/"
  haric?: string[];        // düzenlenmeyecek içerik dosyaları (otomatik üretilenler), ör. ["catalog"]
  statikKlasor?: string;   // site köküne kopyalanan klasör: Astro/Vite'ta "public", düz HTML'de ""
  gorselKlasorleri?: string[]; // statikKlasor'e göre: ["img", "uploads"]
  yukleme?: { klasor?: string; enUzun?: number; kalite?: number }; // yüklenen görseller
  sayfalar?: { yol: string; ad: string }[]; // önizleme sayfa listesi (hash rotaları da olur: "/#/blog")
  paneller?: Panel[];
  yayinTakibi?: boolean;   // false: GitHub Actions beklenmez (yayın başka yoldan yapılıyorsa)
  logo?: string;
  renk?: string;           // vurgu rengi
};

export let AYAR: Ayar;

export async function ayarYukle(): Promise<Ayar> {
  const r = await fetch(new URL('cms.config.json', location.href).href, { cache: 'no-store' });
  if (!r.ok) throw new Error(`cms.config.json: ${r.status}`);
  const a = (await r.json()) as Ayar;
  a.depo.dal ||= 'main';
  a.icerikKlasoru = a.icerikKlasoru.replace(/^\/+/, '').replace(/\/?$/, '/');
  a.statikKlasor = (a.statikKlasor ?? 'public').replace(/^\/+|\/+$/g, '');
  a.gorselKlasorleri ??= ['img', 'uploads'];
  a.yukleme = { klasor: 'uploads', enUzun: 1600, kalite: 0.82, ...(a.yukleme ?? {}) };
  a.sayfalar ??= [{ yol: '/', ad: 'Ana sayfa' }];
  a.paneller ??= [];
  a.haric ??= [];
  a.site = a.site.replace(/\/+$/, '');
  AYAR = a;
  return a;
}

/** Statik klasördeki dosyanın depo yolu ↔ sitedeki adresi */
export const depoYolu = (adres: string) => (AYAR.statikKlasor ? `${AYAR.statikKlasor}/` : '') + adres.replace(/^\/+/, '');
export const siteAdresi = (depo: string) => '/' + (AYAR.statikKlasor && depo.startsWith(AYAR.statikKlasor + '/') ? depo.slice(AYAR.statikKlasor.length + 1) : depo);
export const yerelMi = () => AYAR.sunucu === 'yerel';
