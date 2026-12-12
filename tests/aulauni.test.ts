import { describe, expect, it } from "vitest";
import { extrairJson, lerAula, lerRespostas, mensagensVerificacao, verificar } from "@/lib/aulaUni";

const sec = (i: number) => ({ titulo: `Seção ${i}`, fala: "Hoje vamos entender a derivada como taxa de variação instantânea.", quadro: ["$f'(x)=\\lim_{h\\to0}\\frac{f(x+h)-f(x)}{h}$", "Inclinação da reta tangente"] });
const ex = (certa: number) => ({ enunciado: "Derivada de $x^2$ em 3?", opcoes: ["3", "6", "9", "2"], certa, resolucao: "2x = 6" });
const base = { titulo: "Derivadas", disciplina: "Matemática", nivel: "graduação (início)", objetivos: ["Definir derivada", "Calcular derivadas simples"], prerequisitos: ["Limites"], secoes: [sec(1), sec(2), sec(3)], exercicios: [ex(1), ex(1)], erros_comuns: ["Confundir f' com f"], leituras: [], sintese: "Resumo." };

describe("aula universitária", () => {
  it("extrai JSON com cercas de código e texto em volta", () => {
    expect(extrairJson('Claro!\n```json\n{"a":1}\n```\nfim')).toEqual({ a: 1 });
    expect(extrairJson("sem json")).toBeNull();
    expect(extrairJson("{quebrado")).toBeNull();
  });
  it("lê uma aula válida e descarta só as seções/exercícios malformados", () => {
    const suja = { ...base, secoes: [...base.secoes, { titulo: "sem fala" }], exercicios: [ex(1), { enunciado: "x", opcoes: ["a"], certa: 9, resolucao: "y" }] };
    const a = lerAula("```json\n" + JSON.stringify(suja) + "\n```")!;
    expect(a.secoes).toHaveLength(3);
    expect(a.exercicios).toHaveLength(1);
  });
  it("recusa aula com poucas seções ou lixo", () => {
    expect(lerAula(JSON.stringify({ ...base, secoes: [sec(1)] }))).toBeNull();
    expect(lerAula("olá")).toBeNull();
  });
  it("o verificador cruza o gabarito: confirma, descarta divergentes e marca o não conferido", () => {
    const a = lerAula(JSON.stringify(base))!;
    const v = verificar(a, [1, 2]);
    expect(v.relatorio).toEqual({ gerados: 2, confirmados: 1, descartados: 1, naoConferidos: 0 });
    expect(v.exercicios).toHaveLength(1);
    expect(v.exercicios[0].verificado).toBe(true);
    const sem = verificar(a, null);
    expect(sem.relatorio.naoConferidos).toBe(2);
    expect(sem.exercicios.every((e) => !e.verificado)).toBe(true);
    expect(verificar(a, [null, 1]).relatorio.descartados).toBe(1); // sem resposta do verificador não confirma nada
  });
  it("lê as letras do verificador, X e ausência viram null, e o pedido não leva o gabarito", () => {
    expect(lerRespostas('{"respostas":["b","X","d"]}', 4)).toEqual([1, null, 3, null]);
    const msg = JSON.stringify(mensagensVerificacao(lerAula(JSON.stringify(base))!.exercicios));
    expect(msg).not.toContain("resolucao");
    expect(msg).not.toContain("2x = 6");
  });
});
