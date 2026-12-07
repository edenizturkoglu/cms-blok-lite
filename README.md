# CMS BLOK lite

Statik siteler için Git tabanlı, şifresiz görsel içerik paneli.

- **Tıkla, yerinde yaz.** Panel siteni bir önizlemede açar. İşaretli yazılara tıklayıp yerinde değiştirir, görsellere tıklayıp yenisini yüklersin.
- **Şifre yok.** Yetkili kişi e-postasını yazar, gelen tek kullanımlık bağlantıyla girer. Kimsenin GitHub hesabı olması gerekmez.
- **Veritabanı yok.** İçerik deponda JSON dosyası olarak durur. "Yayınla" değişiklikleri tek commit'le yazar; siten her zamanki gibi derlenip yayınlanır.
- **Sunucu masrafı yok.** Girişi ve GitHub erişimini senin Google hesabındaki ücretsiz bir Apps Script yönetir. GitHub anahtarı tarayıcıya ya da depoya hiç girmez.
- **Çatıdan bağımsız.** Düz HTML, Astro, Eleventy, Hugo ya da Vite/React/Vue tek sayfa uygulamalarıyla çalışır; hash rotalarını ve sonradan çizilen içeriği izler.
- **Türkçe / English** arayüz.

## 1 dakikada dene (kurulum yok)

```bash
npm install
npm run dev
```

http://localhost:5199/admin/ adresini aç. Panel, `ornek-site/` klasöründeki deneme sitesini **yerel modda** açar: giriş istemez ve "Yayınla" dosyaları doğrudan o klasöre yazar.

Kendi sitenin klasörüyle denemek için:

```bash
CMS_KLASOR=../benim-sitem npm run dev                                   # düz HTML / statik klasör
CMS_KLASOR=../benim-sitem CMS_ONIZLEME=http://localhost:5173 npm run dev # sitenin kendi dev sunucusu açıkken
```

## Kendi sitene kur

1. **İçeriği JSON'a taşı ve öğeleri işaretle**: [docs/ENTEGRASYON.md](docs/ENTEGRASYON.md)
2. **Paneli derle ve sitene koy**:
   ```bash
   npm run build
   cp -R dist/* ../benim-sitem/public/admin/     # statik klasörün neyse
   ```
   Yanına `cms.config.json` koy (örnekler: `ornek-site/admin/cms.config.json`, `ornekler/cms.config.spa.json`).
3. **Giriş sunucusunu kur** (bir kez, ~10 dk): [sunucu/KURULUM.md](sunucu/KURULUM.md). Çıkan adresi `cms.config.json` → `"sunucu"` alanına yaz.
4. **Yayın akışını ekle**: GitHub Pages için `ornekler/yayin-github-pages.yml`, paylaşımlı hosting (FTP) için `ornekler/yayin-ftp.yml`.

Vite tek sayfa uygulaması + paylaşımlı hosting için adım adım rehber: [docs/VITE-SPA-UYARLAMA.md](docs/VITE-SPA-UYARLAMA.md)

## Panelde neler var

| Sekme | İş |
|---|---|
| Öğe | Önizlemede tıklanan yazı, görsel ya da bağlantı; liste öğesini çoğalt, taşı, sil |
| Şema panelleri | `cms.config.json` içinde tanımladığın listeler (yazılar, etkinlikler, ürünler…) ve formlar |
| Dosyalar | Panelde olmayan içerik dosyalarını ham JSON olarak düzenle; otomatik üretilenler kilitlidir |
| Değişiklikler | Önce/sonra listesi, tek tek geri alma, not yazıp yayınlama |

Yayınlanmamış değişiklikler tarayıcıda saklanır; sayfa kapansa da kaybolmaz. Yayından önce, düzenlenen dosyaların o arada başka yerden değişip değişmediği denetlenir.

## Klasörler

```
admin/          panelin kaynağı (TypeScript, bağımlılıksız)
sunucu/         Apps Script giriş sunucusu ve kurulum rehberi
ornek-site/     yerel deneme sitesi (hash rotalı tek sayfa uygulaması)
ornekler/       yayın iş akışları ve ayar örnekleri
docs/           entegrasyon ve uyarlama rehberleri
```

## Güvenlik

- Giriş bağlantısı 15 dakika geçerlidir ve tek kullanımlıktır; oturum 7 gün sürer. Yetkili listesinden çıkarılan kişinin oturumu hemen kapanır.
- Sunucu yalnızca tek depo ve tek dal için içerik okuma ve commit uçlarını iletir. `YAZILABILIR` ile yazılabilecek klasörler de sınırlanabilir.
- Commit yazarı, giriş yapan kişinin e-posta adresidir.

## Lisans

MIT
