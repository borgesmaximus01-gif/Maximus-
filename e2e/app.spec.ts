import { expect, test, type Page } from "@playwright/test";
import { spawn, type ChildProcess } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const abrirConexoes = async (page: Page) => {
  await page.goto("/");
  await page.getByRole("button", { name: /^Império/ }).first().click();
  await page.getByRole("button", { name: /Conexões/ }).first().click();
  await expect(page.getByRole("heading", { name: "Conselho de IAs" })).toBeVisible();
};

test("a home carrega sem erro de console nem violação da CSP", async ({ page }) => {
  const erros: string[] = [];
  page.on("console", (m) => m.type() === "error" && erros.push(m.text()));
  page.on("pageerror", (e) => erros.push(e.message));
  await page.goto("/");
  await expect(page.getByRole("textbox", { name: "Comando ou mensagem" })).toBeVisible();
  expect(erros).toEqual([]);
});

test("conversa sem IA configurada: conta exata pelo núcleo local", async ({ page }) => {
  await page.goto("/");
  const caixa = page.getByRole("textbox", { name: "Comando ou mensagem" });
  await caixa.fill("quanto é 8 vezes 7?");
  await caixa.press("Enter");
  await expect(page.getByText("56").first()).toBeVisible({ timeout: 15_000 });
});

test("Ecossistema: nenhum modelo aparece como funcionando sem ter respondido", async ({ page }) => {
  await abrirConexoes(page);
  await expect(page.getByRole("heading", { name: "Ecossistema: modelos e agentes" })).toBeVisible();
  await expect(page.getByText(/0 de \d+ modelos medidos/)).toBeVisible();
  const estados = await page.locator("article:has(h3:text('Ecossistema')) tbody tr td:nth-child(3)").allInnerTexts();
  expect(estados.length).toBeGreaterThanOrEqual(15);
  expect(new Set(estados)).toEqual(new Set(["não testado"]));
  await expect(page.getByText("palpite").first()).toBeVisible();
});

test("métrica real gravada no navegador aparece no painel e zera", async ({ page }) => {
  await abrirConexoes(page);
  const k = "api.groq.com|openai/gpt-oss-120b";
  await page.evaluate((k) => localStorage.setItem("maximus.metricas.v1", JSON.stringify({ [k]: { n: 2, ok: 2, config: 0, limite: 0, queda: 0, vazio: 0, seqFalhas: 0, lat: 2500, latMax: 3000, qn: 1, qual: 1, ultimoOk: 1, ultimoErro: 0, ultimoStatus: 200 } })), k);
  await expect(page.getByText(/1 de \d+ modelos medidos/)).toBeVisible({ timeout: 10_000 });
  await expect(page.locator("tr", { hasText: "GPT-OSS" }).first().getByText("ok (medido)")).toBeVisible();
  await page.getByRole("button", { name: "Zerar medições" }).click();
  await expect(page.getByText(/0 de \d+ modelos medidos/)).toBeVisible();
});

