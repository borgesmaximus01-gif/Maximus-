/**
 * Voz do MAXIMUS. Dois motores:
 *  - "navegador": a voz do próprio aparelho (speechSynthesis), com a melhor voz masculina em português que houver, mais grave e calma;
 *  - "elevenlabs": voz neural da ElevenLabs com a chave do próprio usuário (plano grátis, sem cartão). A chave fica só neste navegador
 *    (`maximus.voz.v1`; fora do backup e do cofre, apagada em "limpar tudo") e vai direto do navegador à ElevenLabs: o servidor do MAXIMUS não a vê.
 * A fala é cortada em frases; enquanto uma toca, a próxima já está sendo gerada. Se a ElevenLabs falhar (chave, limite de caracteres, rede),
 * a mesma frase sai na voz do navegador e o motivo fica em `ultimoErroVoz()`.
 */

export type MotorVoz = "navegador" | "elevenlabs";
export type ConfigVoz = {
  motor: MotorVoz;
  /** chave da ElevenLabs (só no navegador) */
  chave: string;
  /** id da voz da ElevenLabs */
  voz: string;
  modelo: string;
  /** 0,7 a 1,2 */
  velocidade: number;
};

/** Voz padrão: "Daniel", britânico, grave e formal (voz pronta da ElevenLabs). Dá para trocar por qualquer voz da sua conta. */
export const VOZ_PADRAO: ConfigVoz = { motor: "navegador", chave: "", voz: "onwK4e9ZLuTAKqWW03F9", modelo: "eleven_multilingual_v2", velocidade: 0.96 };
export const MODELOS_VOZ = [
  { id: "eleven_multilingual_v2", nome: "Multilingual v2 (melhor qualidade em português)" },
  { id: "eleven_flash_v2_5", nome: "Flash v2.5 (mais rápido, gasta metade dos créditos)" },
] as const;

const CHAVE_LS = "maximus.voz.v1";
const API = "https://api.elevenlabs.io/v1";

const limpaId = (s: unknown) => (typeof s === "string" && /^[A-Za-z0-9_-]{8,40}$/.test(s.trim()) ? s.trim() : "");

export function normalizarVoz(x: unknown): ConfigVoz {
  const o = (x && typeof x === "object" ? x : {}) as Record<string, unknown>;
  const motor: MotorVoz = o.motor === "elevenlabs" ? "elevenlabs" : "navegador";
  // a chave vai num cabeçalho: só caracteres imprimíveis, sem espaço
  const chave = typeof o.chave === "string" && /^[\x21-\x7e]{8,200}$/.test(o.chave.trim()) ? o.chave.trim() : "";
  const modelo = MODELOS_VOZ.some((m) => m.id === o.modelo) ? (o.modelo as string) : VOZ_PADRAO.modelo;
  const v = typeof o.velocidade === "number" && Number.isFinite(o.velocidade) ? Math.min(1.2, Math.max(0.7, o.velocidade)) : VOZ_PADRAO.velocidade;
  return { motor: motor === "elevenlabs" && !chave ? "navegador" : motor, chave, voz: limpaId(o.voz) || VOZ_PADRAO.voz, modelo, velocidade: v };
}

export function lerVoz(): ConfigVoz {
  try {
    return normalizarVoz(JSON.parse(localStorage.getItem(CHAVE_LS) || "null"));
  } catch {
    return { ...VOZ_PADRAO };
  }
}
export function salvarVoz(c: Partial<ConfigVoz>): ConfigVoz {
  const n = normalizarVoz({ ...lerVoz(), ...c });
  try {
    localStorage.setItem(CHAVE_LS, JSON.stringify(n));
  } catch {
    /* sem armazenamento: vale só nesta sessão */
  }
  return n;
}
export function apagarVoz() {
  try {
    localStorage.removeItem(CHAVE_LS);
  } catch {
    /* ignore */
  }
}

/* ------------------------------------------------------------ texto */
/** Corta o texto em frases de até `max` caracteres, sem partir palavra: cada pedaço vira um áudio. */
export function dividirFala(texto: string, max = 260): string[] {
  const limpo = texto.replace(/\s+/g, " ").trim();
  if (!limpo) return [];
  const frases = limpo.split(/(?<=[.!?…])\s+/);
  const out: string[] = [];
  let atual = "";
  const empurra = (s: string) => {
    if (s.trim()) out.push(s.trim());
  };
  for (const f of frases) {
    if (f.length > max) {
      empurra(atual);
      atual = "";
      let resto = f;
      while (resto.length > max) {
        const corte = resto.lastIndexOf(", ", max) > max * 0.5 ? resto.lastIndexOf(", ", max) + 1 : resto.lastIndexOf(" ", max) > 0 ? resto.lastIndexOf(" ", max) : max;
        empurra(resto.slice(0, corte));
        resto = resto.slice(corte).trim();
      }
      atual = resto;
    } else if (atual && atual.length + 1 + f.length > max) {
      empurra(atual);
      atual = f;
    } else atual = atual ? `${atual} ${f}` : f;
  }
  empurra(atual);
  return out;
}

