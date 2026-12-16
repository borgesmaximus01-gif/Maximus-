import { PROVEDORES } from "../cerebroia";
import { llmConfig } from "../llmstream";

/**
 * Roteamento de modelos do núcleo agentic.
 *
 * Princípio: o catálogo dá PRIORIDADES (estimadas, não medidas) e a realidade as corrige. A cada chamada o roteador lê a saúde
 * observada de cada modelo (falhas, limite, latência) e os ajustes aprendidos dos traces (ver traces.ts), então um modelo que
 * falha de verdade perde posição sozinho, e um que se mostra bom sobe. Nada aqui treina modelo: só escolhe melhor.
 *
 * Papéis: GPT-OSS 120B é o PRINCIPAL (planejar, executar, sintetizar); GPT-OSS 20B é o AUXILIAR (classificar, resumir, verificar,
 * reparar JSON). As alternativas abertas entram como reserva quando o principal não está disponível ou como segunda opinião.
 * Custos: modelos pagos só entram com `permitirPago` (aprovação explícita do usuário); o padrão é só o que não cobra.
 */
export type Provedor = keyof typeof PROVEDORES | "gateway";
export type Papel = "classificar" | "resumir" | "verificar" | "planejar" | "executar" | "sintetizar";
export type Funcao = "principal" | "auxiliar" | "alternativa";
export type Orcamento = "gratis" | "equilibrado" | "qualidade";
export type Esforco = "low" | "medium" | "high";

export type Perfil = {
  id: string;
  provedor: Provedor;
  modelo: string;
  rotulo: string;
  funcao: Funcao;
  /** pesos abertos (licença permissiva ou de uso aberto) */
  aberto: boolean;
  params: string;
  contexto: number;
  raciocinio: boolean;
  ferramentas: boolean;
  /** 0..1, estimativa a priori */
  qualidade: number;
  /** 0..1, estimativa a priori (1 = muito rápido) */
  velocidade: number;
  /** 0 = não cobra (pode ter limite), 1 = pago barato, 2 = pago médio, 3 = pago caro */
  custo: 0 | 1 | 2 | 3;
  nota: string;
};

const P = (provedor: Provedor, modelo: string, o: Omit<Perfil, "id" | "provedor" | "modelo">): Perfil => ({ id: `${provedor}|${modelo}`, provedor, modelo, ...o });

const OSS120 = { rotulo: "GPT-OSS 120B", funcao: "principal" as const, aberto: true, params: "117B totais, ~5B ativos (MoE)", contexto: 131_072, raciocinio: true, ferramentas: true, qualidade: 0.86 };
const OSS20 = { rotulo: "GPT-OSS 20B", funcao: "auxiliar" as const, aberto: true, params: "21B totais, ~3,6B ativos (MoE)", contexto: 131_072, raciocinio: true, ferramentas: true, qualidade: 0.66 };

