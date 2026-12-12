import { dividirFrases, falarFrases, type Lingua, type Prefs } from "../vozes";

/**
 * Voz neural ABERTA (Piper, licença MIT, via @diffusionstudio/vits-web) rodando no navegador, com queda automática para a voz do aparelho.
 *
 * Regras:
 *  - Liga sozinha. NEXT_PUBLIC_VOZ_NEURAL=0 desliga. O ONNX Runtime e o fonemizador saem do próprio site (/voz), sem CDN na CSP. Também não tenta se a conexão não for lenta nem estiver em economia de dados (o modelo tem dezenas de MB).
 *  - Qualquer falha (rede, CSP, tempo, áudio) cai na voz do navegador SEM travar a conversa e deixa a neural desligada pelo resto da sessão.
 *  - Nenhum áudio é inventado: se a neural não sintetizou, quem fala é a voz do aparelho.
 * NÃO verificado num aparelho real: o ambiente de desenvolvimento não alcança os hosts dos modelos. Os testes simulam o motor.
 */
export const VOZ_NEURAL_POR_LINGUA: Record<Lingua, string> = {
  "pt-BR": "pt_BR-faber-medium",
  "en-US": "en_US-hfc_female-medium",
  "es-ES": "es_ES-davefx-medium",
};
/**
 * A biblioteca traz fixos os endereços do ONNX Runtime (cdnjs) e do fonemizador (jsDelivr). Em vez de abrir a CSP para esses CDNs,
 * o site serve os mesmos arquivos de /voz/ (copiados no build por scripts/copiar-voz.mjs) e esta função reescreve só esses dois prefixos.
 */
const CDN_ORT = "https://cdnjs.cloudflare.com/ajax/libs/onnxruntime-web/1.18.0/";
const CDN_PIPER = "https://cdn.jsdelivr.net/npm/@diffusionstudio/piper-wasm@1.0.0/build/";
export function urlLocal(url: string): string {
  if (url.startsWith(CDN_ORT)) return `/voz/ort/${url.slice(CDN_ORT.length)}`;
  if (url.startsWith(CDN_PIPER)) return `/voz/${url.slice(CDN_PIPER.length).replace(/^piper_phonemize\//, "")}`;
  return url;
}
let shimInstalado = false;
function instalarShim() {
  if (shimInstalado || typeof window === "undefined") return;
  shimInstalado = true;
  const original = window.fetch.bind(window);
  window.fetch = ((entrada: RequestInfo | URL, init?: RequestInit) => {
    if (typeof entrada === "string") return original(urlLocal(entrada), init);
    if (entrada instanceof URL) return original(urlLocal(entrada.href), init);
    return original(entrada, init);
  }) as typeof fetch;
}

export const TEMPO_PRIMEIRA_FRASE_MS = 45_000;
export const TEMPO_FRASE_MS = 20_000;

/** O que o motor precisa saber fazer: texto + voz -> áudio (WAV). */
export type Motor = { predict: (c: { text: string; voiceId: string }) => Promise<Blob> };
export type Tocar = (audio: Blob) => { fim: Promise<void>; parar: () => void; comecou: Promise<void> };
export type Deps = {
  carregarMotor: () => Promise<Motor>;
  tocar: Tocar;
  reserva: typeof falarFrases;
  ligada: () => boolean;
};

let motorEmCache: Promise<Motor> | null = null;
let desligada = false;
/** Só para os testes. */
export const _reiniciar = () => {
  motorEmCache = null;
  desligada = false;
};

export function conexaoServe(): boolean {
  const c = (typeof navigator !== "undefined" ? (navigator as unknown as { connection?: { saveData?: boolean; effectiveType?: string } }).connection : undefined) ?? {};
  return !c.saveData && !/^(slow-2g|2g|3g)$/.test(c.effectiveType ?? "");
}

const padrao: Deps = {
  carregarMotor: async () => (instalarShim(), (await import("@diffusionstudio/vits-web")) as unknown as Motor),
  tocar: (audio) => {
    const url = URL.createObjectURL(audio);
    const a = new Audio(url);
    let ok!: () => void;
    let erro!: (e: unknown) => void;
    let inicio!: () => void;
    const fim = new Promise<void>((res, rej) => ((ok = res), (erro = rej)));
    const comecou = new Promise<void>((res) => (inicio = res));
    const solta = () => URL.revokeObjectURL(url);
    a.onplaying = () => inicio();
    a.onended = () => (solta(), ok());
    a.onerror = () => (solta(), erro(new Error("áudio")));
    a.play().catch((e) => (solta(), erro(e)));
    return { fim, comecou, parar: () => (a.pause(), solta(), ok()) };
  },
  reserva: falarFrases,
  ligada: () => process.env.NEXT_PUBLIC_VOZ_NEURAL !== "0" && typeof window !== "undefined" && conexaoServe(),
};

const comTempo = <T,>(p: Promise<T>, ms: number): Promise<T> =>
  new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error("tempo")), ms);
    p.then((v) => (clearTimeout(t), res(v)), (e) => (clearTimeout(t), rej(e)));
  });

/** Fala `texto` com a voz neural; se não der, o RESTANTE sai na voz do aparelho. `fim` é chamado uma única vez. */
export function falarNeural(texto: string, p: Prefs, fim: () => void, aoComecar?: () => void, deps: Deps = padrao): { parar: () => void } {
  const frases = dividirFrases(texto);
  if (!frases.length || desligada || !deps.ligada()) return deps.reserva(texto, p, fim, aoComecar);

  let parou = false;
  let acabou = false;
  let atual: { parar: () => void } | null = null;
  const termina = () => {
    if (acabou) return;
    acabou = true;
    fim();
  };
  const cair = (resto: string[]) => {
    desligada = true;
    if (parou) return;
    atual = deps.reserva(resto.join(" "), p, termina, aoComecar);
  };

  void (async () => {
    let motor: Motor;
    try {
      motorEmCache ??= deps.carregarMotor();
      motor = await comTempo(motorEmCache, TEMPO_PRIMEIRA_FRASE_MS);
    } catch {
      motorEmCache = null;
      return cair(frases);
    }
    const voiceId = VOZ_NEURAL_POR_LINGUA[p.lingua];
    let primeira = true;
    for (let i = 0; i < frases.length; i++) {
      if (parou) return;
      try {
        const audio = await comTempo(motor.predict({ text: frases[i], voiceId }), primeira ? TEMPO_PRIMEIRA_FRASE_MS : TEMPO_FRASE_MS);
        if (parou) return;
        const t = deps.tocar(audio);
        atual = t;
        if (primeira) void t.comecou.then(() => aoComecar?.());
        primeira = false;
        await t.fim;
      } catch {
        return cair(frases.slice(i));
      }
    }
    termina();
  })();

  return {
    parar() {
      if (parou) return;
      parou = true;
      acabou = true;
      atual?.parar();
    },
  };
}
