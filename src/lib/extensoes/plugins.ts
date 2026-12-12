import { z } from "../zod";

/**
 * Plugins: aqui só existe a PORTA DE ENTRADA, ou seja, o manifesto e a decisão de aceitar ou recusar com base em procedência, licença,
 * integridade declarada e permissões. NÃO há carregamento nem execução de código de plugin: nenhum plugin roda, e instalar não ativa.
 * Quem ativa é o dono, depois de ver os motivos. Execução arbitrária de código está fora do escopo até existir um isolamento verificado.
 */
export const LICENCAS_ACEITAS = ["MIT", "Apache-2.0", "BSD-2-Clause", "BSD-3-Clause", "ISC", "MPL-2.0", "CC0-1.0"] as const;
export const PERMISSOES = ["ler_biblioteca", "ler_agenda", "rede", "escrever_arquivos", "executar_codigo"] as const;
const SENSIVEIS = new Set<(typeof PERMISSOES)[number]>(["rede", "escrever_arquivos"]);

export const Manifesto = z
  .object({
    nome: z.string().regex(/^[a-z0-9][a-z0-9-]{1,38}$/),
    versao: z.string().regex(/^\d{1,4}\.\d{1,4}\.\d{1,4}$/),
    descricao: z.string().min(1).max(300),
    licenca: z.string().min(1).max(40),
    /** repositório de origem: github.com/<dono>/<repo> */
    origem: z.string().regex(/^https:\/\/github\.com\/[A-Za-z0-9_.-]{1,39}\/[A-Za-z0-9_.-]{1,100}$/),
    /** SHA-256 do pacote publicado, em hexadecimal */
    sha256: z.string().regex(/^[a-f0-9]{64}$/),
    permissoes: z.array(z.enum(PERMISSOES)).max(PERMISSOES.length),
    contribui: z.object({ ferramentas: z.array(z.string().regex(/^[a-z0-9_]{1,40}$/)).max(20).optional(), skills: z.array(z.string().regex(/^[a-z0-9_-]{1,40}$/)).max(20).optional() }).strict().optional(),
  })
  .strict();
export type Manifesto = z.infer<typeof Manifesto>;

export type Avaliacao = { aceito: boolean; motivos: string[]; risco: "baixo" | "medio" | "alto"; exigeAutorizacaoExplicita: boolean };

export function avaliarPlugin(bruto: unknown, instalados: { nome: string }[] = [], ferramentasExistentes: string[] = []): Avaliacao {
  const m = Manifesto.safeParse(bruto);
  if (!m.success) return { aceito: false, motivos: ["manifesto fora do formato"], risco: "alto", exigeAutorizacaoExplicita: true };
  const x = m.data;
  const motivos: string[] = [];
  if (!(LICENCAS_ACEITAS as readonly string[]).includes(x.licenca)) motivos.push(`licença "${x.licenca}" não está na lista aceita`);
  if (x.permissoes.includes("executar_codigo")) motivos.push("pede execução de código; sem isolamento verificado isso é recusado");
  if (instalados.some((p) => p.nome === x.nome)) motivos.push("já existe um plugin com este nome");
  const choque = (x.contribui?.ferramentas ?? []).filter((f) => ferramentasExistentes.includes(f));
  if (choque.length) motivos.push(`tentaria substituir ferramenta existente: ${choque.join(", ")}`);
  const sensivel = x.permissoes.some((p) => SENSIVEIS.has(p));
  return { aceito: motivos.length === 0, motivos, risco: x.permissoes.includes("executar_codigo") ? "alto" : sensivel ? "medio" : "baixo", exigeAutorizacaoExplicita: sensivel || x.permissoes.includes("executar_codigo") };
}

/** Registro de plugins aceitos. Todo plugin entra DESLIGADO; só o dono liga. */
export type Registro = { nome: string; versao: string; ativo: boolean }[];
export function instalar(reg: Registro, bruto: unknown, ferramentasExistentes: string[] = []): { registro: Registro; avaliacao: Avaliacao } {
  const avaliacao = avaliarPlugin(bruto, reg, ferramentasExistentes);
  if (!avaliacao.aceito) return { registro: reg, avaliacao };
  const m = bruto as Manifesto;
  return { registro: [...reg, { nome: m.nome, versao: m.versao, ativo: false }], avaliacao };
}
export const alternar = (reg: Registro, nome: string, ativo: boolean): Registro => reg.map((p) => (p.nome === nome ? { ...p, ativo } : p));
