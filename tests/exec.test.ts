import { beforeAll, describe, expect, it } from "vitest";
import { loadPyodide } from "pyodide";
import { Sandbox, caminhoSeguro, RAIZ, type PyodideLike } from "@/lib/exec/sandbox";
import { executarLinha } from "@/lib/exec/terminal";
import { codeAct, extrairCodigo } from "@/lib/exec/codeact";

// Python de verdade (Pyodide em Node): nada aqui é simulado.
let sb: Sandbox;
beforeAll(async () => {
  const py = (await loadPyodide()) as unknown as PyodideLike;
  sb = new Sandbox(py);
}, 60_000);

describe("sandbox Python", () => {
  it("executa e mantém o REPL entre chamadas", async () => {
    await sb.executar("x = 41\ndef f(n):\n    return n * 2");
    const r = await sb.executar("print(f(x + 1))");
    expect(r.ok).toBe(true);
    expect(r.saida.trim()).toBe("84");
    expect(sb.variaveis()).toContain("x");
  });
  it("devolve erro real sem quebrar o ambiente", async () => {
    const r = await sb.executar("1/0");
    expect(r.ok).toBe(false);
    expect(r.erro).toContain("ZeroDivisionError");
    expect((await sb.executar("print('vivo')")).saida.trim()).toBe("vivo");
  });
  it("não alcança rede, subprocessos nem o js do navegador", async () => {
    for (const m of ["socket", "subprocess", "js", "ctypes"]) {
      const r = await sb.executar(`import ${m}`);
      expect(r.ok, m).toBe(false);
    }
  });
  it("limita a saída", async () => {
    const r = await sb.executar("print('a' * 100000)");
    expect(r.cortada).toBe(true);
    expect(r.saida.length).toBeLessThanOrEqual(20_000);
  });
  it("Python lê o que o terminal escreveu e vice-versa", async () => {
    await executarLinha(sb, "echo 'olá mundo' > nota.txt");
    const r = await sb.executar("print(open('nota.txt').read().strip())");
    expect(r.saida.trim()).toBe("olá mundo");
    await sb.executar("open('saida.txt','w').write('feito por python\\n')");
    expect((await executarLinha(sb, "cat saida.txt")).saida).toContain("feito por python");
  });
});

describe("caminhos", () => {
  it("recusa escapar da raiz", () => {
    expect(() => caminhoSeguro("/etc/passwd")).toThrow();
    expect(() => caminhoSeguro("../../etc")).toThrow();
    expect(caminhoSeguro("a/../b.txt")).toBe(`${RAIZ}/b.txt`);
  });
  it("terminal recusa caminho fora", async () => {
    const r = await executarLinha(sb, "cat /etc/passwd");
    expect(r.codigo).not.toBe(0);
    expect(r.saida).toMatch(/negado/i);
  });
});

describe("terminal", () => {
  it("cria, lista, copia, move, apaga, filtra e conta", async () => {
    await executarLinha(sb, "mkdir -p proj/src && cd proj && echo um > src/a.txt && echo 'dois\ntres' >> src/a.txt");
    expect((await executarLinha(sb, "pwd")).saida.trim()).toBe(`${RAIZ}/proj`);
    expect((await executarLinha(sb, "ls src")).saida).toContain("a.txt");
    expect((await executarLinha(sb, "cp src/a.txt src/b.txt && mv src/b.txt c.txt && cat c.txt | grep tres")).saida.trim()).toBe("tres");
    expect((await executarLinha(sb, "wc src/a.txt")).saida.split(" ")[0]).toBe("3");
    expect((await executarLinha(sb, "find . -name '*.txt'")).saida).toContain("./src/a.txt");
    expect((await executarLinha(sb, "rm src")).codigo).not.toBe(0);
    expect((await executarLinha(sb, "rm -r src && ls")).saida).not.toContain("src");
    await executarLinha(sb, "cd ~");
  });
  it("&& para no primeiro erro; comando desconhecido é 127", async () => {
    const r = await executarLinha(sb, "cat naoexiste.txt && echo nao");
    expect(r.saida).not.toContain("nao\n");
    expect((await executarLinha(sb, "curl http://x")).codigo).toBe(127);
  });
  it("roda script Python do arquivo e propaga o erro", async () => {
    await executarLinha(sb, "cd /home/pyodide/work");
    sb.escreverArquivo("ok.py", "print('script ok')");
    sb.escreverArquivo("ruim.py", "raise ValueError('quebrou')");
    expect((await executarLinha(sb, "python ok.py")).saida).toContain("script ok");
    const r = await executarLinha(sb, "python ruim.py");
    expect(r.codigo).toBe(1);
    expect(r.saida).toContain("ValueError");
  });
});

describe("CodeAct", () => {
  it("escreve, executa, vê o erro, corrige e responde", async () => {
    const respostas = [
      "```python\nprint(sum(range(1, 11)) / 0)\n```",
      "```python\nresultado = sum(range(1, 11))\nprint(resultado)\n```",
      '{"resposta": "A soma de 1 a 10 é 55."}',
    ];
    let i = 0;
    const vistas: string[] = [];
    const r = await codeAct({
      tarefa: "some de 1 a 10", sandbox: sb,
      llm: async (m) => { vistas.push(m[m.length - 1].content); return respostas[i++]; },
    });
    expect(r.ok).toBe(true);
    expect(r.passos).toHaveLength(2);
    expect(r.passos[0].resultado.ok).toBe(false);
    expect(vistas[1]).toContain("ZeroDivisionError"); // o modelo viu o erro REAL
    expect(vistas[2]).toContain("55");
    expect(r.resposta).toContain("55");
  });
  it("desiste com honestidade depois das tentativas", async () => {
    const r = await codeAct({ tarefa: "x", sandbox: sb, maxPassos: 2, llm: async () => "```python\nraise RuntimeError('sempre')\n```" });
    expect(r.ok).toBe(false);
    expect(r.motivo).toBe("tentativas");
  });
  it("sem código: não inventa resultado", async () => {
    const r = await codeAct({ tarefa: "x", sandbox: sb, llm: async () => "O resultado é 42." });
    expect(r.ok).toBe(false);
    expect(r.motivo).toBe("sem_codigo");
  });
  it("extrai o bloco python", () => {
    expect(extrairCodigo("texto\n```python\nprint(1)\n```")).toBe("print(1)");
    expect(extrairCodigo("sem bloco")).toBeNull();
  });
});
