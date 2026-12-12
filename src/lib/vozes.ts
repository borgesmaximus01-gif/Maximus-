import { z } from "./zod";

/**
 * Voz do MAXIMUS (fala e escuta), toda no navegador e sem custo.
 * O que melhora a qualidade é escolher a MELHOR voz que o aparelho já tem (neurais do Edge/Windows "Natural", do Chrome "Google"
 * e as "Aprimorada/Premium" da Apple), falar frase por frase (começa mais cedo, respira entre frases e evita o corte de falas
 * longas do Chrome) e deixar o usuário ajustar língua, gênero, velocidade e tom. Nada de áudio passa pelo servidor do MAXIMUS.
 */
export const LINGUAS = [
  { id: "pt-BR", nome: "Português (Brasil)" },
  { id: "en-US", nome: "English (US)" },
  { id: "es-ES", nome: "Español" },
] as const;
export type Lingua = (typeof LINGUAS)[number]["id"];

export const Prefs = z
  .object({
    lingua: z.enum(["pt-BR", "en-US", "es-ES"]),
    genero: z.enum(["auto", "f", "m"]),
    /** nome exato da voz escolhida à mão (vale só se ainda existir) */
    voz: z.string().max(120).optional(),
    taxa: z.number().min(0.7).max(1.4),
    tom: z.number().min(0.7).max(1.3),
    /** com fones o microfone não escuta a própria voz: dá para interromper falando por cima */
    interromper: z.boolean(),
  })
  .strict();
export type Prefs = z.infer<typeof Prefs>;
export const PREFS_PADRAO: Prefs = { lingua: "pt-BR", genero: "auto", taxa: 1.02, tom: 1, interromper: false };
const CHAVE_LS = "maximus.voz.v1";

export function lerPrefs(): Prefs {
  if (typeof localStorage === "undefined") return PREFS_PADRAO;
  try {
    const p = Prefs.safeParse(JSON.parse(localStorage.getItem(CHAVE_LS) ?? "null"));
    return p.success ? p.data : PREFS_PADRAO;
  } catch {
    return PREFS_PADRAO;
  }
}
export function salvarPrefs(p: Prefs) {
  const ok = Prefs.safeParse(p);
  if (ok.success) localStorage.setItem(CHAVE_LS, JSON.stringify(ok.data));
}

export type VozInfo = { name: string; lang: string; localService?: boolean; default?: boolean };

const FEMININAS = /francisca|maria|luciana|thalita|camila|vit[oó]ria|fernanda|raquel|helo[ií]sa|female|feminina|google portugu[eê]s|joana|catarina|jenny|aria|samantha|zira|monica|m[oó]nica|paulina|helena|elvira|laura|sabina/i;
const MASCULINAS = /antonio|ant[oô]nio|daniel|felipe|ricardo|eddy|male|masculin|jo[aã]o|donato|guy|davis|christopher|david|mark|jorge|diego|pablo|alvaro|[aá]lvaro|enrique/i;

export const generoDe = (nome: string): "f" | "m" | "?" => (MASCULINAS.test(nome) && !FEMININAS.test(nome) ? "m" : FEMININAS.test(nome) ? "f" : "?");

/** Nota de qualidade de uma voz do aparelho (maior = soa mais natural). Heurística pelo nome que o sistema dá à voz. */
export function qualidade(v: VozInfo): number {
  let n = 0;
  if (/natural|neural/i.test(v.name)) n += 60; // Edge/Windows 11 "Online (Natural)"
  if (/online/i.test(v.name)) n += 15;
  if (/google/i.test(v.name)) n += 40; // Chrome: voz de rede, bem melhor que as locais
  if (/premium|enhanced|aprimorad/i.test(v.name)) n += 35; // macOS/iOS
  if (/siri/i.test(v.name)) n += 30;
  if (/desktop/i.test(v.name)) n -= 15; // vozes antigas do Windows (Maria Desktop…)
  if (/espeak|compact/i.test(v.name)) n -= 30;
  if (v.localService === false && n === 0) n += 5;
  return n;
}

