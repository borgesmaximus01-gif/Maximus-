import { expect, test } from "@playwright/test";
import { abrir } from "./ajuda";

const irParaHoje = async (page: import("@playwright/test").Page) => {
  const nav = page.getByRole("navigation", { name: "Módulos" });
  await nav.getByRole("button", { name: /^Assistente Pessoal/ }).click();
  await nav.locator(".mx-mod.aberto .mx-item", { hasText: "Hoje" }).first().click();
  await expect(page.getByRole("region", { name: "Rotinas e briefing" })).toBeVisible();
};

/** Testes funcionais 3, 4 e 10: agenda uma rotina, ela roda sozinha; o briefing junta as fontes; o estado sobrevive a recarregar. */
test("rotina por cron roda sozinha, alerta de atrasada aparece e o estado sobrevive ao recarregamento", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-12-14T08:00:00") });
  await abrir(page);
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem("maximus.v1") ?? "{}");
    s.tarefas = [{ id: "velha1", texto: "Pagar o boleto da internet", data: "2026-12-10", prio: 1, feito: false }];
    localStorage.setItem("maximus.v1", JSON.stringify(s));
  });
  await page.reload();
  await page.waitForTimeout(800);
  await irParaHoje(page);
  await page.getByLabel("Nome").fill("Cobrar atrasadas");
  await page.getByLabel("Frequência").selectOption("cron");
  await page.getByLabel("Expressão cron").fill("*/5 * * * *");
  await page.getByRole("button", { name: "Criar rotina" }).click();
  await expect(page.getByRole("list", { name: "Rotinas" })).toContainText("Cobrar atrasadas");
  await expect(page.getByRole("list", { name: "Rotinas" })).toContainText("próxima:");
  // passa o tempo: ninguém aperta nada
  await page.clock.fastForward(6 * 60_000);
  await page.waitForTimeout(500);
  await expect(page.getByRole("list", { name: "Alertas das rotinas" })).toContainText("Atrasada: Pagar o boleto da internet", { timeout: 10_000 });
  const salvo = await page.evaluate(() => JSON.parse(localStorage.getItem("maximus.rotinas.v1") ?? "[]"));
  expect(salvo[0].ultima.ok).toBe(true);
  expect(salvo[0].estado.avisadas).toBe("velha1");
  // reinicialização: recarrega, o estado continua e o mesmo atraso não vira alerta repetido
  await page.reload();
  await page.waitForTimeout(800);
  await page.clock.fastForward(6 * 60_000);
  await page.waitForTimeout(500);
  const depois = await page.evaluate(() => JSON.parse(localStorage.getItem("maximus.alertas.v1") ?? "[]"));
  expect(depois.filter((a: { titulo: string }) => a.titulo.includes("boleto"))).toHaveLength(1);
});

test("briefing junta tarefas, Google Calendar, Gmail e notícias e aponta conflito", async ({ page }) => {
  await page.route("**/api/noticias**", (r) => r.fulfill({ json: { manchetes: [{ titulo: "Manchete de teste", link: "https://exemplo.org/a", fonte: "Fonte X" }], falhas: [] } }));
  await page.route("https://www.googleapis.com/calendar/**", (r) => r.fulfill({ json: { items: [{ summary: "Reunião de produto", start: { dateTime: new Date(new Date().setHours(10, 0, 0, 0)).toISOString() }, end: { dateTime: new Date(new Date().setHours(11, 0, 0, 0)).toISOString() } }] } }));
  await page.route("https://gmail.googleapis.com/**", (r) => r.fulfill({ json: r.request().url().includes("/messages?") ? { messages: [{ id: "abcdef123456" }] } : { payload: { headers: [{ name: "From", value: "Banco <b@x.com>" }, { name: "Subject", value: "Fatura vence amanhã" }, { name: "Date", value: "Mon, 14 Dec 2026 06:00:00 +0000" }] }, snippet: "pague" } }));
  await abrir(page);
  await page.evaluate(() => {
    const hoje = new Date(); const iso = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, "0")}-${String(hoje.getDate()).padStart(2, "0")}`;
    const s = JSON.parse(localStorage.getItem("maximus.v1") ?? "{}");
    s.tarefas = [{ id: "t1", texto: "Treino de perna", data: iso, hora: "10:30", dur: 60, prio: 1, feito: false }];
    localStorage.setItem("maximus.v1", JSON.stringify(s));
    const c = JSON.parse(localStorage.getItem("maximus.conexoes.v1") ?? "{}");
    c.google = { clientId: "cliente-de-teste.apps", access: "token-de-teste-1234", expira: Date.now() + 3_600_000 };
    localStorage.setItem("maximus.conexoes.v1", JSON.stringify(c));
  });
  await page.reload();
  await page.waitForTimeout(800);
  await irParaHoje(page);
  await page.getByRole("button", { name: "Gerar briefing agora" }).click();
  const b = page.getByRole("region", { name: "Briefing", exact: true });
  await expect(b).toContainText("Reunião de produto", { timeout: 10_000 });
  await expect(b).toContainText("Treino de perna");
  await expect(b).toContainText("Fatura vence amanhã");
  await expect(b).toContainText("Manchete de teste");
  await expect(b).toContainText("tarefa e compromisso");
  await expect(page.getByRole("button", { name: "Ouvir" })).toBeVisible();
});