test.describe("motor local (processo Python real)", () => {
  let proc: ChildProcess;
  let token = "";
  test.beforeAll(async () => {
    const dir = mkdtempSync(join(tmpdir(), "motor-"));
    const cfg = join(dir, "c.json");
    const proj = join(dir, "projeto");
    mkdirSync(proj);
    writeFileSync(join(proj, "a.txt"), "olá do projeto");
    writeFileSync(join(proj, ".env"), "SEGREDO=1");
    writeFileSync(cfg, JSON.stringify({ token: "a".repeat(43), porta: 47810, origens: ["http://localhost:3100"], computador: { pastas: [proj], comandos: [["python3", "-c", "print(6*7)"]] }, tarefas: { ligado: true } }));
    proc = spawn(process.env.PYTHON_MOTOR || "python3", ["motor/maximus_motor.py"], { env: { ...process.env, MAXIMUS_MOTOR_CONFIG: cfg }, stdio: "ignore" });
    token = JSON.parse(readFileSync(cfg, "utf8")).token;
    for (let i = 0; i < 30; i++) {
      try {
        if ((await fetch("http://127.0.0.1:47810/saude", { headers: { "x-maximus-motor": token } })).ok) return;
      } catch {
        /* ainda subindo */
      }
      await new Promise((r) => setTimeout(r, 300));
    }
    throw new Error("o motor não subiu");
  });
  test.afterAll(() => proc?.kill());

  test("o card pareia com o motor e mostra só o que ele confirma", async ({ page }) => {
    await abrirConexoes(page);
    const card = page.locator("article:has(h3:text('Motor local'))");
    await expect(card.getByText("Desconectado")).toBeVisible();
    await card.getByLabel("Token do motor").fill(token);
    await card.getByRole("button", { name: "Conectar" }).click();
    await expect(card.getByText("Conectado", { exact: true })).toBeVisible({ timeout: 15_000 });
    await expect(card.locator("li", { hasText: "OpenJarvis" })).toContainText(/instalado|não instalado/);
    await expect(card.locator("li", { hasText: "DSPy" })).toContainText(/instalado|não instalado/);
    await expect(card.getByText("sem chave").first()).toBeVisible();
    // sem Ollama nem chave aqui, o teste não inventa modelo: diz que não há
    await card.getByRole("button", { name: "Testar modelos locais" }).click();
    await expect(card.getByRole("status")).toContainText(/Nenhum modelo local/, { timeout: 15_000 });
  });

  test("nós externos: lista a cota e diz a verdade quando não há chave no PC", async ({ page }) => {
    await abrirConexoes(page);
    const motor = page.locator("article:has(h3:text('Motor local'))");
    await motor.getByLabel("Token do motor").fill(token);
    await motor.getByRole("button", { name: "Conectar" }).click();
    await expect(motor.getByText("Conectado", { exact: true })).toBeVisible({ timeout: 15_000 });
    const n = page.getByLabel("Nós externos");
    await expect(n).toContainText("nvidia", { timeout: 15_000 });
    await expect(n).toContainText("sem chave (defina NVIDIA_API_KEY)");
    await expect(n).toContainText("OpenRouter: modelos ':free'");
    await n.getByLabel("Pergunta ao modelo grande").fill("Quanto é 2+2?");
    await n.getByRole("button", { name: "Perguntar" }).click();
    await expect(n.getByRole("alert")).toContainText("Nenhum nó tem chave");
  });

  test("tarefas persistentes: o trabalhador executa em segundo plano e, sem modelo local, falha com a causa real", async ({ page }) => {
    await abrirConexoes(page);
    const motor = page.locator("article:has(h3:text('Motor local'))");
    await motor.getByLabel("Token do motor").fill(token);
    await motor.getByRole("button", { name: "Conectar" }).click();
    await expect(motor.getByText("Conectado", { exact: true })).toBeVisible({ timeout: 15_000 });
    const t = page.getByLabel("Tarefas persistentes");
    await expect(t).toContainText("Trabalhador em segundo plano ligado", { timeout: 15_000 });
    await t.getByLabel("Objetivo da tarefa").fill("Resumo de teste");
    await t.getByLabel("Passos (um por linha)").fill("Escreva uma frase\nResuma a frase");
    await t.getByRole("button", { name: "Criar tarefa" }).click();
    const g = t.getByRole("group", { name: "Tarefa Resumo de teste" });
    await expect(g).toContainText(/falhou/, { timeout: 30_000 });
    await expect(g).toContainText("nenhum modelo local disponível");
  });

  test("Max no computador: lista (sem segredos), executa só com aprovação e PARAR trava tudo", async ({ page }) => {
    await abrirConexoes(page);
    const motor = page.locator("article:has(h3:text('Motor local'))");
    await motor.getByLabel("Token do motor").fill(token);
    await motor.getByRole("button", { name: "Conectar" }).click();
    await expect(motor.getByText("Conectado", { exact: true })).toBeVisible({ timeout: 15_000 });
    const pc = page.getByLabel("Max no computador");
    await expect(pc.getByRole("status").first()).toHaveText("Ocioso", { timeout: 15_000 });
    await pc.getByRole("button", { name: "Propor" }).click(); // listar "."
    await expect(pc.getByLabel("Resultado")).toContainText("a.txt");
    await expect(pc.getByLabel("Resultado")).not.toContainText(".env");
    await pc.getByLabel("Ação").selectOption("executar");
    await pc.getByRole("button", { name: "Propor" }).click();
    const pedido = pc.getByRole("group", { name: /Pedido: executar/ });
    await expect(pedido).toBeVisible();
    await expect(pedido.getByRole("button", { name: "Executar" })).toHaveCount(0); // sem aprovar, nem aparece
    await pedido.getByRole("button", { name: "Aprovar" }).click();
    await pedido.getByRole("button", { name: "Executar" }).click();
    await expect(pc.getByLabel("Resultado")).toContainText("42");
    await expect(pc.locator("li", { hasText: "aprovado pelo dono" }).first()).toBeVisible({ timeout: 10_000 });
    await pc.getByRole("button", { name: "Parar tudo agora" }).click();
    await expect(pc.getByRole("status").first()).toHaveText("PARADO", { timeout: 10_000 });
    await expect(pc.getByRole("button", { name: "Propor" })).toBeDisabled();
  });

  test("token errado é recusado pelo motor", async ({ page }) => {
    await abrirConexoes(page);
    const card = page.locator("article:has(h3:text('Motor local'))");
    await card.getByLabel("Token do motor").fill("b".repeat(43));
    await card.getByRole("button", { name: "Conectar" }).click();
    await expect(card.getByRole("status")).toContainText(/Token do motor recusado/, { timeout: 15_000 });
  });
});

