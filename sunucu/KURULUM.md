# Giriş sunucusu: kurulum (bir kez, ~10 dk)

Panele yalnızca yetkili e-postalar girer. Kişi e-postasını yazar, gelen bağlantıya tıklar ve içeri girer. Kimsenin GitHub hesabı olması gerekmez.

Bunu küçük bir Google Apps Script uygulaması yapar. Ücretsizdir ve senin Google hesabında çalışır:
- giriş bağlantısını senin Gmail'inden gönderir,
- GitHub anahtarını saklar ve panelin kaydetme isteklerini iletir; anahtar tarayıcıya ya da depoya hiç girmez.

> Önce kurulum yapmadan denemek istersen: `npm run dev` (yerel mod, bkz. README).

## 1. GitHub anahtarı

GitHub → Settings → Developer settings → Personal access tokens → **Fine-grained tokens** → Generate new token
- Token name: `cms`
- Expiration: 1 yıl
- Repository access: **Only select repositories** → sitenin deposu
- Permissions → Repository: **Contents: Read and write**, **Actions: Read** (Metadata kendiliğinden gelir)
- Generate → `github_pat_...` ile başlayan anahtarı kopyala. Bu anahtarı kimseyle paylaşma, sohbete ya da depoya yapıştırma.

## 2. Apps Script projesi

1. https://script.google.com → **Yeni proje**. Adını sen koy (ör. `Site CMS`).
2. `Kod.gs` içindekileri sil, bu klasördeki `Kod.gs` dosyasının tamamını yapıştır ve kaydet.
3. Sol menü ⚙️ **Proje Ayarları** → en altta **Komut dosyası özellikleri** → Özellik ekle:

| Özellik | Değer | Örnek |
|---|---|---|
| `GITHUB_TOKEN` | 1. adımdaki anahtar | `github_pat_…` |
| `GITHUB_DEPO` | sahip/depo | `kullanici/benim-sitem` |
| `GITHUB_DAL` | yayın dalı (boşsa `main`) | `main` |
| `YETKILILER` | virgülle ayrılmış e-postalar | `ben@gmail.com,ortak@gmail.com` |
| `SITE` | canlı site adresi | `https://benimsitem.com` |
| `AD` | e-postada görünen ad | `Benim Sitem` |
| `DIL` | e-posta dili: `tr` ya da `en` | `tr` |
| `YAZILABILIR` | önerilir: panelin yazabileceği yol önekleri | `public/content/,public/uploads/` |
| `PANEL_YOLU` | panel başka yoldaysa | `/admin/` |

`GIZLI` özelliğini ekleme; ilk çalışmada kendiliğinden oluşur.

`YAZILABILIR` verirsen, oturum çalınsa bile panel bu klasörlerin dışındaki dosyalara (kod, iş akışları) dokunamaz. Değeri `cms.config.json` içindeki `icerikKlasoru` ve yükleme klasörüyle aynı tut.

## 3. İzinleri ver ve dene

1. Editörde üstteki işlev listesinden **kurulumuDene**'yi seç → **Çalıştır**.
2. Google izin ister (e-posta gönderme, dış bağlantı). "Bu uygulama doğrulanmadı" uyarısı çıkarsa: **Gelişmiş → (proje adı)'na git → İzin ver**. Uygulama senin olduğu için bu uyarı çıkar.
3. Yürütme günlüğünde şunlar görünmeli:
   - `Depo: kullanici/benim-sitem · dal: main`
   - `GitHub: 200 yazma izni: true`

`GitHub: 401` ya da `404` görürsen ya anahtar yanlıştır ya da depo seçilmemiştir.

## 4. Web uygulaması olarak yayınla

**Dağıt → Yeni dağıtım** → tür ⚙️ **Web uygulaması**
- Yürüten: **Ben**
- Erişimi olan: **Herkes** ("Google hesabı olan herkes" değil, düz "Herkes")
- Dağıt → **Web uygulaması URL'si**ni kopyala (`https://script.google.com/macros/s/.../exec`).

Bu adresi sitendeki `admin/cms.config.json` dosyasında `"sunucu"` alanına yaz. Adres gizli değildir; anahtar sunucuda durur.

## Sonra

- **Kişi eklemek ya da çıkarmak:** `YETKILILER` değerini düzenle. Çıkarılan kişinin açık oturumu da hemen kapanır. Yeniden dağıtım gerekmez.
- **Herkesin oturumunu kapatmak:** `GIZLI` özelliğini sil.
- **Anahtarın süresi dolunca:** 1. adımı tekrarla, `GITHUB_TOKEN` değerini değiştir.
- **Kod.gs değişirse:** kodu yapıştır → Dağıt → **Dağıtımları yönet** → kalem → Sürüm: **Yeni sürüm** → Dağıt. Adres aynı kalır. (Yeni dağıtım açarsan adres değişir.)
- Bağlantı 15 dakika geçerlidir ve tek kullanımlıktır; oturum 7 gün sürer. Aynı adrese 60 saniyede en fazla bir bağlantı gider. Listede olmayan adrese e-posta gitmez ve ekranda bir fark gösterilmez.
- Kişisel Gmail hesabının günlük gönderim sınırı (~100) bu kullanım için yeter.

## Güvenlik notları

- Sunucu GitHub'a yalnızca tek depo ve tek dal için şu istekleri iletir: içerik okuma, commit oluşturma ve dalı ileri alma (zorlamasız). Silme, ayar ve erişim değiştirme yolları kapalıdır.
- Commit yazarı oturumdaki e-posta adresidir; kimin neyi değiştirdiği git geçmişinde görünür.
- Yetkili listesi ve anahtar depoda değil, yalnızca Script Properties'te durur.
