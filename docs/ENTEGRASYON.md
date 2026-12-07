# Siteye bağlama

CMS BLOK lite üç şey ister:

1. **İçerik JSON dosyalarında durur.** Metinler, görseller ve listeler depodaki bir klasörde, `.json` dosyalarındadır (ör. `public/content/`). Şablonlar ya da JS bu dosyaları okur; metin koda gömülmez.
2. **Sayfa öğeleri işaretlenir.** Tıklayıp düzenlenebilecek her öğede `data-cms="dosya:json.yolu"` özniteliği bulunur.
3. **Panel `/admin/` adresinde durur.** `dist/` klasörü sitenin statik klasörüne `admin/` adıyla kopyalanır, yanına da `cms.config.json` konur.

Çatı fark etmez: düz HTML, Astro, Eleventy, Hugo, Vite, React ya da Vue olabilir. Panel siteyi bir iframe'de açar ve işaretli öğeleri bulur.

## 1. İçerik dosyaları

```
public/content/
  site.json       → { "baslik": "…", "kapak": { "src": "/img/a.jpg", "alt": "…" }, "sss": [ … ] }
  yazilar.json    → [ { "baslik": "…", "slug": "…", … } ]
```

Dosya anahtarı, içerik klasörüne göre göreli yoldur ve uzantı yazılmaz: `public/content/sayfalar/hakkinda.json` dosyasının anahtarı `sayfalar/hakkinda` olur.

Otomatik üretilen dosyaları (ör. bir betiğin her gün yenilediği katalog) `haric` listesine yaz. Panel bu dosyaları indirmez ve düzenletmez.

## 2. Öznitelikler

| Öznitelik | Ne işe yarar | Örnek |
|---|---|---|
| `data-cms="dosya:yol"` | öğenin hangi JSON alanını gösterdiği | `data-cms="site:baslik"` |
| `data-cms-tur` | alan türü: `text` (varsayılan), `html`, `image`, `link`, `number` | `data-cms-tur="image"` |
| `data-cms-liste="dosya:yol"` | tekrar eden öğelerin kapsayıcısı (dizi) | `data-cms-liste="site:sss"` |
| `data-cms-oge="i"` | listedeki sırası | `data-cms-oge="0"` |
| `data-cms-link="dosya:yol"` | kart bütün olarak bağlantıysa adresin alanı | `data-cms-link="site:kartlar.0.link"` |
| `data-cms-panel="ad"` | bu bölüm bir şema panelinden yönetiliyor | `data-cms-panel="yazilar"` |

Değer biçimleri:
- `text` → `"Merhaba"`, `html` → `"Merhaba <em>dünya</em>"` (yalnızca em, strong, b, i, br, p ve a etiketleri tutulur)
- `image` → `{ "src": "/img/a.jpg", "alt": "…", "konum": "50% 20%" }` (`konum` CSS `object-position` değeridir)
- `link` → `{ "metin": "Rezervasyon", "link": "https://…" }`

Dosyanın kökündeki bir dizi için yolu boş bırak: `data-cms-liste="yazilar:"`, öğeler `data-cms="yazilar:0.baslik"`.

```html
<h1 data-cms="site:baslik">Merhaba</h1>
<img data-cms="site:kapak" data-cms-tur="image" src="/img/a.jpg" alt="…">
<a data-cms="site:dugme" data-cms-tur="link" href="/iletisim/">Yaz bize</a>
<ul data-cms-liste="site:sss">
  <li data-cms-oge="0"><b data-cms="site:sss.0.soru">…</b> <span data-cms="site:sss.0.cevap">…</span></li>
</ul>
```

Öznitelikler canlı sitede de kalabilir; ziyaretçiye etkisi yoktur.

## 3. cms.config.json