export const CATALOGO_MODELOS: Perfil[] = [
  // principal e auxiliar, por cada porta de entrada
  P("groq", "openai/gpt-oss-120b", { ...OSS120, velocidade: 0.92, custo: 0, nota: "Groq: o mais rápido para o principal; plano grátis com limite por minuto." }),
  P("openrouter", "openai/gpt-oss-120b:free", { ...OSS120, velocidade: 0.55, custo: 0, nota: "OpenRouter grátis: reserva do principal, mais lento e com fila." }),
  P("nvidia", "openai/gpt-oss-120b", { ...OSS120, velocidade: 0.6, custo: 0, nota: "NVIDIA (build.nvidia.com): segunda reserva do principal." }),
  P("gateway", "openai/gpt-oss-120b", { ...OSS120, velocidade: 0.7, custo: 1, nota: "Vercel AI Gateway: pago por token (centavos); só com aprovação de custo." }),
  P("groq", "openai/gpt-oss-20b", { ...OSS20, velocidade: 0.97, custo: 0, nota: "Groq: auxiliar ideal (classificar, verificar, resumir)." }),
  P("openrouter", "openai/gpt-oss-20b:free", { ...OSS20, velocidade: 0.7, custo: 0, nota: "OpenRouter grátis: reserva do auxiliar." }),
  P("gateway", "openai/gpt-oss-20b", { ...OSS20, velocidade: 0.8, custo: 1, nota: "Vercel AI Gateway: pago, muito barato." }),
  // alternativas abertas que o repositório já usa e que fazem sentido como reserva ou segunda opinião
  P("openrouter", "nvidia/nemotron-3-ultra-550b-a55b:free", { rotulo: "Nemotron 3 Ultra", funcao: "alternativa", aberto: true, params: "550B (55B ativos)", contexto: 131_072, raciocinio: true, ferramentas: true, qualidade: 0.92, velocidade: 0.25, custo: 0, nota: "Maior qualidade entre os grátis, mas pensa por muito tempo: serve para tarefa difícil sem pressa." }),
  P("nvidia", "nvidia/nemotron-3-ultra-550b-a55b", { rotulo: "Nemotron 3 Ultra (NVIDIA)", funcao: "alternativa", aberto: true, params: "550B (55B ativos)", contexto: 131_072, raciocinio: true, ferramentas: true, qualidade: 0.92, velocidade: 0.3, custo: 0, nota: "Mesma família, porta direta da NVIDIA." }),
  P("nvidia", "nvidia/nemotron-3-super-120b-a12b", { rotulo: "Nemotron 3 Super", funcao: "alternativa", aberto: true, params: "120B (12B ativos)", contexto: 131_072, raciocinio: true, ferramentas: true, qualidade: 0.8, velocidade: 0.55, custo: 0, nota: "Boa reserva de tamanho parecido com o principal." }),
  P("openrouter", "moonshotai/kimi-k2:free", { rotulo: "Kimi K2", funcao: "alternativa", aberto: true, params: "1T (32B ativos)", contexto: 131_072, raciocinio: false, ferramentas: true, qualidade: 0.85, velocidade: 0.5, custo: 0, nota: "Forte em código e uso de ferramentas." }),
  P("openrouter", "inclusionai/ling-2.6-1t:free", { rotulo: "Ling 2.6", funcao: "alternativa", aberto: true, params: "1T", contexto: 131_072, raciocinio: false, ferramentas: false, qualidade: 0.84, velocidade: 0.45, custo: 0, nota: "Bom em texto longo; sem uso nativo de ferramentas confirmado." }),
  P("groq", "llama-3.3-70b-versatile", { rotulo: "Llama 3.3 70B", funcao: "alternativa", aberto: true, params: "70B", contexto: 131_072, raciocinio: false, ferramentas: true, qualidade: 0.7, velocidade: 0.9, custo: 0, nota: "Rápido e estável no Groq; sem raciocínio profundo." }),
  P("openrouter", "nvidia/nemotron-3.5-lightning:free", { rotulo: "Nemotron 3.5 Lightning", funcao: "alternativa", aberto: true, params: "30B (3B ativos)", contexto: 131_072, raciocinio: false, ferramentas: false, qualidade: 0.58, velocidade: 0.85, custo: 0, nota: "Rápido: tarefa leve quando o auxiliar estiver fora." }),
  P("gemini", "gemini-flash-latest", { rotulo: "Gemini Flash", funcao: "alternativa", aberto: false, params: "n/d", contexto: 1_000_000, raciocinio: true, ferramentas: true, qualidade: 0.8, velocidade: 0.8, custo: 0, nota: "Fechado, mas com camada grátis e contexto enorme: serve para documento longo." }),
  P("nvidia", "moonshotai/kimi-k3", { rotulo: "Kimi K3", funcao: "alternativa", aberto: true, params: "2,8T", contexto: 131_072, raciocinio: true, ferramentas: true, qualidade: 0.95, velocidade: 0.2, custo: 1, nota: "O maior aberto; a NVIDIA avisa que pode sair do ar; tratado como pago." }),
];

export const perfilPorId = (id: string) => CATALOGO_MODELOS.find((p) => p.id === id);
export const perfilDe = (provedor: Provedor, modelo: string) => perfilPorId(`${provedor}|${modelo}`);

export const baseDoProvedor = (p: Provedor): string => (p === "gateway" ? llmConfig().base : PROVEDORES[p].base);

