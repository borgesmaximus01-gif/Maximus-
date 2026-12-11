#!/usr/bin/env node
/**
 * Testes de segurança no navegador (Playwright): payloads de XSS por todos os campos, localStorage adulterado,
 * erros de CSP/console e rolagem horizontal no celular. Uso: npm start  +  node scripts/browser-security.mjs http://localhost:3000
 * Requer o pacote "playwright" instalado (global ou local).
 */
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const base = process.argv[2] ?? "http://localhost:3000";
const PAYLOADS = [
  `<img src=x onerror="window.__xss=1">`,
  `<script>window.__xss=1</script>`,
  `"><svg onload="window.__xss=1">`,
  `<iframe srcdoc="<script>parent.__xss=1</script>"></iframe>`,
  `<details open ontoggle="window.__xss=1">x</details>`,
  `[clique](javascript:window.__xss=1)`,
  `<a href="javascript:window.__xss=1">x</a>`,
  `![p](https://evil.test/pixel.png)`,
  `{{constructor.constructor('window.__xss=1')()}}`,
  `<style>@import url(//evil.test/x.css)</style><meta http-equiv="refresh" content="0;url=//evil.test">`,
  "$\\href{javascript:window.__xss=1}{clique}$ e $<img src=x onerror=window.__xss=1>$",
  "$$\\htmlClass{x}{\\unicode{1}} \\input{/etc/passwd}$$",
  "```html\n<script>window.__xss=1</script><img src=x onerror=window.__xss=1>\n```",
  "```js\n</code></pre><img src=//evil.test/p.png onerror=window.__xss=1>\n```",
];

let pass = 0;
const falhas = [];
const ok = (nome, cond, extra = "") => {
  if (cond) {
    pass++;
    console.log(`  ok   ${nome}`);
  } else {
    falhas.push(nome);
    console.log(`  FAIL ${nome} ${extra}`);
  }
};

const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });

async function fresh(viewport = { width: 1280, height: 860 }) {
  const ctx = await browser.newContext({ viewport });
  ctx.setDefaultTimeout(90_000); // WebGL por software (SwiftShader) deixa cada clique lento; o tempo maior evita falso alarme
  const page = await ctx.newPage();
  const problemas = [];
  const externos = [];
  page.on("console", (m) => {
    if (m.type() === "error" && !/Failed to load resource/.test(m.text())) problemas.push(m.text());
  });
  page.on("pageerror", (e) => problemas.push("PAGEERROR " + e.message));
  page.on("request", (r) => {
    const u = new URL(r.url());
    if (!["localhost", "127.0.0.1"].includes(u.hostname) && u.protocol.startsWith("http")) externos.push(r.url());
  });
  return { ctx, page, problemas, externos };
}

/** Procura sinais de XSS bem-sucedido no DOM. */

/** Abre uma tela pelo menu único: Conversa e Perfil são abas do console; o resto fica dentro dos grupos do menu. */
const NO_MENU = {
  Hoje: ["Rotina", "Hoje"],
  Império: ["Império", "Sede e agentes"],
  Conexões: ["Império", "Conexões"],
  Aula: ["Aprendizado", "Aula"],
  Biblioteca: ["Aprendizado", "Biblioteca"],
  Pesquisa: ["Aprendizado", "Pesquisa"],
  Criptografia: ["Aprendizado", "Criptografia"],
  Estúdio: ["Oficina", "Estúdio 3D"],
  Mídia: ["Oficina", "Mídia"],
  Câmera: ["Oficina", "Câmera"],
  Lab: ["Oficina", "Laboratório"],
  Cérebro: ["Oficina", "Cérebro"],
};
async function abrir(page, nome) {
  if (!NO_MENU[nome]) return page.getByRole("tab", { name: nome, exact: true }).click();
  const [grupo, item] = NO_MENU[nome];
  const menu = page.getByRole("navigation", { name: "Menu" });
  const cab = menu.getByRole("button", { name: new RegExp(`^${grupo}\\b`) });
  if ((await cab.getAttribute("aria-expanded")) === "false") await cab.click();
  await menu.getByRole("button", { name: item, exact: true }).click();
}
const TELAS = ["Conversa", "Hoje", "Império", "Conexões", "Aula", "Estúdio", "Lab", "Pesquisa", "Biblioteca", "Criptografia", "Mídia", "Câmera", "Cérebro", "Perfil"];

