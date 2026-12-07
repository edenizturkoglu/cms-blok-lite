// Örnek tek sayfa uygulaması: içerik /content/*.json dosyalarından çalışma anında okunur,
// hash rotalarıyla (#/, #/yazilar, #/yazilar/<slug>) çizilir.
// data-cms* öznitelikleri CMS BLOK lite'a hangi öğenin hangi JSON alanı olduğunu söyler.
const DOSYALAR = ['site', 'yazilar', 'katalog'];
const veri = {};
const app = document.getElementById('app');

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cms = (alan, tur = 'text') => `data-cms="${alan}" data-cms-tur="${tur}"`;

function ust(s) {
  return `<header class="ust"><a href="#/" class="logo" ${cms('site:ad')}>${esc(s.ad)}</a>
    <nav><a href="#/">Ana sayfa</a><a href="#/yazilar">Yazılar</a></nav></header>`;
}

function anaSayfa(s, k) {
  return `
  <section class="kapak">
    <div>
      <h1 ${cms('site:sloganHtml', 'html')}>${s.sloganHtml}</h1>
      <p class="giris" ${cms('site:giris')}>${esc(s.giris)}</p>
      <a class="dugme" href="${esc(s.dugme.link)}" ${cms('site:dugme', 'link')}>${esc(s.dugme.metin)}</a>
    </div>
    <img src="${esc(s.kapak.src)}" alt="${esc(s.kapak.alt)}" ${cms('site:kapak', 'image')} />
  </section>
  <section class="blok">
    <h2 ${cms('site:hakkinda.baslik')}>${esc(s.hakkinda.baslik)}</h2>
    <div data-cms-liste="site:hakkinda.paragraflar">
      ${s.hakkinda.paragraflar.map((p, i) => `<p data-cms-oge="${i}" ${cms(`site:hakkinda.paragraflar.${i}`)}>${esc(p)}</p>`).join('')}
    </div>
  </section>
  <section class="blok">
    <h2>Otomatik liste</h2>
    <ul class="katalog">${k.ogeler.map((o, i) => `<li ${cms(`katalog:ogeler.${i}.baslik`)}>${esc(o.baslik)}</li>`).join('')}</ul>
  </section>`;
}

function yazilar(y) {
  return `<section class="blok" data-cms-panel="yazilar"><h1>Yazılar</h1>
    <div class="kartlar" data-cms-liste="yazilar:">
      ${y.map((a, i) => `<a class="kart" data-cms-oge="${i}" href="#/yazilar/${encodeURIComponent(a.slug)}">
        <small>${esc(a.kategori)} · ${esc(a.tarih)} · ${esc(a.okuma)}</small>
        <h2 ${cms(`yazilar:${i}.baslik`)}>${esc(a.baslik)}</h2>
        <p ${cms(`yazilar:${i}.ozet`)}>${esc(a.ozet)}</p></a>`).join('')}
    </div></section>`;
}

function yazi(y, slug) {
  const i = y.findIndex((a) => a.slug === slug);
  if (i < 0) return `<section class="blok"><h1>Bulunamadı</h1><a href="#/yazilar">← Yazılar</a></section>`;
  const a = y[i];
  return `<article class="blok yazi"><a href="#/yazilar">← Yazılar</a>
    <h1 ${cms(`yazilar:${i}.baslik`)}>${esc(a.baslik)}</h1>
    <p class="giris" ${cms(`yazilar:${i}.ozet`)}>${esc(a.ozet)}</p>
    ${a.bolumler.map((b, j) => `
      ${b.baslik ? `<h2 ${cms(`yazilar:${i}.bolumler.${j}.baslik`)}>${esc(b.baslik)}</h2>` : ''}
      ${b.paragraflar.map((p, n) => `<p ${cms(`yazilar:${i}.bolumler.${j}.paragraflar.${n}`)}>${esc(p)}</p>`).join('')}`).join('')}
  </article>`;
}

function alt(s) {
  return `<footer class="alt">
    <div data-cms-liste="site:baglantilar">${s.baglantilar.map((b, i) => `<a data-cms-oge="${i}" href="${esc(b.link)}" target="_blank" rel="noopener" ${cms(`site:baglantilar.${i}`, 'link')}>${esc(b.metin)}</a>`).join('')}</div>
    <p><span ${cms('site:iletisim.eposta')}>${esc(s.iletisim.eposta)}</span> · <span ${cms('site:iletisim.konum')}>${esc(s.iletisim.konum)}</span></p>
  </footer>`;
}

function ciz() {
  const rota = location.hash.replace(/^#\/?/, '').split('/');
  const s = veri.site;
  document.title = s.ad;
  const govde = rota[0] === 'yazilar' ? (rota[1] ? yazi(veri.yazilar, decodeURIComponent(rota[1])) : yazilar(veri.yazilar)) : anaSayfa(s, veri.katalog);
  app.innerHTML = ust(s) + `<main>${govde}</main>` + alt(s);
}

// CMS önizlemesi: panel, yayınlanmamış içeriği bu mesajla gönderir; site kendini onunla yeniden çizer.
window.addEventListener('message', (e) => {
  if (e.origin !== location.origin || e.data?.tip !== 'cms-icerik') return;
  Object.assign(veri, e.data.dosyalar);
  ciz();
});
window.addEventListener('hashchange', ciz);

await Promise.all(DOSYALAR.map(async (d) => { veri[d] = await (await fetch(`/content/${d}.json`, { cache: 'no-store' })).json(); }));
ciz();
if (window.parent !== window) window.parent.postMessage({ tip: 'cms-hazir' }, location.origin);
