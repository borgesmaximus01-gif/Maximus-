"use client";

import { useEffect, useRef, useState } from "react";
import { sha256 } from "@noble/hashes/sha2.js";
import { ARGON, bitsZero, mestreDaSenha, novaSemente } from "@/lib/cofre";

/**
 * Criptografia, na prática — a mesma matemática que protege o Bitcoin e, aqui, o cofre do MAXIMUS.
 * Três bancadas para mexer: o hash e o efeito avalanche, a mineração (prova de trabalho) e
 * a proteção da senha (Argon2id) com a frase de recuperação. Tudo roda no seu navegador.
 */

const enc = new TextEncoder();
const hexDe = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
const sha256Hex = (texto: string) => hexDe(sha256(enc.encode(texto)));
const difereEm = (a: string, b: string) => {
  let n = 0;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) n++;
  return n;
};

export default function Cripto() {
  return (
    <section className="panel cripto" role="tabpanel" aria-label="Criptografia">
      <p className="lead">
        A segurança do Bitcoin e a do seu cofre vêm da mesma matemática. Aqui você mexe nela: muda um caractere e vê o hash virar outro, minera um bloco de verdade e mede por que roubar a sua senha ficou caro.
      </p>
      <Hash />
      <Mineracao />
      <Senha />
      <article className="cartao-conexao">
        <header>
          <h3>Onde o MAXIMUS vai além do Bitcoin</h3>
        </header>
        <ul className="ledger">
          <li>
            <strong>Senha com uso intenso de memória.</strong>
            <p>O Bitcoin protege a frase com uma derivação leve (PBKDF2, 2048 voltas). O cofre usa Argon2id com {ARGON.memoryMiB} MiB de RAM por tentativa — chutar senhas em escala fica caríssimo.</p>
          </li>
          <li>
            <strong>Prova de trabalho na porta.</strong>
            <p>A mesma ideia da mineração guarda a rota do cofre: cada acesso precisa achar um hash com bits zero, o que trava robôs que ficam chutando.</p>
          </li>
          <li>
            <strong>Frase de recuperação com dígito verificador.</strong>
            <p>As 24 palavras seguem o padrão BIP39 em português: se você errar uma palavra, o cofre percebe antes de tentar abrir.</p>
          </li>
          <li>
            <strong>Duas cifras, uma dentro da outra.</strong>
            <p>O Bitcoin não cifra dados. Seu backup é cifrado com XChaCha20-Poly1305 e, por cima, AES-256-GCM, com chaves independentes: se uma cifra um dia cair, a outra segura.</p>
          </li>
          <li>
            <strong>Sem curva elíptica no caminho.</strong>
            <p>As chaves do Bitcoin usam ECDSA, que um computador quântico grande quebraria. No cofre tudo é simétrico de 256 bits, o que mantém cerca de 128 bits de segurança mesmo contra esse cenário.</p>
          </li>
          <li>
            <strong>Tamanho escondido.</strong>
            <p>Antes de cifrar, o backup é preenchido (padmé), então quem vê o servidor não descobre quanto você guardou.</p>
          </li>
        </ul>
      </article>
    </section>
  );
}

/* ----------------------------------------------------------------- hash e avalanche */
function Hash() {
  const [texto, setTexto] = useState("MAXIMUS");
  const [hash, setHash] = useState("");
  const [vizinho, setVizinho] = useState("");
  useEffect(() => {
    const h = sha256Hex(texto);
    // mesma mensagem com o último caractere trocado (ou um ponto, se vazia)
    const alt = texto.length ? texto.slice(0, -1) + String.fromCharCode(texto.charCodeAt(texto.length - 1) ^ 1) : ".";
    setHash(h);
    setVizinho(sha256Hex(alt));
  }, [texto]);
  const dif = hash && vizinho ? difereEm(hash, vizinho) : 0;
  return (
    <article className="cartao-conexao">
      <header>
        <h3>1. Hash: a impressão digital de qualquer texto</h3>
      </header>
      <p>O SHA-256 transforma qualquer texto num código de 64 dígitos. É um caminho só de ida: não dá para voltar ao texto. Troque uma letra e veja o efeito avalanche — quase tudo muda.</p>
      <label className="campo-cripto">
        <span>Seu texto</span>
        <input value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={200} aria-label="Texto para gerar o hash" />
      </label>
      <p className="hash-saida" aria-label="Hash do texto">{hash}</p>
      <p className="hash-nota">
        Com o último caractere trocado, <b>{dif}</b> dos 64 dígitos ficam diferentes:
      </p>
      <p className="hash-saida fraco">
        {vizinho.split("").map((ch, i) => (
          <span key={i} className={hash[i] !== ch ? "muda" : ""}>{ch}</span>
        ))}
      </p>
    </article>
  );
}