const vereditoXss = (page) =>
  page.evaluate(() => ({
    exec: window.__xss === 1 || parent.__xss === 1,
    js: [...document.querySelectorAll("a[href]")].filter((a) => /^\s*javascript:/i.test(a.getAttribute("href"))).length,
    img: [...document.querySelectorAll("img")].filter((i) => /evil\.test/.test(i.src)).length,
    inline: document.querySelectorAll("script:not([src]):not([nonce])").length,
    iframes: document.querySelectorAll("iframe").length,
    handlers: [...document.querySelectorAll("*")].filter((e) => [...e.attributes].some((a) => /^on/i.test(a.name))).length,
  }));

console.log("\nXSS por todos os campos de entrada");
{
  const { ctx, page, problemas, externos } = await fresh();
  await page.goto(base);
  await page.waitForTimeout(2500);
  const cmd = page.getByLabel("Comando ou mensagem");
  for (const [i, p] of PAYLOADS.entries()) {
    await cmd.fill(p); // conversa
    await cmd.press("Enter");
    await page.waitForTimeout(450);
    await cmd.fill(`adicione tarefa ${p} amanhã`); // agenda
    await cmd.press("Enter");
    await cmd.fill(`adicione meta ${p}`); // metas
    await cmd.press("Enter");
  }
  await page.waitForTimeout(1500);
  for (const tab of TELAS) {
    await abrir(page, tab);
    await page.waitForTimeout(tab === "Cérebro" ? 1500 : 250);
  }
  await abrir(page, "Perfil");
  await page.getByLabel("Como devo te chamar?").fill(PAYLOADS[0]);
  await abrir(page, "Pesquisa");
  await page.getByLabel("Buscar em biblioteca, conversas e metas").fill(PAYLOADS[1]);
  await abrir(page, "Biblioteca");
  await page.getByRole("button", { name: "Clássicos e Internet Archive" }).click();
  await page.getByLabel("Buscar no Internet Archive").fill(PAYLOADS[2]);
  await page.getByRole("button", { name: "Procurar", exact: true }).click();
  await page.waitForTimeout(3000);
  // controle positivo: o texto hostil chegou ao app e aparece como TEXTO, não como marcação
  await abrir(page, "Hoje");
  const dia = page.locator(".week button").nth(1);
  await dia.click();
  const textoNoDom = await page.locator(".tasks, .goals").allInnerTexts();
  ok("controle: payloads entraram no app e aparecem como texto literal", textoNoDom.join(" ").includes("window.__xss=1"), textoNoDom.join(" ").slice(0, 120));
  const v = await vereditoXss(page);
  ok(`${PAYLOADS.length} payloads em conversa, tarefa, meta, nome, pesquisa e busca: nada executou`, !v.exec);
  ok("nenhum link javascript: no DOM", v.js === 0);
  ok("nenhuma imagem externa carregada pelo markdown", v.img === 0 && externos.filter((u) => /evil\.test/.test(u)).length === 0, externos.join(","));
  ok("nenhum script inline sem nonce, iframe ou atributo on*", v.inline === 0 && v.iframes === 0 && v.handlers === 0, JSON.stringify(v));
  ok("nenhuma requisição para outro domínio", externos.length === 0, externos.join(","));
  ok("sem erros de console/CSP", problemas.length === 0, problemas.join(" | "));
  await ctx.close();
}