/** Corpo do pedido à ElevenLabs. Voz firme e calma: estabilidade alta, pouco estilo. */
export function corpoElevenLabs(texto: string, c: ConfigVoz) {
  return { text: texto, model_id: c.modelo, voice_settings: { stability: 0.6, similarity_boost: 0.8, style: 0.12, use_speaker_boost: true, speed: c.velocidade } };
}

/* ------------------------------------------------------------ voz do navegador */
type VozNav = { name: string; lang: string; localService?: boolean };
const MASCULINAS = /\b(antonio|antônio|daniel|felipe|ricardo|jorge|paulo|male|masculin|google portugu)/i;
const FEMININAS = /\b(maria|luciana|francisca|helena|fernanda|female|feminin|raquel|vitoria|vitória|thalita)/i;

/** Escolhe a melhor voz em português: neurais/online primeiro, masculina antes de feminina, pt-BR antes de pt-PT. */
export function escolherVozNavegador<T extends VozNav>(vozes: readonly T[]): T | null {
  const pt = vozes.filter((v) => v.lang.toLowerCase().replace("_", "-").startsWith("pt"));
  if (!pt.length) return null;
  const nota = (v: T) => {
    let n = 0;
    if (v.lang.toLowerCase().replace("_", "-") === "pt-br") n += 4;
    if (/natural|neural|online|premium|enhanced|google/i.test(v.name)) n += 5;
    if (MASCULINAS.test(v.name) && !FEMININAS.test(v.name)) n += 3;
    if (FEMININAS.test(v.name)) n -= 1;
    return n;
  };
  return [...pt].sort((a, b) => nota(b) - nota(a))[0];
}

/* ------------------------------------------------------------ reprodução */
export type OpFala = {
  onInicio?: () => void;
  onFim?: () => void;
  /** chamado várias vezes por segundo enquanto a voz soa (para animar o núcleo) */
  onPulso?: () => void;
};
export type FalaViva = { parar: () => void };

let atual: FalaViva | null = null;
let erro = "";
export const ultimoErroVoz = () => erro;
export function pararVoz() {
  atual?.parar();
  atual = null;
  try {
    window.speechSynthesis?.cancel();
  } catch {
    /* ignore */
  }
}

function falarNavegador(texto: string, op: OpFala): FalaViva {
  const s = typeof window !== "undefined" ? window.speechSynthesis : undefined;
  let acabou = false;
  let guarda: ReturnType<typeof setTimeout> | undefined;
  let pulso: ReturnType<typeof setInterval> | undefined;
  const fim = () => {
    if (acabou) return;
    acabou = true;
    clearTimeout(guarda);
    clearInterval(pulso);
    op.onFim?.();
  };
  if (!s || !texto.trim()) {
    queueMicrotask(fim);
    return { parar: () => (acabou = true) };
  }
  s.cancel();
  const u = new SpeechSynthesisUtterance(texto);
  u.lang = "pt-BR";
  // Jarvis: calmo e um pouco mais grave que o normal
  u.rate = 0.97;
  u.pitch = 0.82;
  const v = escolherVozNavegador(s.getVoices());
  if (v) {
    u.voice = v;
    u.lang = v.lang;
  }
  // Alguns navegadores não disparam "end" ao cancelar: a guarda evita travar a conversa.
  guarda = setTimeout(fim, 2500 + texto.length * 95);
  u.onstart = () => {
    op.onInicio?.();
    pulso = setInterval(() => op.onPulso?.(), 140);
  };
  u.onend = fim;
  u.onerror = fim;
  s.speak(u);
  return {
    parar: () => {
      acabou = true;
      clearTimeout(guarda);
      clearInterval(pulso);
      s.cancel();
    },
  };
}

