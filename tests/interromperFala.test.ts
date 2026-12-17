import { describe, expect, it, vi } from "vitest";
import { interromperFala } from "@/lib/useSpeech";

describe("interrupção natural da fala", () => {
  it("cala a voz em curso e informa que havia fala", () => {
    const cancel = vi.fn();
    expect(interromperFala({ speechSynthesis: { speaking: true, cancel } })).toBe(true);
    expect(cancel).toHaveBeenCalledTimes(1);
  });
  it("sem fala em curso não falha e informa false; sem API de voz também não falha", () => {
    const cancel = vi.fn();
    expect(interromperFala({ speechSynthesis: { speaking: false, cancel } })).toBe(false);
    expect(interromperFala({})).toBe(false);
  });
});