console.log("\nlocalStorage adulterado");
{
  const casos = {
    "JSON quebrado": ["{nao-e-json", "{{{"],
    "tipos errados": [JSON.stringify({ profile: "x", xp: "muito", tarefas: "nao" }), JSON.stringify({ chats: 5 })],
    "payloads nos dados": [
      JSON.stringify({ profile: { nome: PAYLOADS[0] }, history: {}, custom: {}, goals: [], tarefas: [{ id: "a", texto: PAYLOADS[1], data: "2026-12-10", prio: 2, feito: false }], aulas: {}, agente: "max", favoritos: [], roda: {}, xp: 0, voice: false }),
      JSON.stringify({ moderno: { jarvis: [{ role: "assistant", content: PAYLOADS[2] }] } }),
    ],
    "protótipo": [`{"__proto__":{"admin":true},"profile":{},"xp":1}`, `{"constructor":{"prototype":{"x":1}}}`],
    "campo enorme": [JSON.stringify({ profile: { nome: "a".repeat(5_000_000) } })],
    "cena 3D adulterada": [JSON.stringify({ profile: {}, history: {}, custom: {}, goals: [], tarefas: [], aulas: {}, estudio: [{ id: "o-aaaa", forma: "<img src=x onerror=window.__xss=1>", cor: "url(javascript:1)", pos: [1e9, 0, 0], esc: -5 }], agente: "max", favoritos: [], roda: {}, xp: 0, voice: false })],
    "raciocínio adulterado": [JSON.stringify({ profile: {}, history: {}, custom: {}, goals: [], tarefas: [], aulas: {}, agente: "max", favoritos: [], roda: {}, xp: 0, voice: false }), JSON.stringify({ jarvis: [{ role: "assistant", content: "ok", pensamento: PAYLOADS[1] + PAYLOADS[0] }, { role: "assistant", content: "x", pensamento: "a".repeat(9000) }] })],
    "agente inválido": [JSON.stringify({ profile: {}, history: {}, custom: {}, goals: [], tarefas: [], aulas: {}, agente: "<img src=x>", favoritos: [], roda: {}, xp: 0, voice: false })],
  };
  for (const [nome, [estado, chats]] of Object.entries(casos)) {
    const { ctx, page, problemas } = await fresh();
    await page.addInitScript(([e, c]) => {
      localStorage.setItem("maximus.v1", e);
      if (c) localStorage.setItem("maximus.chats.v1", c);
    }, [estado, chats ?? null]);
    await page.goto(base);
    await page.waitForTimeout(2200);
    const v = await vereditoXss(page);
    const vivo = await page.getByLabel("Comando ou mensagem").isVisible();
    const polu = await page.evaluate(() => ({}).admin === undefined && ({}).x === undefined);
    await abrir(page, "Hoje");
    await abrir(page, "Conversa");
    ok(`${nome}: o app abre, nada executa e o protótipo segue limpo`, vivo && !v.exec && v.js === 0 && v.handlers === 0 && polu, JSON.stringify(v));
    ok(`${nome}: sem erros de console`, problemas.length === 0, problemas.join(" | "));
    await ctx.close();
  }
}

