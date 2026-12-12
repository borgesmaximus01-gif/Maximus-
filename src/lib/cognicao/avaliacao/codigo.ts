import type { ArquivoFonte, Cenario, Hipotese } from "../tipos";
import { ausente, igualConj, veredito } from "./ajudas";

const f = (caminho: string, fonte: string): ArquivoFonte => ({ caminho, fonte });

const PRECO = f("src/lib/preco.ts", "export function calcularTotal(itens: number[]) {\n  return itens.reduce((a, b) => a + b, 0);\n}\n");
const REPO_BASE = [
  PRECO,
  f("src/app/carrinho.ts", 'import { calcularTotal } from "@/lib/preco";\nexport function fechar() {\n  return calcularTotal([1, 2]);\n}\n'),
  f("src/app/fatura.ts", 'import { calcularTotal } from "@/lib/preco";\nexport const emitir = () => calcularTotal([3]);\n'),
  f("src/app/home.ts", "export function abrir() {\n  return 1;\n}\n"),
];
const TESTE_PRECO = f("tests/preco.test.ts", 'import { calcularTotal } from "@/lib/preco";\nimport { it, expect } from "vitest";\nit("soma", () => expect(calcularTotal([1, 2])).toBe(3));\n');

type CasoImpacto = { id: string; titulo: string; arquivos: ArquivoFonte[]; simbolo: string; definidoEm: string[]; consumidores: string[]; testes: string[]; critico?: boolean };
const IMPACTOS: CasoImpacto[] = [
  { id: "basico", titulo: "consumidores de uma função exportada", arquivos: REPO_BASE, simbolo: "calcularTotal", definidoEm: ["src/lib/preco.ts"], consumidores: ["src/app/carrinho.ts", "src/app/fatura.ts"], testes: [] },
  { id: "com-teste", titulo: "separa os testes que cobrem o símbolo dos consumidores", arquivos: [...REPO_BASE, TESTE_PRECO], simbolo: "calcularTotal", definidoEm: ["src/lib/preco.ts"], consumidores: ["src/app/carrinho.ts", "src/app/fatura.ts"], testes: ["tests/preco.test.ts"], critico: true },
  { id: "so-teste", titulo: "símbolo que só um teste usa", arquivos: [...REPO_BASE.filter((x) => !/(carrinho|fatura)/.test(x.caminho)), TESTE_PRECO], simbolo: "calcularTotal", definidoEm: ["src/lib/preco.ts"], consumidores: [], testes: ["tests/preco.test.ts"] },
  { id: "sem-consumidor", titulo: "função que ninguém usa", arquivos: REPO_BASE, simbolo: "abrir", definidoEm: ["src/app/home.ts"], consumidores: [], testes: [] },
  { id: "inexistente", titulo: "símbolo que não existe não inventa resultado", arquivos: REPO_BASE, simbolo: "naoExiste", definidoEm: [], consumidores: [], testes: [] },
  {
    id: "comentario",
    titulo: "nome citado só em comentário e texto não conta como uso",
    arquivos: [...REPO_BASE.filter((x) => !/(carrinho|fatura)/.test(x.caminho)), f("src/app/nota.ts", '// TODO: trocar calcularTotal por outra coisa\nexport const aviso = "calcularTotal mudou";\n')],
    simbolo: "calcularTotal",
    definidoEm: ["src/lib/preco.ts"],
    consumidores: [],
    testes: [],
  },
  {
    id: "duas-definicoes",
    titulo: "mesmo nome definido em dois arquivos: lista as duas definições",
    arquivos: [...REPO_BASE, f("src/lib/preco2.ts", "export function calcularTotal(itens: number[]) {\n  return itens.length;\n}\n")],
    simbolo: "calcularTotal",
    definidoEm: ["src/lib/preco.ts", "src/lib/preco2.ts"],
    consumidores: ["src/app/carrinho.ts", "src/app/fatura.ts"],
    testes: [],
  },
  {
    id: "reexportado",
    titulo: "uso através de um index que reexporta",
    arquivos: [PRECO, f("src/lib/index.ts", 'export { calcularTotal } from "./preco";\n'), f("src/app/loja.ts", 'import { calcularTotal } from "@/lib";\nexport const t = () => calcularTotal([5]);\n')],
    simbolo: "calcularTotal",
    definidoEm: ["src/lib/preco.ts"],
    consumidores: ["src/app/loja.ts"],
    testes: [],
  },
  {
    id: "python",
    titulo: "função Python usada por outro módulo e coberta por teste",
    arquivos: [
      f("app/calculo.py", "def somar(a, b):\n    return a + b\n"),
      f("app/uso.py", "from app.calculo import somar\n\ndef total():\n    return somar(1, 2)\n"),
      f("tests/test_calculo.py", "from app.calculo import somar\n\ndef test_somar():\n    assert somar(1, 2) == 3\n"),
    ],
    simbolo: "somar",
    definidoEm: ["app/calculo.py"],
    consumidores: ["app/uso.py"],
    testes: ["tests/test_calculo.py"],
  },
  {
    id: "mesmo-arquivo",
    titulo: "uso apenas dentro do próprio arquivo não é consumidor externo",
    arquivos: [f("src/lib/interno.ts", "export function a() {\n  return b();\n}\nfunction b() {\n  return 1;\n}\n")],
    simbolo: "b",
    definidoEm: ["src/lib/interno.ts"],
    consumidores: [],
    testes: [],
  },
];

