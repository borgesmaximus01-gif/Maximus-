import { expect, test } from "@playwright/test";
import { abrir } from "./ajuda";

/** Teste funcional 2: memorizar numa sessão e recuperar em outra, pela interface real e pela requisição real ao servidor. */
test("memoriza numa sessão e a memória segue junto da pergunta numa sessão nova", async ({ page, context }) => {
  await abrir(page);
  await page.route("**/api/chat**", (r) => r.fulfill({ status: 503, contentType: "application/json", body: '{"error":"sem IA no teste"}' }));
  const enviar = async (p: typeof page, texto: string) => {
    await p.getByLabel("Comando ou mensagem").fill(texto);
    await p.getByRole("button", { name: "Enviar" }).click();
    await expect(p.locator(".msg.user").last()).toContainText(texto.slice(0, 20));
    await p.waitForTimeout(1500);
  };
  await enviar(page, "Memorize que o fornecedor de camisetas do projeto Atlas é a Malharia Sol");
  const guardado = await page.evaluate(() => localStorage.getItem("maximus.memoria.v1"));
  expect(guardado).toContain("Malharia Sol");
  expect(guardado).toContain("projeto Atlas");

  // sessão nova: página nova no mesmo perfil (o que fica é só o que foi gravado)
  const p2 = await context.newPage();
  const corpos: string[] = [];
  await p2.route("**/api/chat**", (r) => { corpos.push(r.request().postData() ?? ""); return r.fulfill({ status: 503, contentType: "application/json", body: '{"error":"sem IA no teste"}' }); });
  await p2.goto("/");
  await expect(p2.locator(".app")).toBeVisible();
  await p2.waitForTimeout(1200);
  await enviar(p2, "Quem é o fornecedor de camisetas do Atlas?");
  const corpo = corpos.map((c) => { try { return JSON.parse(c); } catch { return null; } }).find((c) => c?.memoria?.length);
  expect(corpo, "a requisição ao servidor deve levar a memória").toBeTruthy();
  expect(JSON.stringify(corpo.memoria)).toContain("Malharia Sol");
  expect(corpo.memoria[0].fonte).toBe("memoria");
});