test("segurança de borda: origem externa e rota de aprovação sem dono são recusadas", async ({ request }) => {
  const corpo = { mode: "jarvis", messages: [{ role: "user", content: "oi" }] };
  expect((await request.post("/api/chat/stream", { data: corpo, headers: { origin: "https://evil.test" } })).status()).toBe(403);
  expect((await request.post("/api/max/aprovar", { data: { agente: "elo", acao: "enviar_mensagem", params: {} }, headers: { origin: "http://localhost:3100" } })).status()).toBe(403);
  expect((await request.get("/api/max/aprovar")).status()).toBe(405);
});

for (const [nome, w, h] of [["celular", 390, 800], ["tablet", 820, 1100], ["desktop", 1440, 900]] as const) {
  test(`sem rolagem horizontal no ${nome}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto("/");
    await expect(page.getByRole("textbox", { name: "Comando ou mensagem" })).toBeVisible();
    const sobra = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(sobra).toBeLessThanOrEqual(1);
  });
}

test("widgets do painel inicial mostram dados reais ou dizem que não há", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /^Rotina/ }).first().click();
  await page.getByRole("button", { name: "Hoje", exact: true }).click();
  const w = page.getByLabel("Painel inicial");
  await expect(w.getByLabel("Tarefas de hoje")).toBeVisible();
  await expect(w.getByLabel("Estado do ecossistema")).toContainText(/Modelos medidos: 0 de \d+/);
  await expect(w.getByLabel("Estado do ecossistema")).toContainText(/Motor local: (não pareado|verificando)/);
  await expect(w.getByLabel("Métricas medidas")).toContainText("Sem medições ainda");
  await w.getByRole("button", { name: "Rocky" }).click();
  await expect(page.getByRole("textbox", { name: "Comando ou mensagem" })).toBeVisible();
});

for (const [nome, w, h] of [["celular", 390, 800], ["tablet", 820, 1100], ["desktop", 1440, 900]] as const) {
  test(`Conexões e Hoje sem rolagem horizontal no ${nome}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await abrirConexoes(page);
    await expect(page.getByLabel("Max no computador")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
    await page.goto("/");
    await page.getByRole("button", { name: /^Rotina/ }).first().click();
    await page.getByRole("button", { name: "Hoje", exact: true }).click();
    await expect(page.getByLabel("Painel inicial")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
  });
}

test("backup cifrado: baixa arquivo ilegível, não leva segredo e restaura com a senha", async ({ page }) => {
  await abrirConexoes(page);
  await page.evaluate(() => { localStorage.setItem("maximus.cowork.v1", "[]"); localStorage.setItem("maximus.voz.idioma.v1", "es"); localStorage.setItem("maximus.conselho.v1", '{"chave":"SEGREDO-DE-IA"}'); });
  const card = page.locator("article:has(h3:text('Backup cifrado'))");
  await card.getByLabel("Senha do backup").fill("uma frase longa e boa 2026");
  const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 60_000 }), card.getByRole("button", { name: "Criar backup" }).click()]);
  const caminho = join(mkdtempSync(join(tmpdir(), "bk-")), "b.json");
  await dl.saveAs(caminho);
  const bruto = readFileSync(caminho, "utf8");
  expect(JSON.parse(bruto).maximus).toBe("backup");
  expect(bruto).not.toContain("SEGREDO-DE-IA");
  expect(bruto).not.toContain("maximus.voz");
  await expect(card.getByRole("status")).toContainText(/Backup salvo/);
  await page.evaluate(() => localStorage.removeItem("maximus.voz.idioma.v1"));
  await card.getByLabel("Arquivo de backup").setInputFiles(caminho);
  await card.getByLabel("Senha para restaurar").fill("senha errada mesmo assim");
  await card.getByRole("button", { name: "Restaurar" }).click();
  await expect(card.getByRole("status")).toContainText(/Senha errada/, { timeout: 60_000 });
  await card.getByLabel("Senha para restaurar").fill("uma frase longa e boa 2026");
  await card.getByRole("button", { name: "Restaurar" }).click();
  await expect(card.getByRole("status")).toContainText(/Restaurado/, { timeout: 60_000 });
  expect(await page.evaluate(() => localStorage.getItem("maximus.voz.idioma.v1"))).toBe("es");
});

