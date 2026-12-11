import { AMOSTRA_MAX, limparAmostras, type Amostra } from "./analise";

/**
 * Lê uma lista colada ou um CSV (TikTok Studio, planilha sua, anotações) e devolve a amostra.
 * Não acessa o TikTok: o TikTok não tem API aberta para estudar vídeos de outras pessoas, então o que entra aqui
 * é o que você mesmo copia ou exporta. Aceita separador tab, ; | ou vírgula, com ou sem linha de cabeçalho.
 */

const SINONIMOS: Record<string, readonly string[]> = {
  titulo: ["titulo", "título", "title", "legenda", "caption", "descricao", "descrição", "description", "video title", "nome"],
  views: ["views", "visualizacoes", "visualizações", "reproducoes", "reproduções", "plays", "total views", "video views", "alcance"],
  likes: ["likes", "curtidas", "total likes", "gostei"],
  comentarios: ["comentarios", "comentários", "comments", "total comments"],
  duracao: ["duracao", "duração", "duration", "segundos", "length", "tempo"],
  data: ["data", "date", "publicado", "published", "post time", "publicacao", "publicação", "posted"],
  canal: ["canal", "autor", "author", "creator", "perfil", "conta", "channel"],
  inscritos: ["seguidores", "followers", "inscritos", "subscribers"],
};
const ORDEM_PADRAO = ["titulo", "views", "likes", "comentarios", "duracao", "data"] as const;
type Coluna = keyof typeof SINONIMOS;

const norm = (s: string) => s.trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

/** "1,2 mil", "12.5K", "3 mi", "1.234", "1234" → número. Texto sem número → undefined. */
export function lerNumero(bruto: string): number | undefined {
  const s = norm(bruto).replace(/\s+/g, " ");
  const m = s.match(/^([\d.,]+)\s*(k|mil|m|mi|milhao|milhoes|b|bi)?$/);
  if (!m) return undefined;
  let n = m[1];
  const suf = m[2];
  let v: number;
  if (/^\d{1,3}([.,]\d{3})+$/.test(n)) v = Number(n.replace(/[.,]/g, ""));
  else {
    n = n.replace(",", ".");
    if ((n.match(/\./g) ?? []).length > 1) return undefined;
    v = Number(n);
  }
  if (!Number.isFinite(v)) return undefined;
  if (suf === "k" || suf === "mil") v *= 1e3;
  else if (suf === "m" || suf === "mi" || suf === "milhao" || suf === "milhoes") v *= 1e6;
  else if (suf === "b" || suf === "bi") v *= 1e9;
  return Math.round(v);
}

/** "0:45", "1:02:03", "45s", "1min 20s", "45" → segundos. */
export function lerDuracao(bruto: string): number | undefined {
  const s = norm(bruto);
  let m = s.match(/^(?:(\d+):)?(\d{1,2}):(\d{2})$/);
  if (m) return Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3]);
  m = s.match(/^(?:(\d+)\s*(?:h|hora|horas))?\s*(?:(\d+)\s*(?:m|min|minutos?))?\s*(?:(\d+)\s*(?:s|seg|segundos?))?$/);
  if (m && (m[1] || m[2] || m[3])) return Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0);
  return /^\d+$/.test(s) ? Number(s) : undefined;
}

/** "2026-03-09", "09/03/2026", "9/3/26" → aaaa-mm-dd. */
export function lerData(bruto: string): string | undefined {
  const s = bruto.trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})/);
  if (!m) return undefined;
  const ano = m[3].length === 2 ? `20${m[3]}` : m[3];
  const d = `${ano}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return Number.isFinite(Date.parse(d)) ? d : undefined;
}

/** Divide uma linha respeitando aspas. */
function dividir(linha: string, sep: string): string[] {
  const out: string[] = [];
  let atual = "";
  let aspas = false;
  for (let i = 0; i < linha.length; i++) {
    const c = linha[i];
    if (c === '"') {
      if (aspas && linha[i + 1] === '"') {
        atual += '"';
        i++;
      } else aspas = !aspas;
    } else if (c === sep && !aspas) {
      out.push(atual.trim());
      atual = "";
    } else atual += c;
  }
  out.push(atual.trim());
  return out;
}

function acharSeparador(linhas: string[]): string {
  const amostra = linhas.slice(0, 6);
  let melhor = "|";
  let pontos = 0;
  for (const sep of ["\t", ";", "|", ","]) {
    const cols = amostra.map((l) => dividir(l, sep).length);
    const min = Math.min(...cols);
    if (min >= 2 && min * amostra.length > pontos) {
      pontos = min * amostra.length;
      melhor = sep;
    }
  }
  return melhor;
}

export type ResultadoImportar = { amostras: Amostra[]; ignoradas: number; colunas: string[]; truncado: boolean };

export function lerAmostras(texto: string): ResultadoImportar {
  // eslint-disable-next-line no-control-regex
  const limpo = texto.slice(0, 400_000).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "");
  const linhas = limpo.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (!linhas.length) return { amostras: [], ignoradas: 0, colunas: [], truncado: false };
  const sep = acharSeparador(linhas);
  const grade = linhas.map((l) => dividir(l, sep));
  // cabeçalho: se pelo menos duas células são nomes de coluna conhecidos
  const mapa = (cel: string): Coluna | undefined => (Object.keys(SINONIMOS) as Coluna[]).find((k) => SINONIMOS[k].some((s) => norm(s) === norm(cel)));
  const cab = grade[0].map(mapa);
  const temCab = cab.filter(Boolean).length >= 2;
  const colunas: (Coluna | undefined)[] = temCab ? cab : grade[0].map((_, i) => ORDEM_PADRAO[i]);
  const dados = temCab ? grade.slice(1) : grade;
  const idx = (c: Coluna) => colunas.indexOf(c);
  let ignoradas = 0;
  const brutas: Partial<Amostra>[] = [];
  for (const cel of dados) {
    const g = (c: Coluna) => (idx(c) >= 0 ? (cel[idx(c)] ?? "") : "");
    const titulo = g("titulo");
    const views = lerNumero(g("views"));
    if (!titulo || views === undefined) {
      ignoradas++;
      continue;
    }
    brutas.push({
      titulo,
      views,
      likes: lerNumero(g("likes")),
      comentarios: lerNumero(g("comentarios")),
      segundos: lerDuracao(g("duracao")),
      publicadoEm: lerData(g("data")),
      canal: g("canal") || undefined,
      inscritos: lerNumero(g("inscritos")),
    });
  }
  const truncado = brutas.length > AMOSTRA_MAX;
  const amostras = limparAmostras(brutas);
  return { amostras, ignoradas: ignoradas + (brutas.length > amostras.length && !truncado ? brutas.length - amostras.length : 0), colunas: colunas.filter((c): c is Coluna => Boolean(c)), truncado };
}