```jsonc
{
  "ad": "Benim Sitem",              // panelde görünen ad
  "dil": "tr",                      // panel dili: tr | en
  "site": "https://benimsitem.com",
  "sunucu": "https://script.google.com/macros/s/…/exec",   // sunucu/KURULUM.md
  "depo": { "sahip": "kullanici", "ad": "benim-sitem", "dal": "main" },
  "icerikKlasoru": "public/content/",
  "haric": ["katalog"],             // düzenlenmeyecek dosyalar
  "statikKlasor": "public",         // site köküne kopyalanan klasör ("" = depo kökü)
  "gorselKlasorleri": ["img", "uploads"],                 // "Siteden seç" galerisi (statikKlasor'e göre)
  "yukleme": { "klasor": "uploads", "enUzun": 1600, "kalite": 0.82 },
  "sayfalar": [ { "yol": "/", "ad": "Ana sayfa" }, { "yol": "/#/blog", "ad": "Blog" } ],
  "yayinTakibi": true,              // false: GitHub Actions beklenmez
  "logo": "/favicon.svg",
  "renk": "#F2B544",
  "paneller": [ … ]                 // aşağıda
}
```

### Şema panelleri

Listeler ve formlar için sağ panelde sekme açar. İki tür vardır:
- `"tur": "liste"`: dosyadaki (ya da `yol`daki) diziyi düzenler; ekleme, silme ve sıralama yapılabilir.
- `"tur": "form"`: bir nesnenin alanlarını düzenler.

```json
{
  "ad": "yazilar", "baslik": "Yazılar", "dosya": "yazilar", "tur": "liste",
  "ogeBasligi": "baslik", "sayfa": "/#/yazilar",
  "alanlar": [
    { "ad": "baslik", "etiket": "Başlık", "tur": "text" },
    { "ad": "slug", "etiket": "Adres", "tur": "slug", "kaynak": "baslik" },
    { "ad": "kategori", "tur": "select", "secenekler": ["Notlar", ["teknik", "Teknik"]] },
    { "ad": "tarih", "tur": "date" },
    { "ad": "ozet", "tur": "textarea", "sayac": [70, 160] },
    { "ad": "kapak", "tur": "image" },
    { "ad": "bolumler", "tur": "list", "ogeBasligi": "baslik", "alanlar": [
      { "ad": "baslik", "tur": "text" },
      { "ad": "paragraflar", "tur": "strings" }
    ] }
  ]
}
```

Alan türleri: `text`, `textarea`, `html`, `number`, `date`, `url`, `boolean`, `select`, `image`, `slug`, `strings` (metin dizisi), `list` (nesne dizisi), `object` (iç içe nesne).

Panelde olmayan her içerik dosyası **Dosyalar** sekmesinden ham JSON olarak düzenlenebilir.

## 4. Canlı önizleme (tek sayfa uygulamaları için)

Panelde bir alan değişince aynı `data-cms` yolunu taşıyan öğeler hemen güncellenir. Yeni liste öğesi gibi yapı değişikliklerinde sitenin kendini yeniden çizmesi gerekir. Panel, yayınlanmamış içeriği iframe'e şu mesajla gönderir:

```js
// Sitenin JS'ine ekle (yalnızca panelin içinde çalışır; ziyaretçiye etkisi yoktur)
window.addEventListener('message', (e) => {
  if (e.origin !== location.origin || e.data?.tip !== 'cms-icerik') return;
  Object.assign(icerik, e.data.dosyalar);   // { "yazilar": [...], "site": {...} }
  yenidenCiz();
});
// İçerik yüklenip ilk çizim bittikten sonra:
if (window.parent !== window) window.parent.postMessage({ tip: 'cms-hazir' }, location.origin);
```

React'te `setState`, Vue'da reaktif bir nesne aynı işi görür. Bu köprü olmasa da panel çalışır; yapı değişiklikleri yayından sonra görünür.

Panel, iframe'deki DOM değişikliklerini (rota değişimi, sonradan yüklenen içerik) izler. Hash rotalarındaki (`#/yazilar`) sayfa değişimini de algılar.

## 5. Yayın

Panelin "Yayınla" düğmesi değişen dosyaları tek commit'le `depo.dal` dalına yazar. Siteyi o commit'ten derleyip yayınlamak sitenin iş akışının görevidir:
- GitHub Pages: `ornekler/yayin-github-pages.yml`
- Paylaşımlı hosting (FTP): `ornekler/yayin-ftp.yml`
- Netlify, Vercel ya da Cloudflare Pages: depoyu bağla; her commit'te kendileri derler. GitHub Actions kullanılmadığı için `"yayinTakibi": false` yap.

Panel commit'ten sonra GitHub Actions koşusunu izler; "Yayında ✓" ya da hata gösterir.
