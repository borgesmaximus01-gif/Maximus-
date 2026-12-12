#!/usr/bin/env node
// Narração com voz sintética ABERTA, no seu computador. Custo zero, nada sai da máquina.
//
// Uso:
//   node scripts/voz-local.mjs <pasta-do-pacote> [--motor espeak|piper] [--modelo caminho.onnx]
//
// A pasta é a que sai do zip do pacote de publicação (tem narracao.txt, legendas.srt e legendas.vtt).
// O script lê o idioma do manifesto.json, gera narracao.wav, MEDE a duração real do áudio e grava
// legendas.ajustadas.srt/.vtt com os tempos esticados para essa duração (os tempos do pacote são estimativas).
//
// Motores:
//   espeak  -> espeak-ng (GPL, aberto). Voz robótica, mas funciona em qualquer idioma e foi o testado no repositório.
//   piper   -> Piper (aberto) com um modelo .onnx que VOCÊ baixou; a licença de cada voz é da própria voz: confira antes de usar em canal.
// Nenhum arquivo de voz é baixado por este script.
import { spawnSync, spawn } from "node:child_process";
import { readFileSync, writeFileSync, existsSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

const ESPEAK = { pt: "pt-br", en: "en-us", es: "es" };

function arg(nome, padrao) {
  const i = process.argv.indexOf(nome);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : padrao;
}
const pasta = process.argv[2] && !process.argv[2].startsWith("--") ? resolve(process.argv[2]) : null;
if (!pasta || !existsSync(pasta) || !statSync(pasta).isDirectory()) {
  console.error("Uso: node scripts/voz-local.mjs <pasta-do-pacote> [--motor espeak|piper] [--modelo caminho.onnx]");
  process.exit(2);
}
const motor = arg("--motor", "espeak");
const manifesto = JSON.parse(readFileSync(join(pasta, "manifesto.json"), "utf8"));
const idioma = manifesto.idioma;
if (!ESPEAK[idioma]) {
  console.error(`Idioma desconhecido no manifesto: ${idioma}`);
  process.exit(2);
}
const texto = readFileSync(join(pasta, "narracao.txt"), "utf8");
const wav = join(pasta, "narracao.wav");

function executar(cmd, args, entrada) {
  return new Promise((res, rej) => {
    const p = spawn(cmd, args, { stdio: ["pipe", "inherit", "inherit"] });
    p.on("error", (e) => rej(new Error(`Não consegui executar "${cmd}": ${e.message}. Instale o programa e tente de novo.`)));
    p.on("close", (c) => (c === 0 ? res() : rej(new Error(`${cmd} terminou com erro ${c}`))));
    p.stdin.end(entrada);
  });
}

if (motor === "espeak") {
  await executar("espeak-ng", ["-v", ESPEAK[idioma], "-s", "150", "-w", wav, "--stdin"], texto);
} else if (motor === "piper") {
  const modelo = arg("--modelo", "");
  if (!modelo || !existsSync(modelo)) {
    console.error("Para o Piper, informe --modelo com o caminho do arquivo .onnx da voz (no idioma do pacote).");
    process.exit(2);
  }
  await executar("piper", ["--model", resolve(modelo), "--output_file", wav], texto);
} else {
  console.error(`Motor desconhecido: ${motor}`);
  process.exit(2);
}

// duração real a partir do cabeçalho do WAV (PCM)
const b = readFileSync(wav);
if (b.toString("ascii", 0, 4) !== "RIFF" || b.toString("ascii", 8, 12) !== "WAVE") throw new Error("A saída não é um WAV válido.");
let pos = 12, taxaBytes = 0, dados = 0;
while (pos + 8 <= b.length) {
  const id = b.toString("ascii", pos, pos + 4);
  let tam = b.readUInt32LE(pos + 4);
  if (id === "fmt ") taxaBytes = b.readUInt32LE(pos + 16);
  if (id === "data") {
    if (tam === 0xffffffff || pos + 8 + tam > b.length) tam = b.length - pos - 8;
    dados = tam;
    break;
  }
  pos += 8 + tam + (tam % 2);
}
if (!taxaBytes || !dados) throw new Error("Não consegui medir a duração do áudio.");
const duracao = Math.round((dados / taxaBytes) * 100) / 100;

// estica os tempos das legendas para a duração medida
const ultimo = (txt, re) => {
  let max = 0, m;
  while ((m = re.exec(txt))) max = Math.max(max, seg(m[1]), seg(m[2]));
  return max;
};
const seg = (t) => {
  const [h, mi, rest] = t.split(":");
  const [s, ms] = rest.replace(",", ".").split(".");
  return Number(h) * 3600 + Number(mi) * 60 + Number(s) + Number(ms) / 1000;
};
const fmt = (x, sep) => {
  const t = Math.round(x * 1000);
  const p = (n, w = 2) => String(n).padStart(w, "0");
  return `${p(Math.floor(t / 3600000))}:${p(Math.floor((t % 3600000) / 60000))}:${p(Math.floor((t % 60000) / 1000))}${sep}${p(t % 1000, 3)}`;
};
for (const [nome, sep] of [["legendas.srt", ","], ["legendas.vtt", "."]]) {
  const arq = join(pasta, nome);
  if (!existsSync(arq)) continue;
  const txt = readFileSync(arq, "utf8");
  const re = /(\d{2}:\d{2}:\d{2}[.,]\d{3}) --> (\d{2}:\d{2}:\d{2}[.,]\d{3})/g;
  const fim = ultimo(txt, re);
  if (!fim) continue;
  const k = duracao / fim;
  re.lastIndex = 0;
  writeFileSync(join(pasta, nome.replace("legendas.", "legendas.ajustadas.")), txt.replace(re, (_m, a, c) => `${fmt(seg(a) * k, sep)} --> ${fmt(seg(c) * k, sep)}`));
}
writeFileSync(join(pasta, "voz.json"), JSON.stringify({ motor, idioma, arquivo: "narracao.wav", duracaoS: duracao }, null, 1));
console.log(`Pronto: ${wav}\nDuração medida: ${duracao} s. Informe este valor no MAXIMUS (Fábrica › Produção › Voz) e registre o arquivo como produzido.`);