const mesmaLingua = (v: VozInfo, l: Lingua) => v.lang.replace("_", "-").toLowerCase() === l.toLowerCase();
const mesmaFamilia = (v: VozInfo, l: Lingua) => v.lang.toLowerCase().startsWith(l.slice(0, 2).toLowerCase());

/** Vozes da língua pedida, da melhor para a pior: primeiro o mesmo país (pt-BR), depois a mesma língua (pt-PT), pela nota. */
export function vozesDaLingua(todas: VozInfo[], l: Lingua): VozInfo[] {
  const lista = todas.filter((v) => mesmaFamilia(v, l));
  return lista.sort((a, b) => Number(mesmaLingua(b, l)) * 100 + qualidade(b) - (Number(mesmaLingua(a, l)) * 100 + qualidade(a)));
}

/** A voz a usar: a escolhida à mão (se ainda existe), senão a melhor do gênero pedido, senão a melhor. `null`: o aparelho não tem voz dessa língua. */
export function escolherVoz<T extends VozInfo>(todas: T[], p: Prefs): T | null {
  const lista = vozesDaLingua(todas, p.lingua) as T[];
  if (!lista.length) return null;
  if (p.voz) {
    const mao = lista.find((v) => v.name === p.voz);
    if (mao) return mao;
  }
  if (p.genero !== "auto") {
    const g = lista.find((v) => generoDe(v.name) === p.genero);
    if (g) return g;
  }
  return lista[0];
}

/**
 * Quebra o texto em frases de até `max` caracteres (nunca no meio de uma palavra). Falar frase por frase começa mais cedo
 * e evita o corte de falas longas que alguns navegadores fazem.
 */
export function dividirFrases(texto: string, max = 200): string[] {
  const out: string[] = [];
  const frases = texto.replace(/\s+/g, " ").trim().match(/[^.!?…;:]+[.!?…;:]*\s*/g) ?? [];
  let atual = "";
  const solta = (s: string) => {
    if (s.trim()) out.push(s.trim());
  };
  for (const f of frases) {
    if (f.length > max) {
      solta(atual);
      atual = "";
      let resto = f;
      while (resto.length > max) {
        const corte = resto.lastIndexOf(" ", max);
        const i = corte > max / 2 ? corte : max;
        solta(resto.slice(0, i));
        resto = resto.slice(i);
      }
      atual = resto;
    } else if ((atual + f).length > max) {
      solta(atual);
      atual = f;
    } else atual += f;
  }
  solta(atual);
  return out;
}

/** Leitura em fala: junta tudo (frase por frase, na voz escolhida). `parar()` cancela; `fim` é chamado uma única vez. */
export function falarFrases(texto: string, p: Prefs, fim: () => void, aoComecar?: () => void): { parar: () => void } {
  const s = typeof window !== "undefined" ? window.speechSynthesis : undefined;
  const frases = dividirFrases(texto);
  if (!s || !frases.length) {
    fim();
    return { parar() {} };
  }
  s.cancel();
  const voz = escolherVoz(s.getVoices(), p);
  let acabou = false;
  let i = 0;
  let guarda: ReturnType<typeof setTimeout> | undefined;
  const termina = () => {
    if (acabou) return;
    acabou = true;
    clearTimeout(guarda);
    fim();
  };
  const proxima = () => {
    if (acabou) return;
    if (i >= frases.length) return termina();
    const u = new SpeechSynthesisUtterance(frases[i++]);
    u.lang = voz?.lang ?? p.lingua;
    if (voz) u.voice = voz;
    u.rate = p.taxa;
    u.pitch = p.tom;
    // Alguns navegadores não disparam "end" ao cancelar: a guarda evita a conversa travar.
    clearTimeout(guarda);
    guarda = setTimeout(proxima, 2500 + u.text.length * 95);
    u.onstart = () => i === 1 && aoComecar?.();
    u.onend = proxima;
    u.onerror = (e) => (e.error === "canceled" || e.error === "interrupted" ? undefined : proxima());
    s.speak(u);
  };
  proxima();
  return {
    parar() {
      if (acabou) return;
      acabou = true;
      clearTimeout(guarda);
      s.cancel();
    },
  };
}