/** Pedido de raciocínio no formato de cada provedor, com o esforço pedido (só nos modelos que raciocinam). */
export function extraDoEsforco(p: Perfil, esforco: Esforco): Record<string, unknown> {
  if (!p.raciocinio) return {};
  if (p.provedor === "groq") return /gpt-oss/.test(p.modelo) ? { reasoning_effort: esforco } : {};
  if (p.provedor === "openrouter") return { reasoning: { effort: esforco } };
  if (p.provedor === "gemini") return { reasoning_effort: esforco };
  return {};
}

/* ---------------------------------------------------------------------------------------------- saúde */
export type ClasseErro = "chave" | "modelo" | "limite" | "indisponivel" | "pedido" | "desconhecido";
export const classeDoStatus = (status: number): ClasseErro => (status === 401 || status === 403 ? "chave" : status === 404 ? "modelo" : status === 429 ? "limite" : status >= 500 || status === 0 ? "indisponivel" : status === 400 ? "pedido" : "desconhecido");

type Registro = { falhas: number; abertoAte: number; classe?: ClasseErro; ok: number; total: number; emaMs?: number; ultimo?: number };

/**
 * Disjuntor por modelo: depois de uma falha o modelo fica "aberto" (fora da rota) por um tempo que cresce a cada falha
 * seguida e depende da causa (chave recusada e modelo inexistente demoram a voltar; limite e queda voltam logo).
 */
export class SaudeModelos {
  private r = new Map<string, Registro>();

  private reg(id: string): Registro {
    let x = this.r.get(id);
    if (!x) this.r.set(id, (x = { falhas: 0, abertoAte: 0, ok: 0, total: 0 }));
    return x;
  }

  registrar(id: string, res: { ok: boolean; ms?: number; status?: number; agora?: number }): void {
    const x = this.reg(id);
    const agora = res.agora ?? Date.now();
    x.total++;
    x.ultimo = agora;
    if (res.ms !== undefined) x.emaMs = x.emaMs === undefined ? res.ms : x.emaMs * 0.7 + res.ms * 0.3;
    if (res.ok) {
      x.ok++;
      x.falhas = 0;
      x.abertoAte = 0;
      x.classe = undefined;
      return;
    }
    x.falhas++;
    const classe = classeDoStatus(res.status ?? 0);
    x.classe = classe;
    const base = { chave: 15 * 60_000, modelo: 30 * 60_000, limite: 60_000, indisponivel: 15_000, pedido: 20_000, desconhecido: 15_000 }[classe];
    const teto = { chave: 60 * 60_000, modelo: 60 * 60_000, limite: 10 * 60_000, indisponivel: 5 * 60_000, pedido: 2 * 60_000, desconhecido: 2 * 60_000 }[classe];
    x.abertoAte = agora + Math.min(teto, base * 2 ** Math.min(6, x.falhas - 1));
  }

  disponivel(id: string, agora = Date.now()): boolean {
    return (this.r.get(id)?.abertoAte ?? 0) <= agora;
  }

  estado(id: string, agora = Date.now()) {
    const x = this.r.get(id);
    return { aberto: !!x && x.abertoAte > agora, volta: x && x.abertoAte > agora ? x.abertoAte : undefined, classe: x?.classe, falhasSeguidas: x?.falhas ?? 0, emaMs: x?.emaMs, total: x?.total ?? 0, ok: x?.ok ?? 0 };
  }
}

/* ---------------------------------------------------------------------------------------------- roteador */
export type PedidoRota = {
  papel: Papel;
  /** 0..1, de intencao.ts */
  complexidade: number;
  precisaFerramentas?: boolean;
  contextoTokens?: number;
  orcamento?: Orcamento;
  /** o usuário aprovou gastar: libera modelos com custo > 0 */
  permitirPago?: boolean;
  /** provedores para os quais há chave */
  provedores: ReadonlySet<Provedor>;
  saude?: SaudeModelos;
  /** ajuste por id de modelo aprendido dos traces (negativo = piorar) */
  ajustes?: Record<string, number>;
  agora?: number;
  max?: number;
};
export type Escolha = { perfil: Perfil; score: number; razoes: string[] };
export type Rota = { cadeia: Escolha[]; esforco: Esforco; descartados: { id: string; motivo: string }[] };