console.log("\nMeus documentos (arquivo hostil)");
{
  const { mkdtempSync, writeFileSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const dir = mkdtempSync(join(tmpdir(), "maximus-docs-"));
  const hostil = join(dir, "hostil.md");
  writeFileSync(hostil, `# Titulo\n\nmemoria forte ${PAYLOADS.join(" ")}\n`);
  const exe = join(dir, "malware.exe");
  writeFileSync(exe, "MZ");
  const { ctx, page, problemas, externos } = await fresh();
  await page.goto(base);
  await page.waitForTimeout(2200);
  await abrir(page, "Biblioteca");
  await page.getByRole("button", { name: "Meus documentos" }).click();
  await page.locator("input[type=file]").setInputFiles([hostil, exe]);
  await page.waitForTimeout(1500);
  const aviso = await page.locator(".note[role=status]").first().innerText();
  ok("importa o .md hostil e recusa o .exe", /hostil\.md: importado/.test(aviso) && /malware\.exe: Formato não aceito/.test(aviso), aviso);
  await page.getByLabel("Buscar nos meus documentos").fill("memoria forte");
  await page.waitForTimeout(400);
  const v = await vereditoXss(page);
  const texto = (await page.locator(".trecho").allInnerTexts()).join(" ");
  ok("controle: o HTML hostil aparece como texto", texto.includes("<script>"), texto.slice(0, 100));
  ok("nada executou e nenhum elemento perigoso entrou no DOM", !v.exec && v.js === 0 && v.img === 0 && v.iframes === 0 && v.handlers === 0 && v.inline === 0, JSON.stringify(v));
  ok("sem requisição externa nem erro de console", externos.length === 0 && problemas.length === 0, [...externos, ...problemas].join(" | "));
  await ctx.close();
}

console.log("\nConversa em fluxo com conteúdo hostil");
{
  const { ctx, page, problemas, externos } = await fresh();
  const linhas = [
    { t: "e", n: "rascunho" },
    { t: "r", s: PAYLOADS[0] },
    { t: "d", s: PAYLOADS[2] },
    { t: "e", n: "revisao" },
    { t: "a", s: PAYLOADS[1] + " " + PAYLOADS[10] },
    { t: "fim", text: PAYLOADS[1] + " " + PAYLOADS[10] + " " + PAYLOADS[12], source: "llm" },
  ];
  await page.route("**/api/chat/stream", (r) => r.fulfill({ status: 200, contentType: "application/x-ndjson", body: linhas.map((l) => JSON.stringify(l)).join("\n") + "\n" }));
  await page.goto(base);
  await page.waitForTimeout(2500);
  await page.getByLabel("Comando ou mensagem").fill("como dormir melhor");
  await page.getByLabel("Comando ou mensagem").press("Enter");
  await page.waitForSelector(".log .pensar", { timeout: 10000 }).catch(() => {});
  await page.locator(".log .pensar summary").last().click().catch(() => {});
  const v = await vereditoXss(page);
  const log = await page.locator(".log").innerText();
  ok("controle: o texto hostil do fluxo aparece como texto literal (resposta e painel de raciocínio)", log.includes("<script>") && log.includes("<img src=x onerror"), log.slice(0, 160));
  ok("fluxo com payloads de XSS: nada executou e nenhum elemento perigoso entrou", !v.exec && v.js === 0 && v.img === 0 && v.iframes === 0 && v.handlers === 0 && v.inline === 0, JSON.stringify(v));
  ok("sem requisição externa nem erro de console", externos.length === 0 && problemas.length === 0, [...externos, ...problemas].join(" | "));
  await ctx.close();
}

console.log("\nImagem por IA com resposta hostil");
{
  const { ctx, page, problemas, externos } = await fresh();
  const PNG1 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
  const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="window.__xss=1"><script>window.__xss=1</script></svg>').toString("base64");
  let resposta = { mime: "image/svg+xml", b64: svg };
  await page.route("**/api/imagem", (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(resposta) }));
  await page.goto(base);
  await page.waitForTimeout(2500);
  const pedir = async () => {
    await page.getByLabel("Comando ou mensagem").fill("gere uma imagem de um farol <img src=x onerror=window.__xss=1>");
    await page.getByLabel("Comando ou mensagem").press("Enter");
  };
  await pedir();
  await page.waitForSelector(".img-cartao", { timeout: 10000 }).catch(() => {});
  await page.waitForSelector(".img-erro", { timeout: 10000 }).catch(() => {});
  const erro1 = await page.locator(".img-erro").innerText().catch(() => "");
  ok("mime de SVG vindo do servidor é recusado e nenhum <img> aparece", /não era uma imagem/.test(erro1) && (await page.locator(".img-cartao img").count()) === 0, erro1);
  const textoPrompt = await page.locator(".img-prompt").innerText().catch(() => "");
  ok("controle: o prompt hostil aparece como texto, sem virar elemento", textoPrompt.includes("<img src=x"), textoPrompt);
  await page.getByRole("button", { name: "Fechar" }).click();
  resposta = { mime: "image/png", b64: svg + "<>" };
  await pedir();
  await page.waitForSelector(".img-erro", { timeout: 10000 }).catch(() => {});
  ok("base64 com caracteres fora do alfabeto é recusado", (await page.locator(".img-cartao img").count()) === 0 && (await page.locator(".img-erro").count()) === 1);
  await page.getByRole("button", { name: "Fechar" }).click();
  resposta = { mime: "image/png", b64: PNG1 };
  await pedir();
  await page.waitForSelector(".img-cartao img", { timeout: 10000 }).catch(() => {});
  const src = await page.locator(".img-cartao img").getAttribute("src").catch(() => "");
  ok("imagem válida vira um blob: local (nunca uma URL externa nem data:)", /^blob:/.test(src ?? ""), String(src));
  const foco = await page.evaluate(() => !!document.activeElement?.closest(".img-cartao"));
  ok("o foco entra na janela da imagem", foco);
  await page.keyboard.press("Escape");
  ok("Esc fecha a janela", (await page.locator(".img-cartao").count()) === 0);
  const v = await vereditoXss(page);
  ok("nada executou nem foi persistido no navegador", !v.exec && v.js === 0 && v.handlers === 0 && v.inline === 0 && !(await page.evaluate(() => JSON.stringify(localStorage).includes("iVBOR"))), JSON.stringify(v));
  ok("sem requisição externa nem erro de console", externos.length === 0 && problemas.length === 0, [...externos, ...problemas].join(" | "));
  await ctx.close();
}