/* ----------------------------------------------------------------- mineração */
function Mineracao() {
  const [bits, setBits] = useState(16);
  const [rodando, setRodando] = useState(false);
  const [tentativas, setTentativas] = useState(0);
  const [resultado, setResultado] = useState<{ nonce: number; hash: string; ms: number; taxa: number } | null>(null);
  const parar = useRef(false);
  useEffect(() => () => { parar.current = true; }, []); // sair da tela interrompe a mineração

  async function minerar() {
    setRodando(true);
    setResultado(null);
    setTentativas(0);
    parar.current = false;
    const base = `MAXIMUS bloco #1 • ${new Date().toISOString().slice(0, 10)} • `;
    const t0 = performance.now();
    let nonce = 0;
    // lotes de 20 mil hashes: a tela respira entre um lote e outro e o contador sobe
    for (;;) {
      for (let i = 0; i < 20_000; i++, nonce++) {
        const h = sha256(enc.encode(base + nonce));
        if (bitsZero(h) >= bits) {
          const ms = performance.now() - t0;
          setResultado({ nonce, hash: hexDe(h), ms, taxa: Math.round((nonce + 1) / Math.max(ms / 1000, 0.001)) });
          setTentativas(nonce + 1);
          setRodando(false);
          return;
        }
      }
      setTentativas(nonce);
      if (parar.current) {
        setRodando(false);
        return;
      }
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  return (
    <article className="cartao-conexao">
      <header>
        <h3>2. Mineração: provar que você trabalhou</h3>
      </header>
      <p>Minerar é procurar um número (nonce) que faça o hash do bloco começar com vários zeros. Não há atalho: só tentando. Quanto mais zeros você exige, mais difícil fica — essa é a trava que protege a rede e o seu cofre.</p>
      <label className="campo-cripto">
        <span>Dificuldade: {bits} bits zero à frente</span>
        <input type="range" min={8} max={22} value={bits} onChange={(e) => setBits(Number(e.target.value))} disabled={rodando} aria-label="Dificuldade em bits" />
      </label>
      <div className="botoes">
        {!rodando ? (
          <button className="ask" onClick={minerar}>Minerar um bloco</button>
        ) : (
          <button className="ask fraco" onClick={() => (parar.current = true)}>Parar</button>
        )}
        <span className="contador" aria-live="polite">{tentativas.toLocaleString("pt-BR")} tentativas</span>
      </div>
      {resultado && (
        <>
          <p className="hash-saida">
            {resultado.hash.split("").map((ch, i) => (
              <span key={i} className={ch === "0" && resultado.hash.slice(0, i).split("").every((x) => x === "0") ? "zero" : ""}>{ch}</span>
            ))}
          </p>
          <p className="hash-nota">
            Achado com o nonce <b>{resultado.nonce.toLocaleString("pt-BR")}</b> em {(resultado.ms / 1000).toFixed(2)} s · {resultado.taxa.toLocaleString("pt-BR")} hashes/s no seu aparelho.
          </p>
        </>
      )}
    </article>
  );
}

/* ----------------------------------------------------------------- senha e frase */
function Senha() {
  const [medindo, setMedindo] = useState(false);
  const [ms, setMs] = useState<number | null>(null);
  const [frase, setFrase] = useState<string | null>(null);

  async function medir() {
    setMedindo(true);
    const t0 = performance.now();
    await mestreDaSenha("demonstracao", "uma senha de exemplo bem longa");
    setMs(performance.now() - t0);
    setMedindo(false);
  }

  return (
    <article className="cartao-conexao">
      <header>
        <h3>3. Sua senha e a frase de recuperação</h3>
      </header>
      <p>No cofre, a sua senha passa por Argon2id: cada tentativa gasta {ARGON.memoryMiB} MiB de memória e um tempinho de CPU. Para você é uma vez só; para quem tenta adivinhar milhões de senhas, é tempo e dinheiro demais.</p>
      <div className="botoes">
        <button className="ask" onClick={medir} disabled={medindo}>{medindo ? "Medindo…" : "Medir no meu aparelho"}</button>
        {ms !== null && <span className="contador">≈ {Math.round(ms)} ms por tentativa · {ARGON.memoryMiB} MiB</span>}
      </div>
      {ms !== null && (
        <p className="hash-nota">
          A um bilhão de tentativas, isso são <b>{(((ms / 1000) * 1e9) / 86400).toLocaleString("pt-BR", { maximumFractionDigits: 0 })}</b> dias de um aparelho como o seu — só para o ataque mais ingênuo.
        </p>
      )}
      <p>Se você esquecer a senha, a frase de 24 palavras reabre o cofre. Veja um exemplo de como ela é (gerada agora, só para ilustrar — não é a sua):</p>
      <div className="botoes">
        <button className="ask fraco" onClick={() => setFrase(novaSemente().frase)}>Gerar frase de exemplo</button>
      </div>
      {frase && (
        <ol className="frase-recup" aria-label="Exemplo de frase de recuperação">
          {frase.split(" ").map((p, i) => (
            <li key={i}>{p}</li>
          ))}
        </ol>
      )}
    </article>
  );
}
