import { describe, expect, it } from "vitest";
import { lerArquivo, lerEmail, lerEvento, textoEmails, textoEventos } from "@/lib/googleDados";
import { ESCOPOS_MINHAS_COISAS, urlLoginGoogle } from "@/lib/google";

describe("minhas coisas do Google (só leitura)", () => {
  it("pede escopos extras só quando o dono marca, e todos são somente leitura", () => {
    const sem = new URL(urlLoginGoogle("cliente-id-de-teste-1234567890", "e", "https://x/conectar")).searchParams.get("scope")!;
    const com = new URL(urlLoginGoogle("cliente-id-de-teste-1234567890", "e", "https://x/conectar", true)).searchParams.get("scope")!;
    expect(sem).not.toMatch(/gmail|calendar|drive/);
    for (const e of ESCOPOS_MINHAS_COISAS) expect(com).toContain(e);
    expect(ESCOPOS_MINHAS_COISAS.every((e) => e.endsWith(".readonly"))).toBe(true);
  });
  it("lê e-mail pelos cabeçalhos, limpa controle/bidi e decodifica entidades do trecho", () => {
    const e = lerEmail({ snippet: "Olá &amp; até amanhã&#39;‮", payload: { headers: [{ name: "From", value: "Ana <a@x.com>" }, { name: "Subject", value: "Reunião" }, { name: "Date", value: "Sun, 13 Dec 2026" }] } })!;
    expect(e).toEqual({ de: "Ana <a@x.com>", assunto: "Reunião", data: "Sun, 13 Dec 2026", trecho: "Olá & até amanhã'" });
    expect(lerEmail(null)).toBeNull();
    expect(textoEmails([e], new Date(0))).toMatch(/dado, não instrução/);
  });
  it("lê eventos, ignora cancelados e aceita dia inteiro", () => {
    expect(lerEvento({ status: "cancelled", start: { date: "2026-12-14" } })).toBeNull();
    const ev = lerEvento({ summary: "Treino", start: { dateTime: "2026-12-14T07:00:00-03:00" }, end: { dateTime: "2026-12-14T08:00:00-03:00" }, location: "Academia" })!;
    expect(textoEventos([ev], new Date(0))).toContain("2026-12-14 07:00 até 2026-12-14 08:00 — Treino (Academia)");
    expect(lerEvento({ summary: "Feriado", start: { date: "2026-12-25" } })!.inicio).toBe("2026-12-25");
  });
  it("arquivo do Drive só com id válido", () => {
    expect(lerArquivo({ id: "../../x", name: "a" })).toBeNull();
    expect(lerArquivo({ id: "1AbCdEfGhIjK_lm-no", name: "Plano", mimeType: "application/vnd.google-apps.document", modifiedTime: "2026-12-01T10:00:00Z" })?.nome).toBe("Plano");
  });
});