console.log("\nMídia (vídeo, áudio e geração) com conteúdo hostil");
{
  const { ctx, page, problemas, externos } = await fresh();
  const HOST = "<img src=x onerror=window.__xss=1>";
  await page.route("**/api/video", (r) => (r.request().method() === "POST" ? r.fulfill({ status: 502, contentType: "application/json", body: JSON.stringify({ error: HOST }) }) : r.continue()));
  await page.goto(base);
  await page.waitForTimeout(2500);
  await abrir(page, "Mídia");
  // arquivos que não são mídia, com extensão de mídia
  await page.getByLabel("Abrir arquivo de vídeo").setInputFiles({ name: "falso.mp4", mimeType: "video/mp4", buffer: Buffer.from("<html><script>window.__xss=1</script></html>") });
  await page.waitForTimeout(1500);
  const nv = await page.locator(".midia-ed .note").first().innerText().catch(() => "");
  ok("arquivo falso com extensão .mp4 é recusado com aviso, sem executar nada", /não consegue abrir|Carregando/.test(nv) && !(await page.evaluate(() => window.__xss === 1)), nv);
  await page.getByRole("button", { name: "Áudio", exact: true }).click();
  await page.getByLabel("Abrir arquivo de áudio").setInputFiles({ name: "falso.wav", mimeType: "audio/wav", buffer: Buffer.from("<script>window.__xss=1</script>".repeat(20)) });
  await page.waitForTimeout(1500);
  const na = await page.locator(".midia-ed .note").nth(1).innerText().catch(() => "");
  ok("áudio falso é recusado com aviso", /Não consegui ler esse áudio/.test(na), na);
  // título hostil sobre um vídeo de verdade (gerado aqui mesmo)
  await page.getByRole("button", { name: "Editar vídeo" }).click();
  await page.evaluate(async () => {
    const c = document.createElement("canvas");
    c.width = 160;
    c.height = 90;
    const g = c.getContext("2d");
    const rec = new MediaRecorder(c.captureStream(10), { mimeType: "video/webm" });
    const partes = [];
    rec.ondataavailable = (e) => partes.push(e.data);
    const fim = new Promise((ok) => (rec.onstop = ok));
    rec.start();
    for (let i = 0; i < 12; i++) {
      g.fillStyle = `hsl(${i * 30} 70% 50%)`;
      g.fillRect(0, 0, 160, 90);
      await new Promise((r) => setTimeout(r, 100));
    }
    rec.stop();
    await fim;
    const dt = new DataTransfer();
    dt.items.add(new File(partes, "real.webm", { type: "video/webm" }));
    const input = document.querySelector('input[aria-label="Abrir arquivo de vídeo"]');
    input.files = dt.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await page.waitForSelector('input[placeholder="Opcional"]', { timeout: 15000 }).catch(() => {});
  await page.getByLabel("Título sobre o vídeo").fill(HOST).catch(() => {});
  await page.waitForTimeout(500);
  const tit = await page.locator(".titulo-video").innerText().catch(() => "");
  const v = await vereditoXss(page);
  ok("controle: o título hostil aparece como texto sobre o vídeo", tit.includes("<img src=x"), tit);
  ok("título hostil: nada executou e nenhum elemento perigoso entrou", !v.exec && v.img === 0 && v.handlers === 0 && v.iframes === 0 && v.inline === 0, JSON.stringify(v));
  // erro hostil vindo do servidor na geração de vídeo
  await page.getByRole("button", { name: "Gerar vídeo", exact: true }).first().click();
  await page.getByLabel("O que acontece no vídeo").fill("um farol");
  await page.getByRole("button", { name: "Gerar vídeo", exact: true }).last().click();
  await page.waitForSelector(".img-erro", { timeout: 10000 }).catch(() => {});
  const er = await page.locator(".img-erro").innerText().catch(() => "");
  const v2 = await vereditoXss(page);
  ok("erro hostil do servidor aparece como texto e não executa", er.includes("<img src=x") && !v2.exec && v2.handlers === 0, er);
  ok("sem requisição externa nem erro de console", externos.length === 0 && problemas.length === 0, [...externos, ...problemas].join(" | "));
  await ctx.close();
}

console.log("\nCérebro (redes neurais e memória) com conteúdo hostil");
{
  const { ctx, page, problemas, externos } = await fresh();
  const HOST = "<img src=x onerror=window.__xss=1>";
  await page.route("**/api/web/busca**", (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ resultados: [{ titulo: HOST, trecho: "<script>window.__xss=1</script>", url: "https://pt.wikipedia.org/wiki/X" }, { titulo: "mau", trecho: "x", url: "javascript:window.__xss=1" }, { titulo: "mau2", trecho: "x", url: "https://evil.test/x" }] }) }));
  await page.route("**/api/web", (r) => (r.request().method() === "POST" ? r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ url: "https://exemplo.org/p", titulo: HOST, texto: `O sono e a memória dependem da regularidade. ${HOST} <script>window.__xss=1</script> Dormir bem melhora o sono e a memória todos os dias. `.repeat(6), links: [{ url: "javascript:window.__xss=1", texto: "mau" }, { url: "https://evil.test/a", texto: HOST }] }) }) : r.continue()));
  await page.goto(base);
  await page.waitForTimeout(2500);
  // registros adulterados direto no IndexedDB: um com url javascript:, outro válido com título hostil
  await page.evaluate(async () => {
    const db = await new Promise((res, rej) => {
      const r = indexedDB.open("maximus-cerebro", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("web", { keyPath: "id" });
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    const tx = db.transaction("web", "readwrite");
    const st = tx.objectStore("web");
    const texto = "Sono e memória: o sono consolida a memória. <img src=x onerror=window.__xss=1> ".repeat(8);
    st.put({ id: "w-aaaaaa11", url: "javascript:window.__xss=1", titulo: "url perigosa", texto, quando: 1 });
    st.put({ id: "w-bbbbbb22", url: "https://exemplo.org/hostil", titulo: "<img src=x onerror=window.__xss=1>", texto, quando: 2 });
    st.put({ id: "../etc/passwd", url: "https://exemplo.org/x", titulo: "id ruim", texto, quando: 3 });
    await new Promise((r) => (tx.oncomplete = r));
  });
  await abrir(page, "Cérebro");
  await page.waitForFunction(() => /conceitos em/.test(document.querySelector(".cerebro .lead")?.textContent ?? ""), null, { timeout: 90000 });
  await page.getByLabel("Pergunte à memória").fill("sono memória");
  await page.locator("form button[type=submit]").first().click();
  await page.waitForSelector(".trechos li", { timeout: 10000 }).catch(() => {});
  const lista = await page.locator(".cerebro .resultado").innerText().catch(() => "");
  ok("controle: o título hostil guardado aparece como texto na memória", lista.includes("<img src=x"), lista.slice(0, 200));
  ok("registro com url javascript: ou id fora do padrão é ignorado", !lista.includes("url perigosa") && !lista.includes("id ruim"), lista.slice(0, 200));
  ok("não existe link javascript: nem para fora, só a fonte https do registro válido", (await page.locator('.cerebro a[href^="javascript:" i]').count()) === 0 && (await page.locator(".cerebro a[href]").evaluateAll((as) => as.every((a) => a.rel.includes("noopener") && /^https:\/\/exemplo\.org\//.test(a.href)))));
  let v = await vereditoXss(page);
  ok("memória com conteúdo hostil: nada executou", !v.exec && v.img === 0 && v.handlers === 0 && v.iframes === 0 && v.inline === 0, JSON.stringify(v));
  // aprender da web: busca e leitura com respostas hostis
  await page.getByRole("button", { name: "Memória", exact: true }).click();
  await page.getByLabel("Assunto ou endereço (https://…)").fill("sono");
  await page.locator(".cerebro form button[type=submit]").first().click();
  await page.waitForSelector(".trechos li", { timeout: 10000 }).catch(() => {});
  const busca = await page.locator(".cerebro .trechos").innerText().catch(() => "");
  ok("resultado de busca hostil aparece como texto; resultados de outro domínio ou javascript: são descartados", busca.includes("<img src=x") && !busca.includes("mau"), busca.slice(0, 200));
  await page.getByRole("button", { name: "Ler e aprender" }).first().click();
  await page.waitForFunction(() => /Li “/.test(document.querySelector(".cerebro")?.textContent ?? ""), null, { timeout: 10000 }).catch(() => {});
  ok("links hostis da página lida viram botões de texto, nunca <a>", (await page.locator(".cerebro .links a").count()) === 0 && (await page.locator(".cerebro .links").first().innerText().catch(() => "")).includes("<img src=x"));
  v = await vereditoXss(page);
  ok("leitura de página hostil: nada executou", !v.exec && v.img === 0 && v.handlers === 0 && v.iframes === 0 && v.inline === 0, JSON.stringify(v));
  // o roteador roda frases hostis sem executar nada
  await page.getByRole("button", { name: "Redes", exact: true }).click();
  await page.getByLabel("Escreva uma frase").fill(`${HOST} treino de pernas`);
  await page.waitForTimeout(700);
  v = await vereditoXss(page);
  ok("roteador neural com frase hostil: nada executou", !v.exec && v.img === 0 && v.handlers === 0, JSON.stringify(v));
  ok("sem requisição externa nem erro de console", externos.length === 0 && problemas.length === 0, [...externos, ...problemas].join(" | "));
  await ctx.close();
}

console.log("\nTrusted Types e CSP em execução");
{
  const { ctx, page, problemas } = await fresh();
  await page.goto(base);
  await page.waitForTimeout(2500);
  const r = await page.evaluate(() => {
    const tenta = (f) => {
      try {
        f();
        return "passou";
      } catch (e) {
        return e.name;
      }
    };
    return {
      html: tenta(() => { document.body.insertAdjacentHTML("beforeend", "<b>x</b>"); }),
      inner: tenta(() => { document.createElement("div").innerHTML = "<img src=x>"; }),
      // (o Playwright liga allowUnsafeEvalBlockedByCSP nas chamadas dele, então eval direto não serve de teste: usa-se texto em setTimeout, que roda depois)
      timerTexto: tenta(() => { window.__e = 0; setTimeout("window.__e = 1", 0); }),
      scriptExterno: tenta(() => { document.createElement("script").src = "https://evil.test/a.js"; }),
      worker: tenta(() => new Worker("https://evil.test/w.js")),
      workerLocal: tenta(() => new Worker("/vendor/pdf.worker.min.js").terminate()),
      attrStyle: (() => { const d = document.createElement("div"); d.setAttribute("style", "color:red"); document.body.append(d); const c = getComputedStyle(d).color; d.remove(); return c; })(),
      cssom: (() => { const d = document.createElement("div"); d.style.setProperty("color", "rgb(1, 2, 3)"); document.body.append(d); const c = getComputedStyle(d).color; d.remove(); return c; })(),
    };
  });
  ok("insertAdjacentHTML/innerHTML com texto puro são bloqueados (Trusted Types)", r.html === "TypeError" && r.inner === "TypeError", JSON.stringify(r));
  await page.waitForTimeout(300);
  const executouTexto = await page.evaluate(() => window.__e === 1);
  ok("código passado como texto (setTimeout com string) é bloqueado", !executouTexto, JSON.stringify(r));
  ok("script e Worker de outra origem são recusados; Worker local segue funcionando", r.scriptExterno === "TypeError" && r.worker === "TypeError" && r.workerLocal === "passou", JSON.stringify(r));
  ok("atributo style injetado por texto não tem efeito; estilo pelo CSSOM funciona", r.attrStyle !== "rgb(255, 0, 0)" && r.cssom === "rgb(1, 2, 3)", JSON.stringify(r));
  const viol = problemas.filter((p) => !/Content Security Policy|Trusted(HTML|Script)|Trusted Type|unsafe-eval/i.test(p));
  ok("o app em si não gerou erros fora dos testes ofensivos acima", viol.length === 0, viol.join(" | "));
  await ctx.close();
}

console.log("\nModo Jarvis (voz)");
{
  const { ctx, page, problemas, externos } = await fresh();
  const falas = [PAYLOADS[0], PAYLOADS[1], PAYLOADS[3]];
  await ctx.addInitScript(`
    window.webkitSpeechRecognition = undefined;
    window.__falas = ${JSON.stringify(falas)};
    window.SpeechRecognition = class { start(){ setTimeout(() => { const t = window.__falas.shift(); if (t) this.onresult && this.onresult({ results: [Object.assign([{ transcript: t }], { isFinal: true })] }); this.onend && this.onend(); }, 250); } stop(){} abort(){} };
    window.__ditas = [];
    Object.defineProperty(window, "speechSynthesis", { value: { speak(u){ window.__ditas.push(u.text); setTimeout(() => u.onend && u.onend({}), 120); }, cancel(){}, getVoices(){ return []; } } });
    window.SpeechSynthesisUtterance = function(t){ this.text = t; };`);
  await page.goto(base);
  await page.waitForTimeout(2500);
  await page.getByRole("button", { name: /Abrir o modo Jarvis|Conversar por voz/ }).click();
  await page.waitForSelector(".jv");
  await page.waitForFunction(() => window.__falas.length === 0 && window.__ditas.length >= 3, null, { timeout: 20000 }).catch(() => {});
  const v = await vereditoXss(page);
  const dentro = await page.evaluate(() => (document.querySelector(".jv")?.innerText ?? "") + " " + document.querySelector(".jv-eu")?.textContent);
  ok("controle: o que foi dito por voz aparece como texto literal no modo Jarvis", /<iframe|<script|<img/.test(dentro), dentro.slice(0, 120));
  ok("voz com payloads de XSS: nada executou e nenhum elemento perigoso entrou", !v.exec && v.js === 0 && v.img === 0 && v.iframes === 0 && v.handlers === 0 && v.inline === 0, JSON.stringify(v));
  const foco = [];
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press("Tab");
    foco.push(await page.evaluate(() => Boolean(document.activeElement?.closest(".jv"))));
  }
  ok("o foco do teclado fica preso dentro do diálogo", foco.every(Boolean));
  await page.keyboard.press("Escape");
  ok("Esc fecha o modo voz", (await page.locator(".jv").count()) === 0);
  ok("sem requisição externa nem erro de console", externos.length === 0 && problemas.length === 0, [...externos, ...problemas].join(" | "));
  await ctx.close();
}

console.log("\nCelular (390x844)");
{
  const { ctx, page } = await fresh({ width: 390, height: 844 });
  await page.goto(base);
  await page.waitForTimeout(2500);
  for (const tab of TELAS) {
    await abrir(page, tab);
    await page.waitForTimeout(tab === "Cérebro" ? 1500 : 250);
    const over = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
    ok(`sem rolagem horizontal em ${tab}`, !over);
  }
  await ctx.close();
}

await browser.close();
console.log(`\n${pass} verificações no navegador, ${falhas.length} falhas.`);
if (falhas.length) {
  console.log("Falhas:\n - " + falhas.join("\n - "));
  process.exit(1);
}