async function sintetizar(texto: string, c: ConfigVoz, sinal: AbortSignal): Promise<Blob> {
  const r = await fetch(`${API}/text-to-speech/${encodeURIComponent(c.voz)}?output_format=mp3_44100_64`, {
    method: "POST",
    signal: sinal,
    headers: { "xi-api-key": c.chave, "Content-Type": "application/json", Accept: "audio/mpeg" },
    body: JSON.stringify(corpoElevenLabs(texto, c)),
  });
  if (!r.ok) {
    const motivo = r.status === 401 ? "chave recusada" : r.status === 402 || r.status === 429 ? "limite de uso do plano atingido" : r.status === 404 || r.status === 422 ? "voz ou modelo não encontrado" : `erro ${r.status}`;
    throw new Error(`ElevenLabs: ${motivo}`);
  }
  const b = await r.blob();
  if (!b.size) throw new Error("ElevenLabs: áudio vazio");
  return b;
}

function falarElevenLabs(texto: string, c: ConfigVoz, op: OpFala): FalaViva {
  const ctrl = new AbortController();
  const partes = dividirFala(texto);
  let parou = false;
  let audio: HTMLAudioElement | null = null;
  let pulso: ReturnType<typeof setInterval> | undefined;
  let urlAtual = "";
  let navegador: FalaViva | null = null;
  const limpa = () => {
    clearInterval(pulso);
    if (urlAtual) URL.revokeObjectURL(urlAtual);
    urlAtual = "";
  };
  const tocar = (b: Blob) =>
    new Promise<void>((ok, nok) => {
      limpa();
      urlAtual = URL.createObjectURL(b);
      audio = new Audio(urlAtual);
      audio.onended = () => ok();
      audio.onerror = () => nok(new Error("não consegui tocar o áudio"));
      pulso = setInterval(() => op.onPulso?.(), 140);
      audio.play().catch(nok);
    });
  void (async () => {
    let iniciou = false;
    try {
      let proximo: Promise<Blob> | null = partes.length ? sintetizar(partes[0], c, ctrl.signal) : null;
      for (let i = 0; i < partes.length && !parou; i++) {
        const b = await proximo!;
        proximo = i + 1 < partes.length ? sintetizar(partes[i + 1], c, ctrl.signal) : null;
        proximo?.catch(() => undefined);
        if (parou) break;
        if (!iniciou) {
          iniciou = true;
          op.onInicio?.();
        }
        await tocar(b);
      }
      erro = "";
    } catch (e) {
      if (!parou) {
        erro = e instanceof Error && /^ElevenLabs/.test(e.message) ? e.message : "ElevenLabs: sem conexão";
        // cai para a voz do aparelho: o texto restante sai de qualquer jeito
        limpa();
        navegador = falarNavegador(texto, { ...op, onInicio: iniciou ? undefined : op.onInicio });
        return;
      }
    }
    limpa();
    if (!parou) op.onFim?.();
  })();
  return {
    parar: () => {
      parou = true;
      ctrl.abort();
      navegador?.parar();
      try {
        audio?.pause();
      } catch {
        /* ignore */
      }
      limpa();
    },
  };
}

/** Fala o texto com o motor escolhido. Devolve um controle para parar; só uma fala por vez (a anterior é cortada). */
export function falarVoz(texto: string, op: OpFala = {}): FalaViva {
  pararVoz();
  const c = lerVoz();
  const f = c.motor === "elevenlabs" && c.chave ? falarElevenLabs(texto, c, op) : falarNavegador(texto, op);
  atual = f;
  return f;
}

/* ------------------------------------------------------------ vozes da conta */
export type VozConta = { id: string; nome: string; descricao: string };
/** Lista as vozes da conta do usuário (só leitura). */
export async function listarVozes(chave: string, sinal?: AbortSignal): Promise<VozConta[]> {
  const k = normalizarVoz({ motor: "elevenlabs", chave }).chave;
  if (!k) throw new Error("A chave parece inválida.");
  const r = await fetch(`${API}/voices`, { headers: { "xi-api-key": k }, signal: sinal });
  if (!r.ok) throw new Error(r.status === 401 ? "A ElevenLabs recusou a chave." : `A ElevenLabs respondeu ${r.status}.`);
  const j: unknown = await r.json().catch(() => null);
  const lista = (j as { voices?: unknown })?.voices;
  if (!Array.isArray(lista)) return [];
  return lista
    .map((v) => {
      const o = v as { voice_id?: unknown; name?: unknown; labels?: Record<string, unknown>; description?: unknown };
      const id = limpaId(o.voice_id);
      const rot = o.labels && typeof o.labels === "object" ? Object.values(o.labels).filter((x) => typeof x === "string").slice(0, 4).join(", ") : "";
      return { id, nome: typeof o.name === "string" ? o.name.slice(0, 60) : id, descricao: (typeof o.description === "string" && o.description ? o.description : rot).slice(0, 90) };
    })
    .filter((v) => v.id);
}
