const SHEET_ID = "1wtpLYneJyQFe4-o90XLFzhWs2oXaWi6vhUMq55__d6o";
const memo = new Map<string, Promise<Row[]>>();
export type Row = Record<string, string>;

// Lecture au moment du build (puis reconstruction automatique toutes les 30 min)
export function getSheet(name: string): Promise<Row[]> {
  if (!memo.has(name)) {
    memo.set(name, (async () => {
      for (let i = 0; i < 3; i++) {
        try {
          const r = await fetch(`https://opensheet.elk.sh/${SHEET_ID}/${name}`);
          if (r.status >= 400 && r.status < 500 && r.status !== 429) { console.warn(`[sheets] ${name} introuvable (HTTP ${r.status})`); return []; }
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          const d = await r.json();
          return Array.isArray(d) ? d : [];
        } catch (e) {
          if (i < 2) { await new Promise(res => setTimeout(res, 2000)); continue; }
          // Sur GitHub Actions (CI) : on fait échouer le build => le site en ligne reste l'ancienne version, intacte
          if (process.env.CI) throw new Error(`[sheets] ${name} indisponible : ${(e as Error).message}`);
          console.warn(`[sheets] ${name} indisponible :`, (e as Error).message);
          return [];
        }
      }
      return [];
    })());
  }
  return memo.get(name)!;
}

export function parseDate(s?: string): Date | null {
  if (!s) return null;
  const t = s.trim();
  if (t.includes("/")) {
    const [d, m, y] = t.split("/").map(Number);
    const date = new Date(y, m - 1, d);
    return isNaN(+date) ? null : date;
  }
  const date = new Date(t);
  return isNaN(+date) ? null : date;
}

export function teamStats(results: Row[], team: string) {
  let wins = 0, losses = 0;
  for (const r of results) {
    const l = (r.equipe || "").trim(), a = (r.adversaire || "").trim();
    if (!r.score || (l !== team && a !== team)) continue;
    const p = r.score.replace(/[−–—]/g, "-").replace(/[/:]/g, "-").replace(/\s+/g, "").split("-").map(Number);
    if (p.length !== 2 || p.some(isNaN)) continue;
    const [us, them] = l === team ? p : [p[1], p[0]];
    if (us > them) wins++; else if (us < them) losses++;
  }
  const played = wins + losses;
  return { wins, losses, played, rate: played ? Math.round((wins / played) * 100) : 0 };
}