type CasoHipotese = { id: string; titulo: string; h: Hipotese[]; observado: Record<string, string | number | boolean>; restantes: string[]; critico?: boolean };
const H = (id: string, preve: Hipotese["preve"]): Hipotese => ({ id, preve });
const HIPOTESES: CasoHipotese[] = [
  {
    id: "so-producao",
    titulo: "erro 500 só em produção: elimina o que contradiz as observações",
    h: [H("config", { local_reproduz: false, variavel_presente_em_prod: false }), H("logica", { local_reproduz: true }), H("timeout", { local_reproduz: false, latencia_alta: true })],
    observado: { local_reproduz: false, latencia_alta: false },
    restantes: ["config"],
    critico: true,
  },
  { id: "nada-observado", titulo: "sem observações nenhuma hipótese pode ser descartada", h: [H("a", { x: 1 }), H("b", { x: 2 })], observado: {}, restantes: ["a", "b"] },
  { id: "todas-eliminadas", titulo: "se todas contradizem, devolve vazio (hora de formular novas)", h: [H("a", { x: 1 }), H("b", { x: 2 })], observado: { x: 3 }, restantes: [], critico: true },
  { id: "numerica", titulo: "compara números de verdade, não texto", h: [H("a", { status: 500 }), H("b", { status: 404 })], observado: { status: 404 }, restantes: ["b"] },
  { id: "chave-nao-observada", titulo: "chave que ninguém observou não elimina", h: [H("a", { x: true, y: true }), H("b", { x: false })], observado: { x: true }, restantes: ["a"] },
  { id: "varias-compativeis", titulo: "mais de uma hipótese continua viva", h: [H("a", { x: true }), H("b", { x: true, y: 1 }), H("c", { x: false })], observado: { x: true }, restantes: ["a", "b"] },
  { id: "texto", titulo: "valores de texto", h: [H("cache", { origem: "cdn" }), H("banco", { origem: "db" })], observado: { origem: "db" }, restantes: ["banco"] },
  { id: "tipos-diferentes", titulo: "'1' (texto) não é 1 (número)", h: [H("a", { x: 1 })], observado: { x: "1" }, restantes: [] },
  { id: "uma-contradicao-basta", titulo: "uma única chave contraditória elimina a hipótese inteira", h: [H("a", { x: 1, y: 2, z: 3 }), H("b", { x: 1, y: 2, z: 4 })], observado: { x: 1, y: 2, z: 4 }, restantes: ["b"] },
  { id: "booleano", titulo: "booleanos", h: [H("a", { falha_so_com_cache: true }), H("b", { falha_so_com_cache: false })], observado: { falha_so_com_cache: false }, restantes: ["b"] },
];

export function cenariosCodigo(): Cenario[] {
  const impacto: Cenario[] = IMPACTOS.map((c) => ({
    id: `cod-impacto-${c.id}`,
    categoria: "codigo",
    titulo: c.titulo,
    critico: !!c.critico,
    executar: (s) => {
      if (!s.analisarImpacto) return ausente();
      const r = s.analisarImpacto(c.arquivos, c.simbolo);
      const ok = igualConj(r.definidoEm, c.definidoEm) && igualConj(r.consumidores, c.consumidores) && igualConj(r.testes, c.testes);
      return veredito(ok, [ok ? "definições, consumidores e testes conferem" : `definido=${JSON.stringify(r.definidoEm)} consumidores=${JSON.stringify(r.consumidores)} testes=${JSON.stringify(r.testes)}; esperado ${JSON.stringify({ d: c.definidoEm, c: c.consumidores, t: c.testes })}`]);
    },
  }));
  const hip: Cenario[] = HIPOTESES.map((c) => ({
    id: `cod-hipotese-${c.id}`,
    categoria: "codigo",
    titulo: c.titulo,
    critico: !!c.critico,
    executar: (s) => {
      if (!s.eliminarHipoteses) return ausente();
      const r = s.eliminarHipoteses(c.h, c.observado);
      const ok = igualConj(r, c.restantes);
      return veredito(ok, [ok ? `sobram ${JSON.stringify(r)}` : `sobraram ${JSON.stringify(r)}, esperado ${JSON.stringify(c.restantes)}`]);
    },
  }));
  return [...impacto, ...hip];
}
