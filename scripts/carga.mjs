#!/usr/bin/env node
/**
 * Teste de carga e desempenho NÃO destrutivo, só contra um servidor seu (padrão http://localhost:3000).
 * Mede latência (p50/p95/p99), vazão e a distribuição de status por rota, em níveis crescentes de concorrência,
 * e grava relatorios/carga-<data>.json. Não chama provedor de IA (usa mensagens que o cérebro local responde).
 * É medição de UMA máquina e UM processo: não é a capacidade de produção.
 * Uso: npm start  (outro terminal)  node scripts/carga.mjs http://localhost:3000 [--s=8]
 */
import http from "node:http";
import { mkdirSync, writeFileSync } from "node:fs";

const alvo = new URL(process.argv.slice(2).find((a) => !a.startsWith("--")) ?? "http://localhost:3000");
const segundos = Number((process.argv.find((a) => a.startsWith("--s=")) ?? "--s=8").slice(4));
const NIVEIS = [1, 4, 16, 32];
const corpo = JSON.stringify({ mode: "jarvis", messages: [{ role: "user", content: "quanto é 12*12?" }] });

const rotas = [
  { nome: "GET /", req: () => ({ method: "GET", path: "/", headers: {} }) },
  { nome: "POST /api/chat (conta exata, local)", req: () => ({ method: "POST", path: "/api/chat", headers: { "content-type": "application/json", origin: alvo.origin, "content-length": Buffer.byteLength(corpo) }, body: corpo }) },
];

const um = ({ method, path, headers, body }) =>
  new Promise((resolve) => {
    const t0 = performance.now();
    const r = http.request({ host: alvo.hostname, port: alvo.port, method, path, headers }, (res) => {
      res.resume();
      res.on("end", () => resolve({ ms: performance.now() - t0, status: res.statusCode }));
    });
    r.on("error", () => resolve({ ms: performance.now() - t0, status: 0 }));
    r.setTimeout(15_000, () => r.destroy());
    r.end(body);
  });

const pct = (xs, p) => (xs.length ? xs[Math.min(xs.length - 1, Math.floor((p / 100) * xs.length))] : 0);
const resultados = [];
for (const rota of rotas) {
  for (const n of NIVEIS) {
    const fim = Date.now() + segundos * 1000;
    const amostras = [];
    await Promise.all(Array.from({ length: n }, async () => { while (Date.now() < fim) amostras.push(await um(rota.req())); }));
    const ms = amostras.map((a) => a.ms).sort((a, b) => a - b);
    const status = {};
    for (const a of amostras) status[a.status] = (status[a.status] ?? 0) + 1;
    const linha = { rota: rota.nome, concorrencia: n, requisicoes: amostras.length, porSegundo: +(amostras.length / segundos).toFixed(1), p50: +pct(ms, 50).toFixed(1), p95: +pct(ms, 95).toFixed(1), p99: +pct(ms, 99).toFixed(1), status };
    resultados.push(linha);
    console.log(`${rota.nome} · ${n} simultâneas: ${linha.porSegundo}/s · p50 ${linha.p50} ms · p95 ${linha.p95} ms · status ${JSON.stringify(status)}`);
  }
}
mkdirSync("relatorios", { recursive: true });
const arq = `relatorios/carga-${new Date().toISOString().slice(0, 10)}.json`;
writeFileSync(arq, JSON.stringify({ data: new Date().toISOString(), alvo: alvo.origin, segundosPorNivel: segundos, ambiente: { node: process.version, cpus: (await import("node:os")).cpus().length }, aviso: "uma máquina, um processo; limites de taxa (429) são parte do resultado; não é capacidade de produção", resultados }, null, 2));
console.log(`\nGravado em ${arq}`);
