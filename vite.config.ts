// Derleme: admin/ → dist/ (göreli yollarla; sitenin /admin/ klasörüne olduğu gibi kopyalanır).
// Geliştirme (npm run dev): panel http://localhost:5199/admin/ adresinde "yerel" modda açılır;
// içerik, GitHub yerine bu bilgisayardaki bir klasöre yazılır. Varsayılan klasör ornek-site/.
//
//   CMS_KLASOR=../benim-sitem npm run dev                 → kendi sitenin klasörüyle dene
//   CMS_ONIZLEME=http://localhost:5173 npm run dev        → önizlemeyi sitenin kendi geliştirme sunucusundan al
//   CMS_AYAR=../benim-sitem/public/admin/cms.config.json  → ayar dosyası başka yerdeyse
import { defineConfig, type Plugin } from 'vite';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const KLASOR = path.resolve(process.env.CMS_KLASOR || 'ornek-site');
const ONIZLEME = process.env.CMS_ONIZLEME || '';
const ATLA = new Set(['node_modules', '.git', 'dist', '.astro', '.vite', '.DS_Store']);

function ayarYolu() {
  if (process.env.CMS_AYAR) return path.resolve(process.env.CMS_AYAR);
  for (const y of ['admin/cms.config.json', 'public/admin/cms.config.json', 'cms.config.json']) {
    const t = path.join(KLASOR, y);
    if (fs.existsSync(t)) return t;
  }
  throw new Error(`cms.config.json bulunamadı: ${KLASOR}`);
}

/** Klasör dışına çıkan yolları reddeder */
function guvenli(goreli: string) {
  const tam = path.resolve(KLASOR, goreli);
  if (!tam.startsWith(KLASOR + path.sep)) throw new Error('Geçersiz yol');
  return tam;
}

function dosyalar(kok = KLASOR, on = ''): { yol: string; sha: string }[] {
  const sonuc: { yol: string; sha: string }[] = [];
  for (const g of fs.readdirSync(kok, { withFileTypes: true })) {
    if (ATLA.has(g.name)) continue;
    const yol = on ? `${on}/${g.name}` : g.name;
    if (g.isDirectory()) sonuc.push(...dosyalar(path.join(kok, g.name), yol));
    else sonuc.push({ yol, sha: createHash('sha1').update(fs.readFileSync(path.join(kok, g.name))).digest('hex') });
  }
  return sonuc;
}

const TUR: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };

function yerelSunucu(): Plugin {
  return {
    name: 'cms-yerel',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = new URL(req.url || '/', 'http://x');
        const yanit = (kod: number, veri: unknown) => { res.statusCode = kod; res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(veri)); };
        try {
          // Ayar: depodaki dosya, sunucu "yerel" yapılarak verilir
          if (url.pathname === '/admin/cms.config.json') {
            const a = JSON.parse(fs.readFileSync(ayarYolu(), 'utf8'));
            if (!process.env.CMS_GERCEK) a.sunucu = 'yerel';
            return yanit(200, a);
          }
          if (url.pathname === '/__cms/agac') {
            const d = dosyalar();
            return yanit(200, { commit: createHash('sha1').update(d.map((x) => x.yol + x.sha).join()).digest('hex'), dosyalar: d });
          }
          if (url.pathname === '/__cms/dosya') return yanit(200, { metin: fs.readFileSync(guvenli(url.searchParams.get('yol') || ''), 'utf8') });
          if (url.pathname === '/__cms/commit' && req.method === 'POST') {
            let govde = '';
            for await (const p of req) govde += p;
            const { dosyalar: liste } = JSON.parse(govde) as { dosyalar: { yol: string; metin?: string; base64?: string; sil?: boolean }[] };
            for (const d of liste) {
              const hedef = guvenli(d.yol);
              if (d.sil) { fs.rmSync(hedef, { force: true }); continue; }
              fs.mkdirSync(path.dirname(hedef), { recursive: true });
              fs.writeFileSync(hedef, d.base64 !== undefined ? Buffer.from(d.base64, 'base64') : d.metin ?? '');
            }
            return yanit(200, { sha: createHash('sha1').update(govde).digest('hex') });
          }
          // Önizleme: /admin dışındaki her şey sitenin dosyalarından (ya da CMS_ONIZLEME sunucusundan) gelir
          if (!ONIZLEME && !url.pathname.startsWith('/admin') && !url.pathname.startsWith('/@') && !url.pathname.startsWith('/node_modules')) {
            const statik = JSON.parse(fs.readFileSync(ayarYolu(), 'utf8')).statikKlasor ?? '';
            let hedef = guvenliStatik(statik, decodeURIComponent(url.pathname));
            if (fs.existsSync(hedef) && fs.statSync(hedef).isDirectory()) hedef = path.join(hedef, 'index.html');
            if (!fs.existsSync(hedef)) { res.statusCode = 404; return res.end('Bulunamadı'); }
            res.setHeader('content-type', TUR[path.extname(hedef).toLowerCase()] ?? 'application/octet-stream');
            res.setHeader('cache-control', 'no-store');
            return res.end(fs.readFileSync(hedef));
          }
        } catch (e) {
          return yanit(500, { hata: (e as Error).message });
        }
        next();
      });
    },
  };
}

function guvenliStatik(statik: string, adres: string) {
  const kok = path.resolve(KLASOR, statik || '.');
  const tam = path.resolve(kok, '.' + adres);
  if (tam !== kok && !tam.startsWith(kok + path.sep)) throw new Error('Geçersiz yol');
  return tam;
}

export default defineConfig(({ command }) => ({
  root: 'admin',
  base: command === 'serve' ? '/admin/' : './',
  plugins: [yerelSunucu()],
  build: { outDir: '../dist', emptyOutDir: true, target: 'es2020' },
  server: {
    port: 5199,
    proxy: ONIZLEME ? { '^/(?!admin|__cms|@vite|@fs|@id|node_modules).*': { target: ONIZLEME, changeOrigin: true, ws: true } } : undefined,
  },
}));
