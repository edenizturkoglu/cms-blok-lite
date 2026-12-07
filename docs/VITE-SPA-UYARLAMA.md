# Uyarlama rehberi: Vite tek sayfa uygulaması + paylaşımlı hosting

Bu rehber şu tür bir site için yazıldı:
- Vite ile derlenen, `#/` rotalı bir tek sayfa uygulaması (düz TS/JS, React ya da Vue),
- metinlerin, listelerin ve yazıların JS koduna gömülü olduğu,
- bir betiğin ürettiği otomatik bir JSON dosyası (ör. video ya da ürün kataloğu) bulunan,
- FTP ile paylaşımlı bir hostinge (Hostinger, cPanel vb.) yüklenen site.

## Eksikler ve çözümleri

| # | Eksik | Çözüm | Kimde |
|---|---|---|---|
| 1 | İçerik JS koduna gömülü | Metinleri, yazıları ve ayar nesnesini `public/content/*.json` dosyalarına taşı; kod bunları `fetch` ile okusun | Site |
| 2 | Öğeler işaretsiz | Düzenlenecek öğelere `data-cms` öznitelikleri ekle | Site |
| 3 | Yayın elle yapılıyor | `ornekler/yayin-ftp.yml` ile her commit'te derleyip FTP'ye gönder | Site + hosting |
| 4 | Kod GitHub'da değilse | Depoyu GitHub'a koy; panel yalnızca GitHub deposuna yazar | Site sahibi |
| 5 | İçerik istemcide çiziliyor ve rotalar `#/` ile değişiyor | Panel DOM değişikliklerini ve hash rotalarını izler | ✅ CMS'te var |
| 6 | Yazılar iç içe yapıda (bölüm → paragraflar) | Şema panelleri: `list`, `strings`, `slug`, `date`, `select` | ✅ CMS'te var |
| 7 | Otomatik üretilen katalog | `haric` listesine eklenir; panel indirmez, kilitler | ✅ CMS'te var |
| 8 | Site İngilizce | `"dil": "en"` ile panel arayüzü İngilizce | ✅ CMS'te var |
| 9 | Yapısal değişikliklerin önizlemesi | 10 satırlık önizleme köprüsü (bkz. ENTEGRASYON.md §4) | Site |
| 10 | Panel adresi | Hostingde `/admin/` klasörü `public/admin/` olarak sitenin içinde yayınlanır | Site |

## Adım adım

### 1) İçeriği JSON'a taşı

Kodda şuna benzer bir nesne olsun:

```ts
export const SITE = { name: '…', tagline: '…', intro: '…', sections: [ { heading: '…', paragraphs: ['…'] } ] };
export const ARTICLES = [ { slug: '…', title: '…', category: '…', date: '…', readTime: '…', summary: '…', sections: [ … ] } ];
```

Bunları `public/content/site.json` ve `public/content/articles.json` olarak kaydet, kodda da çalışma anında oku:

```ts
const [site, articles] = await Promise.all(['site', 'articles'].map((d) =>
  fetch(`./content/${d}.json`, { cache: 'no-cache' }).then((r) => r.json())));
```

Çalışma anında okumak (derleme anında `import` yerine) iki şey kazandırır: panelin önizleme köprüsü basitleşir ve içerik değişikliği JS paketini değiştirmez.

### 2) Öğeleri işaretle

Şablon dizgisiyle çizen bir kodda:

```ts
const cms = (alan: string, tur = 'text') => `data-cms="${alan}" data-cms-tur="${tur}"`;

`<h1 class="page-title" ${cms(`articles:${i}.title`)}>${esc(a.title)}</h1>
 <p class="lead" ${cms(`articles:${i}.summary`)}>${esc(a.summary)}</p>
 ${a.sections.map((s, j) => `
   <h2 ${cms(`articles:${i}.sections.${j}.heading`)}>${esc(s.heading)}</h2>
   ${s.paragraphs.map((p, n) => `<p ${cms(`articles:${i}.sections.${j}.paragraphs.${n}`)}>${esc(p)}</p>`).join('')}`).join('')}`
```

Liste sayfasındaki kart kapsayıcısına `data-cms-panel="articles"` ver. Ekleme, silme ve sıralama işlemleri Yazılar panelinden yapılır.

### 3) Önizleme köprüsü

`docs/ENTEGRASYON.md` §4'teki kodu ekle: `cms-icerik` mesajı gelince içeriği güncelleyip mevcut rotayı yeniden çiz, ilk çizimden sonra `cms-hazir` gönder.

### 4) Paneli koy

```bash
# CMS BLOK lite klasöründe
npm install && npm run build
mkdir -p ../site/public/admin && cp -R dist/* ../site/public/admin/
cp ornekler/cms.config.spa.json ../site/public/admin/cms.config.json   # sonra düzenle
```

Vite, `public/` klasörünü olduğu gibi `dist/`'e kopyalar; panel `https://site/admin/` adresinde açılır. Geliştirme sunucusunda adres `http://localhost:5173/admin/index.html` olur.

### 5) Kurulumsuz dene

Sitenin klasörü yanındayken CMS BLOK lite klasöründe:

```bash
CMS_KLASOR=../site CMS_ONIZLEME=http://localhost:5173 npm run dev
```

Önce sitenin kendi geliştirme sunucusunu (`npm run dev`, 5173) aç. Sonra http://localhost:5199/admin/ adresine git. Panel yerel modda açılır ve "Yayınla" dosyaları doğrudan sitenin klasörüne yazar; `git diff` ile ne değiştiğini görürsün.

### 6) Giriş sunucusu ve yayın

1. `sunucu/KURULUM.md`: `YAZILABILIR` özelliğine `public/content/,public/uploads/` yaz.
2. `ornekler/yayin-ftp.yml` dosyasını `.github/workflows/yayin.yml` olarak koy ve FTP gizli değerlerini (secrets) ekle.
3. Otomatik katalog bir zamanlanmış iş akışıyla üretiliyorsa aynı depoda kalabilir. Panel yalnızca değişen dosyaları yazar ve çakışmayı denetler.

## Hosting notları

- Hostinger'ın "Git ile dağıtım" özelliği depoyu derlemeden kopyalar; Vite için derlenmiş `dist/` gerekir. Bu yüzden önerilen yol GitHub Actions + FTP'dir.
- FTP kullanıcısını yalnızca site klasörüne erişecek şekilde oluştur.
- `/admin/` arama motorlarına kapalıdır (`noindex`). İstersen `robots.txt` dosyasına `Disallow: /admin/` de ekleyebilirsin.