test("Vibe Coder: escolhe uma pasta e mostra o impacto de mudar um arquivo", async ({ page }) => {
  const raiz = mkdtempSync(join(tmpdir(), "proj-"));
  const proj = join(raiz, "meuprojeto");
  mkdirSync(join(proj, "src"), { recursive: true });
  mkdirSync(join(proj, "tests"));
  writeFileSync(join(proj, "src", "base.ts"), "export const x = 1;");
  writeFileSync(join(proj, "src", "uso.ts"), 'import { x } from "./base"; export const y = x;');
  writeFileSync(join(proj, "tests", "uso.test.ts"), 'import { y } from "@/uso"; ');
  await abrirConexoes(page);
  const card = page.getByLabel("Análise do repositório");
  await card.getByLabel("Pasta do projeto").setInputFiles(proj);
  await expect(card.getByRole("status")).toContainText("3 arquivos de código lidos");
  await card.getByLabel("Arquivo a mudar").selectOption("src/base.ts");
  await expect(card).toContainText("2 arquivo(s) dependem dele");
  await expect(card).toContainText("teste: tests/uso.test.ts");
});

test("rotinas: criar, pausar e excluir pela interface", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /^Rotina/ }).first().click();
  await page.getByRole("button", { name: "Hoje", exact: true }).click();
  const r = page.getByLabel("Rotinas dos agentes");
  await r.getByLabel("Nome da rotina").fill("Bom dia");
  await r.getByLabel("Texto do lembrete").fill("Beber água");
  await r.getByLabel("Tipo").selectOption("lembrete");
  await r.getByLabel("Hora").fill("00:01");
  await r.getByRole("button", { name: "Criar rotina" }).click();
  await expect(r.getByText(/Bom dia · Concórdia · 00:01 · todo dia · (ativa|pausada)/)).toBeVisible();
  await r.getByRole("button", { name: "pausar" }).click();
  await expect(r.getByText(/pausada/)).toBeVisible();
  await r.getByRole("button", { name: "excluir" }).click();
  await expect(r.getByText("Nenhuma rotina.")).toBeVisible();
});

