import { describe, expect, it } from "vitest";

describe("personalidade conversacional", () => {
  it("o prompt manda conversar com naturalidade, ter iniciativa e manter a aprovação para ações externas", async () => {
    const { buildSystemPrompt } = await import("@/lib/modes");
    const p = buildSystemPrompt("jarvis");
    expect(p).toMatch(/Conversa natural e iniciativa/);
    expect(p).toMatch(/aprovação do usuário/);
  });
});
