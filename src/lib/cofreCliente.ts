import { chavesDeSalvas, cifrar, decifrar, derivarChaves, senhaFraca } from "./cofre";
import { lerConexoes, mudarConexoes } from "./conexoes";

/** Cliente do cofre: tudo é cifrado aqui antes de sair. Ver lib/cofre.ts. */
type Resp = { vazio?: boolean; iv?: string; dados?: string; versao?: number; error?: string };

async function post(corpo: object): Promise<{ status: number; j: Resp }> {
  const r = await fetch("/api/cofre", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
  return { status: r.status, j: (await r.json().catch(() => ({}))) as Resp };
}

function erro(status: number, j: Resp): Error {
  if (status === 403) return new Error("Nome ou senha do cofre não conferem.");
  if (status === 503) return new Error("O cofre ainda não foi ligado neste servidor.");
  if (status === 413) return new Error("Seus dados passaram do limite do cofre (3 MB). Apague conversas antigas.");
  if (status === 429) return new Error("Muitas tentativas. Espere um minuto.");
  return new Error(j.error ?? `O cofre respondeu ${status}.`);
}

/** Abre (ou cria) o cofre. Devolve os dados que já estavam lá, se houver. */
export async function entrarCofre(nome: string, senha: string, auto: boolean): Promise<string | null> {
  const fraca = senhaFraca(senha);
  if (fraca) throw new Error(fraca);
  const k = await derivarChaves(nome, senha);
  const { status, j } = await post({ op: "ler", id: k.id, auth: k.auth });
  if (status !== 200) throw erro(status, j);
  let texto: string | null = null;
  if (!j.vazio && j.iv && j.dados) {
    try {
      texto = await decifrar(k.chave, j.iv, j.dados);
    } catch {
      throw new Error("Não consegui abrir o cofre com essa senha.");
    }
  }
  mudarConexoes((c) => ({ ...c, cofre: { nome: nome.trim().slice(0, 80), id: k.id, auth: k.auth, chaveCrua: k.chaveCrua, versao: j.versao ?? 0, auto, ultima: Date.now() } }));
  return texto;
}

export class Conflito extends Error {}

export async function enviarCofre(texto: string): Promise<number> {
  const c = lerConexoes().cofre;
  if (!c) throw new Error("Cofre não conectado.");
  const k = await chavesDeSalvas(c);
  const { iv, dados } = await cifrar(k.chave, texto);
  const { status, j } = await post({ op: "gravar", id: c.id, auth: c.auth, iv, dados, versaoAnterior: c.versao });
  if (status === 409) throw new Conflito("O cofre mudou em outro aparelho.");
  if (status !== 200 || typeof j.versao !== "number") throw erro(status, j);
  mudarConexoes((x) => (x.cofre ? { ...x, cofre: { ...x.cofre, versao: j.versao as number, ultima: Date.now() } } : x));
  return j.versao;
}

/** Busca a versão do cofre; devolve o texto só se for mais nova que a deste aparelho. */
export async function puxarCofre(forcar = false): Promise<string | null> {
  const c = lerConexoes().cofre;
  if (!c) return null;
  const { status, j } = await post({ op: "ler", id: c.id, auth: c.auth });
  if (status !== 200) throw erro(status, j);
  if (j.vazio || !j.iv || !j.dados || typeof j.versao !== "number") return null;
  if (!forcar && j.versao <= c.versao) return null;
  const k = await chavesDeSalvas(c);
  const texto = await decifrar(k.chave, j.iv, j.dados);
  mudarConexoes((x) => (x.cofre ? { ...x, cofre: { ...x.cofre, versao: j.versao as number, ultima: Date.now() } } : x));
  return texto;
}

export const sairCofre = () => mudarConexoes((c) => ({ ...c, cofre: undefined }));
export const cofreAuto = () => Boolean(lerConexoes().cofre?.auto);
