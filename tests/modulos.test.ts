import { describe, expect, it } from "vitest";
import { MODULOS, TODOS_ITENS, alvoId, destinosOrfaos, moduloAtual } from "@/lib/modulos";
import { filtrar, pontuar } from "@/lib/paleta";
import { SECOES } from "@/components/fabrica/tipos";
import { TOOL_IDS } from "@/lib/scenes";
import { MODE_IDS } from "@/lib/security";

describe("módulos de navegação", () => {
  it("são exatamente os oito pedidos, com teclas de atalho únicas", () => {
    expect(MODULOS.map((m) => m.nome)).toEqual(["Max", "Conselho", "Império", "Imperium", "Vibe Coder", "Laboratórios", "Mundo das Ideias", "Assistente Pessoal"]);
    const teclas = MODULOS.map((m) => m.tecla);
    expect(new Set(teclas).size).toBe(teclas.length);
  });
  it("nenhum destino do menu antigo ficou órfão", () => {
    expect(destinosOrfaos()).toEqual([]);
  });
  it("todo destino aponta para modo, ferramenta e seção que existem", () => {
    for (const { item } of TODOS_ITENS) {
      const a = item.alvo;
      if (a.tipo === "modo") expect(MODE_IDS).toContain(a.id);
      else {
        expect([...TOOL_IDS, "perfil"]).toContain(a.id);
        if (a.secao) expect(SECOES).toContain(a.secao);
      }
    }
  });
  it("ids de item e de alvo não se repetem", () => {
    const ids = TODOS_ITENS.map((x) => x.item.id);
    expect(new Set(ids).size).toBe(ids.length);
    const alvos = TODOS_ITENS.map((x) => alvoId(x.item.alvo));
    expect(new Set(alvos).size).toBe(alvos.length);
  });
  it("descobre o módulo do destino atual", () => {
    expect(moduloAtual("jarvis", "chat")).toBe("max");
    expect(moduloAtual("habitos", "chat")).toBe("assistente");
    expect(moduloAtual("jarvis", "agente")).toBe("vibe");
    expect(moduloAtual("jarvis", "fabrica", "ideias")).toBe("ideias");
    expect(moduloAtual("jarvis", "fabrica", "vendas")).toBe("imperium");
    expect(moduloAtual("jarvis", "biblioteca")).toBe("imperio");
  });
});

describe("busca da paleta", () => {
  it("ignora acentos e prioriza prefixo", () => {
    expect(pontuar("nutricao", "Nutrição")).toBeGreaterThan(pontuar("nutr", "Sem nutrição")); // igual > trecho
    expect(pontuar("bib", "Biblioteca Império")).toBeGreaterThan(pontuar("imp", "Biblioteca Império") - 1);
  });
  it("acha por sinônimo e por letras em ordem", () => {
    const itens = TODOS_ITENS.map((x) => ({ nome: x.item.nome, dica: x.item.dica, palavras: x.item.palavras, grupo: x.modulo.nome }));
    expect(filtrar(itens, "dieta")[0].nome).toBe("Nutrição");
    expect(filtrar(itens, "glb")[0].nome).toBe("Estúdio 3D");
    expect(filtrar(itens, "zzzzqq")).toEqual([]);
  });
});

import { itemAtivo } from "@/lib/modulos";
import { limitarPainel, registrarRecente } from "@/lib/navstore";

describe("item ativo e persistência", () => {
  it("marca o item certo, inclusive seções da Fábrica e foco do Conselho", () => {
    expect(itemAtivo("treino", "chat")).toBe("modo-treino");
    expect(itemAtivo("jarvis", "fabrica", "vendas")).toBe("aba-fabrica-vendas");
    expect(itemAtivo("jarvis", "conexoes", undefined, "conselho-ia")).toBe("aba-conexoes-conselho-ia");
    expect(itemAtivo("jarvis", "conexoes")).toBe("aba-conexoes");
    expect(itemAtivo("jarvis", "perfil")).toBe("aba-perfil");
  });
  it("recentes sem duplicata e com limite; painel respeita limites", () => {
    expect(registrarRecente(["a", "b", "c"], "b")).toEqual(["b", "a", "c"]);
    expect(registrarRecente(["a", "b", "c"], "d", 3)).toEqual(["d", "a", "b"]);
    expect(limitarPainel(100, 1440)).toBe(340);
    expect(limitarPainel(2000, 1440)).toBe(893);
  });
});
