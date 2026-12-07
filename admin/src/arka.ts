// Depo arka ucu: içeriği okuyup tek commit'te yazar.
//  - GitHubArka: istekler Apps Script sunucusu üzerinden GitHub'a gider; GitHub anahtarı tarayıcıya hiç gelmez.
//  - YerelArka: "npm run dev" ile deneme; dosyaları doğrudan bu bilgisayardaki örnek klasöre yazar.
import { AYAR } from './ayar';
import { T } from './dil';

export type DepoDosyasi = { yol: string; sha: string };
export type YazilacakDosya = { yol: string; metin?: string; base64?: string; sil?: boolean };
export type YayinKosusu = { status: string; conclusion: string | null; html_url: string } | null;

export interface Arka {
  son(): Promise<{ commit: string; dosyalar: DepoDosyasi[] }>;
  metin(d: DepoDosyasi): Promise<string>;
  commit(mesaj: string, dosyalar: YazilacakDosya[]): Promise<string>;
  yayinDurumu(sha: string): Promise<YayinKosusu>;
}

export class SunucuHata extends Error { constructor(public durum: number, m: string) { super(m); } }

/** Apps Script basit (text/plain) POST kabul eder; yanıt { durum, ... } biçimindedir */
export async function sunucu<T = any>(islem: string, veri: Record<string, unknown> = {}): Promise<T & { durum: number; hata?: string }> {
  if (!AYAR.sunucu) throw new SunucuHata(503, T.sunucuYok);
  let r: Response;
  try {
    r = await fetch(AYAR.sunucu, { method: 'POST', body: JSON.stringify({ islem, ...veri }), redirect: 'follow' });
  } catch {
    throw new SunucuHata(0, T.sunucuyaUlasilamadi);
  }
  const j = await r.json().catch(() => null);
  if (!j) throw new SunucuHata(r.status || 500, T.anlasilirYanitYok);
  return j;
}

export class GitHubArka implements Arka {
  constructor(private oturum: string) {}
  private get dal() { return AYAR.depo.dal!; }

  async istek<T = any>(yol: string, secenek: { method?: string; body?: unknown } = {}): Promise<T> {
    const j = await sunucu<{ gdurum?: number; veri?: any }>('github', { oturum: this.oturum, yontem: secenek.method ?? 'GET', yol, govde: secenek.body });
    if (j.durum !== 200) throw new SunucuHata(j.durum, j.hata ?? 'Sunucu hatası');
    if ((j.gdurum ?? 500) >= 300) throw new SunucuHata(j.gdurum ?? 500, j.veri?.message ?? 'GitHub hatası');
    return j.veri as T;
  }

  private async uc() {
    const ref = await this.istek<{ object: { sha: string } }>(`/git/ref/heads/${this.dal}`);
    const c = await this.istek<{ tree: { sha: string } }>(`/git/commits/${ref.object.sha}`);
    return { commit: ref.object.sha, agac: c.tree.sha };
  }

  async son() {
    const u = await this.uc();
    const t = await this.istek<{ tree: { path: string; sha: string; type: string }[] }>(`/git/trees/${u.agac}?recursive=1`);
    return { commit: u.commit, dosyalar: t.tree.filter((x) => x.type === 'blob').map((x) => ({ yol: x.path, sha: x.sha })) };
  }

  async metin(d: DepoDosyasi) {
    const b = await this.istek<{ content: string }>(`/git/blobs/${d.sha}`);
    const bayt = Uint8Array.from(atob(b.content.replace(/\n/g, '')), (c) => c.charCodeAt(0));
    return new TextDecoder().decode(bayt);
  }

  /** Dosyaları tek commit'te yazar (sil: true → dosyayı kaldırır). Commit yazarı, giriş yapan kişinin e-postasıdır (sunucu ekler). */
  async commit(mesaj: string, dosyalar: YazilacakDosya[]) {
    const son = await this.uc();
    const agac: { path: string; mode: '100644'; type: 'blob'; sha: string | null }[] = [];
    for (const d of dosyalar) {
      if (d.sil) { agac.push({ path: d.yol, mode: '100644', type: 'blob', sha: null }); continue; }
      const blob = await this.istek<{ sha: string }>('/git/blobs', { method: 'POST',
        body: d.base64 !== undefined ? { content: d.base64, encoding: 'base64' } : { content: d.metin, encoding: 'utf-8' } });
      agac.push({ path: d.yol, mode: '100644', type: 'blob', sha: blob.sha });
    }
    const yeniAgac = await this.istek<{ sha: string }>('/git/trees', { method: 'POST', body: { base_tree: son.agac, tree: agac } });
    const c = await this.istek<{ sha: string }>('/git/commits', { method: 'POST', body: { message: mesaj, tree: yeniAgac.sha, parents: [son.commit] } });
    await this.istek(`/git/refs/heads/${this.dal}`, { method: 'PATCH', body: { sha: c.sha, force: false } });
    return c.sha;
  }

  async yayinDurumu(sha: string) {
    const r = await this.istek<{ workflow_runs: NonNullable<YayinKosusu>[] }>(`/actions/runs?head_sha=${sha}&per_page=1`);
    return r.workflow_runs[0] ?? null;
  }
}

/** Geliştirme sunucusundaki /__cms uçları (vite.config.ts). Yalnızca yerel deneme içindir. */
export class YerelArka implements Arka {
  private async j<T>(yol: string, govde?: unknown): Promise<T> {
    const r = await fetch(`/__cms/${yol}`, govde ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(govde) } : {});
    if (!r.ok) throw new SunucuHata(r.status, await r.text());
    return r.json();
  }
  son() { return this.j<{ commit: string; dosyalar: DepoDosyasi[] }>('agac'); }
  async metin(d: DepoDosyasi) { return (await this.j<{ metin: string }>(`dosya?yol=${encodeURIComponent(d.yol)}`)).metin; }
  async commit(mesaj: string, dosyalar: YazilacakDosya[]) { return (await this.j<{ sha: string }>('commit', { mesaj, dosyalar })).sha; }
  async yayinDurumu() { return { status: 'completed', conclusion: 'success', html_url: '' }; }
}
