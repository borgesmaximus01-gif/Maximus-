import {
  chaveDeCrua,
  chavesCofre,
  chavesIndice,
  cifrar,
  decifrar,
  decifrarV1,
  derivarChavesV1,
  desembrulharSemente,
  embrulharSemente,
  mestreDaSenha,
  minerar,
  novaSemente,
  sementeDaFrase,
  senhaFraca,
} from "./cofre";
import { lerConexoes, mudarConexoes } from "./conexoes";

/**
 * Cliente do cofre v2. Tudo é cifrado aqui antes de sair. Ver lib/cofre.ts.
 * Fluxos: criar (gera a frase), entrar com senha (abre o índice → semente → cofre),
 * recuperar com a frase (semente → cofre), trocar senha e sincronizar.
 */
type Resp = { vazio?: boolean; iv?: string; carga?: string; versao?: number; atualizado?: number; apagado?: boolean; error?: string };

async function post(id: string, corpo: object): Promise<{ status: number; j: Resp }> {
  const pow = await minerar(id);
  const r = await fetch("/api/cofre", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...corpo, id, pow }) });
  return { status: r.status, j: (await r.json().catch(() => ({}))) as Resp };
}

function erro(status: number, j: Resp): Error {
  if (status === 403) return new Error("Nome ou senha do cofre não conferem.");
  if (status === 428) return new Error("A prova de segurança expirou. Tente de novo.");
  if (status === 503) return new Error("O cofre ainda não foi ligado neste servidor.");
  if (status === 413) return new Error("Seus dados passaram do limite do cofre (3 MB). Apague conversas antigas.");
  if (status === 429) return new Error("Muitas tentativas. Espere um minuto.");
  return new Error(j.error ?? `O cofre respondeu ${status}.`);
}

/** Guarda no aparelho só o endereço do cofre, a prova de posse e a chave dos dados (nunca a senha nem a frase). */
function guardar(nome: string, c: { vid: string; vauth: string; chaveCrua: string }, versao: number, auto: boolean) {
  mudarConexoes((x) => ({ ...x, cofre: { nome: nome.trim().slice(0, 80), vid: c.vid, vauth: c.vauth, chaveCrua: c.chaveCrua, versao, auto, ultima: Date.now() } }));
}

async function lerCofre(c: { vid: string; vauth: string }): Promise<{ j: Resp }> {
  const { status, j } = await post(c.vid, { op: "ler", auth: c.vauth });
  if (status !== 200) throw erro(status, j);
  return { j };
}

const mesmosBytes = (x: Uint8Array, y: Uint8Array) => x.length === y.length && x.every((v, i) => v === y[i]);

/**
 * Grava o índice (a semente embrulhada pela senha) no endereço derivado de nome + senha.
 * Nunca sobrescreve um índice que guarde OUTRA semente: isso deixaria o cofre antigo inacessível pela senha.
 */
async function gravarIndice(nome: string, senha: string, semente: Uint8Array): Promise<void> {
  const mestre = await mestreDaSenha(nome, senha);
  const ix = await chavesIndice(mestre);
  const atual = await post(ix.pid, { op: "ler", auth: ix.pauth });
  if (atual.status !== 200) throw erro(atual.status, atual.j);
  if (!atual.j.vazio && atual.j.iv && atual.j.carga) {
    const existente = await desembrulharSemente(ix.wrap, atual.j.iv, atual.j.carga).catch(() => null);
    if (existente && mesmosBytes(existente, semente)) return; // já está gravado
    throw new Error("Já existe um cofre com esse nome e essa senha. Use “Já tenho (senha)” para abri-lo, ou escolha outra senha.");
  }
  const { iv, carga } = await embrulharSemente(ix.wrap, semente);
  const { status, j } = await post(ix.pid, { op: "gravar", auth: ix.pauth, iv, carga, versaoAnterior: 0 });
  if (status !== 200) throw erro(status, j);
}

/** Cria um cofre novo: gera a semente/frase, grava o índice (senha) e o cofre (dados). Devolve a frase, mostrada uma vez. */
export async function criarCofre(nome: string, senha: string, backup: string, auto: boolean): Promise<{ frase: string }> {
  const fraca = senhaFraca(senha);
  if (fraca) throw new Error(fraca);
  const s = novaSemente();
  await gravarIndice(nome, senha, s.bytes);
  const vc = await chavesCofre(s.bytes);
  const { iv, carga } = await cifrar(vc.chave, backup);
  const { status, j } = await post(vc.vid, { op: "gravar", auth: vc.vauth, iv, carga, versaoAnterior: 0 });
  if (status !== 200 || typeof j.versao !== "number") throw erro(status, j);
  guardar(nome, vc, j.versao, auto);
  return { frase: s.frase };
}

export type Abertura = { texto: string | null; fraseNova?: string };

/**
 * Entra com nome + senha. Abre o índice v2; se não houver, tenta migrar um cofre v1 antigo.
 * Devolve os dados que já estavam no cofre (ou null se estava vazio). Se migrou um cofre v1, devolve também a frase
 * de recuperação nova, que precisa ser mostrada ao usuário (ele nunca teve uma).
 */