const PESADO: ReadonlySet<Papel> = new Set(["planejar", "sintetizar", "executar"]);
export const esforcoDe = (complexidade: number, papel: Papel): Esforco => (!PESADO.has(papel) ? "low" : complexidade < 0.35 ? "low" : complexidade < 0.7 ? "medium" : "high");

export function rotear(p: PedidoRota): Rota {
  const agora = p.agora ?? Date.now();
  const pesado = PESADO.has(p.papel) && p.complexidade >= 0.3;
  const orc = p.orcamento ?? "equilibrado";
  const pagoOk = !!p.permitirPago && orc !== "gratis";
  const descartados: Rota["descartados"] = [];
  const candidatos: Escolha[] = [];
  for (const m of CATALOGO_MODELOS) {
    const sem = (motivo: string) => descartados.push({ id: m.id, motivo });
    if (!p.provedores.has(m.provedor)) continue; // sem chave: nem entra na conversa
    if (m.custo > 0 && !pagoOk) {
      sem("cobra por uso e não foi aprovado gasto");
      continue;
    }
    if (p.precisaFerramentas && !m.ferramentas) {
      sem("sem uso nativo de ferramentas");
      continue;
    }
    if (p.contextoTokens && p.contextoTokens > m.contexto * 0.8) {
      sem("contexto pequeno demais");
      continue;
    }
    if (p.saude && !p.saude.disponivel(m.id, agora)) {
      const e = p.saude.estado(m.id, agora);
      sem(`fora da rota por falha recente (${e.classe ?? "erro"})`);
      continue;
    }
    const razoes: string[] = [];
    const est = p.saude?.estado(m.id, agora);
    // latência observada vale mais que a estimada quando já houve amostras
    const lentidao = est?.emaMs !== undefined && est.total >= 3 ? 1 - Math.min(1, est.emaMs / 30_000) : undefined;
    const vel = lentidao === undefined ? m.velocidade : 0.4 * m.velocidade + 0.6 * lentidao;
    const wq = pesado ? 0.55 : 0.2;
    const wv = pesado ? 0.15 : 0.45;
    const wc = 0.15;
    let score = wq * m.qualidade + wv * vel + wc * (1 - m.custo / 3);
    if (orc === "qualidade") score += 0.12 * m.qualidade;
    if (m.funcao === "principal" && pesado) {
      score += 0.12;
      razoes.push("principal para tarefa pesada");
    }
    if (m.funcao === "auxiliar" && !pesado) {
      score += 0.12;
      razoes.push("auxiliar para tarefa leve");
    }
    // tarefa leve não precisa de um gigante lento; tarefa pesada não deve cair num modelo pequeno
    if (!pesado && m.qualidade > 0.85 && m.velocidade < 0.4) {
      score -= 0.1;
      razoes.push("gigante lento demais para tarefa leve");
    }
    if (pesado && p.complexidade >= 0.7 && m.qualidade < 0.7) {
      score -= 0.15;
      razoes.push("pequeno para tarefa difícil");
    }
    const aj = p.ajustes?.[m.id];
    if (aj) {
      score += aj;
      razoes.push(`${aj > 0 ? "+" : ""}${aj.toFixed(2)} pelo histórico de resultados`);
    }
    if (est && est.falhasSeguidas > 0) razoes.push(`${est.falhasSeguidas} falha(s) seguida(s)`);
    razoes.push(`qualidade ${m.qualidade} · velocidade ${vel.toFixed(2)}${lentidao !== undefined ? " (medida)" : " (estimada)"} · ${m.custo === 0 ? "sem cobrança" : "pago"}`);
    candidatos.push({ perfil: m, score: Math.round(score * 1000) / 1000, razoes });
  }
  candidatos.sort((a, b) => b.score - a.score || (a.perfil.id < b.perfil.id ? -1 : 1));
  return { cadeia: candidatos.slice(0, p.max ?? 4), esforco: esforcoDe(p.complexidade, p.papel), descartados };
}

/** Provedores com chave a partir de um mapa de chaves (e do gateway por ambiente). */
export const provedoresDisponiveis = (chaves: Partial<Record<Provedor, string>>): Set<Provedor> => new Set((Object.keys(chaves) as Provedor[]).filter((k) => !!chaves[k]));