test("OCR: imagem com texto vira documento pesquisável, tudo do próprio site", async ({ page }) => {
  test.setTimeout(180_000);
  const externos: string[] = [];
  page.on("request", (r) => { const u = new URL(r.url()); if (!["localhost", "127.0.0.1"].includes(u.hostname) && u.protocol.startsWith("http")) externos.push(r.url()); });
  await page.goto("/");
  const b64 = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 900; c.height = 220;
    const g = c.getContext("2d")!;
    g.fillStyle = "#fff"; g.fillRect(0, 0, 900, 220);
    g.fillStyle = "#000"; g.font = "bold 52px sans-serif";
    g.fillText("MAXIMUS LEITURA 2026", 40, 90);
    g.fillText("Biblioteca Imperio", 40, 170);
    return c.toDataURL("image/png").split(",")[1];
  });
  const arq = join(mkdtempSync(join(tmpdir(), "ocr-")), "placa.png");
  writeFileSync(arq, Buffer.from(b64, "base64"));
  await page.getByRole("button", { name: /^Aprendizado/ }).first().click();
  await page.getByRole("button", { name: /Biblioteca/ }).first().click();
  await page.getByRole("button", { name: "Meus documentos" }).click();
  await page.locator('input[type="file"]').first().setInputFiles(arq);
  await expect(page.getByText("placa.png: importado.")).toBeVisible({ timeout: 150_000 });
  const busca = page.getByLabel("Buscar nos meus documentos");
  await expect(busca).toBeVisible({ timeout: 30_000 });
  await busca.fill("LEITURA 2026");
  await expect(page.locator(".classicos")).toContainText(/MAXIMUS/i);
  await expect(page.locator(".classicos")).toContainText(/OCR/);
  expect(externos).toEqual([]);
});

test("OCR em PDF escaneado: página só com imagem vira texto pesquisável", async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto("/");
  const jpg = Buffer.from(await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 900; c.height = 300;
    const g = c.getContext("2d")!;
    g.fillStyle = "#fff"; g.fillRect(0, 0, 900, 300);
    g.fillStyle = "#000"; g.font = "bold 56px sans-serif";
    g.fillText("CONTRATO ESCANEADO 77", 30, 120);
    g.fillText("Clausula quinta", 30, 220);
    return c.toDataURL("image/jpeg", 0.95).split(",")[1];
  }), "base64");
  // PDF mínimo escrito à mão: uma página com uma imagem JPEG e nenhum texto.
  const partes: Buffer[] = [];
  const offs: number[] = [];
  let pos = 0;
  const add = (b: Buffer | string) => { const x = Buffer.isBuffer(b) ? b : Buffer.from(b, "latin1"); partes.push(x); pos += x.length; };
  add("%PDF-1.4\n");
  const obj = (n: number, corpo: Buffer | string) => { offs[n] = pos; add(`${n} 0 obj\n`); add(corpo); add("\nendobj\n"); };
  obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
  obj(2, "<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
  obj(3, "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 450 150] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>");
  obj(4, Buffer.concat([Buffer.from(`<< /Type /XObject /Subtype /Image /Width 900 /Height 300 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>\nstream\n`), jpg, Buffer.from("\nendstream")]));
  const cont = "q 450 0 0 150 0 0 cm /Im0 Do Q";
  obj(5, `<< /Length ${cont.length} >>\nstream\n${cont}\nendstream`);
  const xref = pos;
  add("xref\n0 6\n0000000000 65535 f \n");
  for (let i = 1; i <= 5; i++) add(`${String(offs[i]).padStart(10, "0")} 00000 n \n`);
  add(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  const arq = join(mkdtempSync(join(tmpdir(), "pdf-")), "escaneado.pdf");
  writeFileSync(arq, Buffer.concat(partes));
  await page.getByRole("button", { name: /^Aprendizado/ }).first().click();
  await page.getByRole("button", { name: /Biblioteca/ }).first().click();
  await page.getByRole("button", { name: "Meus documentos" }).click();
  await page.locator('input[type="file"]').first().setInputFiles(arq);
  await expect(page.getByText("escaneado.pdf: importado.")).toBeVisible({ timeout: 200_000 });
  const busca = page.getByLabel("Buscar nos meus documentos");
  await expect(busca).toBeVisible({ timeout: 30_000 });
  await busca.fill("ESCANEADO 77");
  await expect(page.locator(".classicos")).toContainText(/CONTRATO/i);
  await expect(page.locator(".classicos")).toContainText(/OCR/);
});