export async function entrarCofre(nome: string, senha: string, auto: boolean): Promise<Abertura> {
  const fraca = senhaFraca(senha);
  if (fraca) throw new Error(fraca);
  const mestre = await mestreDaSenha(nome, senha);
  const ix = await chavesIndice(mestre);
  const ind = await post(ix.pid, { op: "ler", auth: ix.pauth });
  if (ind.status === 200 && !ind.j.vazio && ind.j.iv && ind.j.carga) {
    let semente: Uint8Array;
    try {
      semente = await desembrulharSemente(ix.wrap, ind.j.iv, ind.j.carga);
    } catch {
      throw new Error("Não consegui abrir o cofre com essa senha.");
    }
    return { texto: await abrirComSemente(nome, semente, auto) };
  }
  if (ind.status !== 200 && ind.status !== 403) throw erro(ind.status, ind.j);
  // Sem índice v2: talvez exista um cofre v1. Migra sem perder nada.
  const migrado = await migrarV1(nome, senha, auto);
  if (migrado) return migrado;
  if (ind.status === 403) throw erro(403, ind.j);
  throw new Error("Cofre não encontrado. Confira o nome e a senha, ou use a frase de recuperação.");
}

/**
 * Recupera o cofre a partir da frase de 24 palavras (sem precisar da senha antiga) e já grava a senha nova.
 * O nome entra no cálculo do endereço do índice, então precisa ser informado de novo.
 */
export async function recuperarCofre(frase: string, nome: string, senhaNova: string, auto: boolean): Promise<string | null> {
  const fraca = senhaFraca(senhaNova);
  if (fraca) throw new Error(fraca);
  const semente = sementeDaFrase(frase); // lança erro se a frase não conferir
  const texto = await abrirComSemente(nome, semente, auto);
  await gravarIndice(nome, senhaNova, semente);
  return texto;
}

async function abrirComSemente(nome: string, semente: Uint8Array, auto: boolean): Promise<string | null> {
  const vc = await chavesCofre(semente);
  const { j } = await lerCofre(vc);
  let texto: string | null = null;
  if (!j.vazio && j.iv && j.carga) {
    try {
      texto = await decifrar(vc.chave, j.iv, j.carga);
    } catch {
      throw new Error("Não consegui abrir o cofre.");
    }
  }
  guardar(nome, vc, j.versao ?? 0, auto);
  return texto;
}

async function migrarV1(nome: string, senha: string, auto: boolean): Promise<Abertura | undefined> {
  const k = await derivarChavesV1(nome, senha);
  const { status, j } = await post(k.id, { op: "ler", auth: k.auth });
  if (status === 403) return undefined; // existe algo nesse id, mas não é deste usuário
  if (status !== 200 || j.vazio || !j.iv || !j.carga) return undefined;
  let texto: string;
  try {
    texto = await decifrarV1(k.chave, j.iv, j.carga);
  } catch {
    return undefined;
  }
  // Recria como v2 (nova semente + frase), só então remove o registro antigo.
  const { frase } = await criarCofre(nome, senha, texto, auto);
  await post(k.id, { op: "apagar", auth: k.auth }).catch(() => {});
  return { texto, fraseNova: frase };
}

export class Conflito extends Error {}

export async function enviarCofre(texto: string): Promise<number> {
  const c = lerConexoes().cofre;
  if (!c) throw new Error("Cofre não conectado.");
  const chave = await chaveDeCrua(c.chaveCrua);
  const { iv, carga } = await cifrar(chave, texto);
  const { status, j } = await post(c.vid, { op: "gravar", auth: c.vauth, iv, carga, versaoAnterior: c.versao });
  if (status === 409) throw new Conflito("O cofre mudou em outro aparelho.");
  if (status !== 200 || typeof j.versao !== "number") throw erro(status, j);
  mudarConexoes((x) => (x.cofre ? { ...x, cofre: { ...x.cofre, versao: j.versao as number, ultima: Date.now() } } : x));
  return j.versao;
}

/** Busca a versão do cofre; devolve o texto só se for mais nova que a deste aparelho. */
export async function puxarCofre(forcar = false): Promise<string | null> {
  const c = lerConexoes().cofre;
  if (!c) return null;
  const { status, j } = await post(c.vid, { op: "ler", auth: c.vauth });
  if (status !== 200) throw erro(status, j);
  if (j.vazio || !j.iv || !j.carga || typeof j.versao !== "number") return null;
  if (!forcar && j.versao <= c.versao) return null;
  const chave = await chaveDeCrua(c.chaveCrua);
  const texto = await decifrar(chave, j.iv, j.carga);
  mudarConexoes((x) => (x.cofre ? { ...x, cofre: { ...x.cofre, versao: j.versao as number, ultima: Date.now() } } : x));
  return texto;
}

/**
 * Troca a senha do cofre: grava um índice novo (senha nova) e APAGA o antigo, para a senha velha deixar de abrir o cofre.
 * A semente é a mesma, então a frase de recuperação continua valendo.
 */
export async function trocarSenha(nome: string, senhaAtual: string, senhaNova: string): Promise<void> {
  const fraca = senhaFraca(senhaNova);
  if (fraca) throw new Error(fraca);
  if (senhaAtual === senhaNova) throw new Error("A senha nova precisa ser diferente da atual.");
  const mestre = await mestreDaSenha(nome, senhaAtual);
  const ix = await chavesIndice(mestre);
  const ind = await post(ix.pid, { op: "ler", auth: ix.pauth });
  if (ind.status !== 200 || ind.j.vazio || !ind.j.iv || !ind.j.carga) throw new Error("A senha atual não confere.");
  let semente: Uint8Array;
  try {
    semente = await desembrulharSemente(ix.wrap, ind.j.iv, ind.j.carga);
  } catch {
    throw new Error("A senha atual não confere.");
  }
  await gravarIndice(nome, senhaNova, semente);
  const { status, j } = await post(ix.pid, { op: "apagar", auth: ix.pauth });
  if (status !== 200) throw erro(status, j);
}

export const sairCofre = () => mudarConexoes((c) => ({ ...c, cofre: undefined }));
export const cofreAuto = () => Boolean(lerConexoes().cofre?.auto);