test("cérebro conectado: notas com [[link]] formam grafo e backlink", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /^Aprendizado/ }).first().click();
  await page.getByRole("button", { name: /Biblioteca/ }).first().click();
  await page.getByRole("button", { name: "Cérebro", exact: true }).click();
  const c = page.getByLabel("Cérebro conectado");
  await c.getByLabel("Título da nova nota").fill("Prudência");
  await c.getByRole("button", { name: "Criar nota" }).click();
  await c.getByLabel("Título da nova nota").fill("Decisão");
  await c.getByRole("button", { name: "Criar nota" }).click();
  await c.getByLabel("Texto da nota").fill("Decidir com [[Prudência]] #virtude");
  await expect(c.getByRole("img", { name: /Grafo com 3 itens e 2 ligações/ })).toBeVisible();
  await c.getByRole("button", { name: "Prudência", exact: true }).click();
  await expect(c.locator("p:has(strong:text-is(\"Backlinks:\"))")).toContainText("Decisão");
  await c.getByLabel("Buscar no cérebro").fill("virtude");
  await expect(c.getByRole("list", { name: "Resultados da busca" })).toContainText("tag");
});

test("skills nativas: anota e depois recupera a nota pelo pedido em linguagem natural", async ({ page }) => {
  const erros: string[] = [];
  page.on("console", (m) => m.type() === "error" && erros.push(m.text()));
  page.on("pageerror", (e) => erros.push(e.message));
  await abrirConexoes(page);
  const s = page.getByLabel("Skills nativas");
  await s.getByLabel("Pedido para as skills").fill("anote: ideia de estudo sobre jejum e disciplina");
  await s.getByRole("button", { name: "Executar" }).click();
  await expect(s.getByLabel("Resultado das skills")).toContainText("Nota");
  await s.getByLabel("Pedido para as skills").fill("o que anotei sobre jejum");
  await s.getByRole("button", { name: "Executar" }).click();
  await expect(s.getByLabel("Resultado das skills")).toContainText("jejum");
  await s.getByLabel("Pedido para as skills").fill("gere uma imagem de um leão");
  await s.getByRole("button", { name: "Executar" }).click();
  await expect(s.getByLabel("Resultado das skills")).toContainText(/indisponível/i);
  // Math.js no navegador real (CSP + Trusted Types): carrega sob demanda e calcula
  await s.getByLabel("Pedido para as skills").fill("converta 5 km para m");
  await s.getByRole("button", { name: "Executar" }).click();
  await expect(s.getByLabel("Resultado das skills")).toContainText("5000 m", { timeout: 20_000 });
  expect(erros).toEqual([]);
});

test("professor 3D: aparece na aula, renderiza o canvas e não gera erro de console nem de CSP", async ({ page }) => {
  const erros: string[] = [];
  page.on("console", (m) => m.type() === "error" && erros.push(m.text()));
  page.on("pageerror", (e) => erros.push(e.message));
  await page.goto("/");
  await page.getByRole("button", { name: /^Aprendizado/ }).first().click();
  await page.getByRole("button", { name: "Aula", exact: true }).first().click();
  await page.getByRole("button", { name: "Entrar na aula" }).first().click();
  const prof = page.getByRole("img", { name: /^Professor / });
  await expect(prof).toBeVisible({ timeout: 20_000 });
  await expect(prof.locator("canvas")).toBeVisible();
  await page.waitForTimeout(1500);
  await prof.screenshot({ path: "test-results/professor-3d.png" });
  expect(erros).toEqual([]);
});
