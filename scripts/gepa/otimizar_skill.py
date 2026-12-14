"""Otimiza as instruções de uma skill com a biblioteca real GEPA (MIT, gepa-ai/gepa). Roda FORA do app (Python), na sua máquina ou no GitHub Actions.

Uso:
  python scripts/gepa/otimizar_skill.py --selftest            # prova o encanamento com modelos de mentira (sem rede, sem chave)
  python scripts/gepa/otimizar_skill.py skill.json            # com modelo real: OpenAI-compatível gratuito (OpenRouter/Groq/Ollama local)
      env: LM_BASE_URL (ex.: http://127.0.0.1:11434/v1), LM_MODEL (ex.: llama3.2), LM_API_KEY (opcional para local)

skill.json: {"instrucoes": "...", "casos": [{"pedido": "...", "deve_conter": ["..."], "nao_deve_conter": ["..."]}]}
A nota de cada caso é a fração de critérios cumpridos (mesma ideia do otimizador em TypeScript do app). Imprime antes/depois e a melhor versão;
quem aprova e aplica é o dono (no app: Skills → Versões → Aprovar). Custo: zero com modelo local ou cota gratuita; `max_metric_calls` limita as chamadas.
"""
import json, os, sys, urllib.request

from gepa.optimize_anything import optimize_anything, GEPAConfig, EngineConfig, ReflectionConfig


def nota(resposta: str, caso: dict) -> tuple[float, list[str]]:
    falhas, total = [], 0
    for t in caso.get("deve_conter", []):
        total += 1
        if t.lower() not in resposta.lower():
            falhas.append(f"faltou «{t}»")
    for t in caso.get("nao_deve_conter", []):
        total += 1
        if t.lower() in resposta.lower():
            falhas.append(f"não devia conter «{t}»")
    return (1.0 if total == 0 else (total - len(falhas)) / total), falhas


def lm_openai(base: str, modelo: str, chave: str | None):
    def chamar(prompt) -> str:
        msgs = prompt if isinstance(prompt, list) else [{"role": "user", "content": str(prompt)}]
        req = urllib.request.Request(base.rstrip("/") + "/chat/completions", data=json.dumps({"model": modelo, "messages": msgs, "temperature": 0.3}).encode(), headers={"Content-Type": "application/json", **({"Authorization": f"Bearer {chave}"} if chave else {})})
        with urllib.request.urlopen(req, timeout=120) as r:
            return json.load(r)["choices"][0]["message"]["content"]
    return chamar


def otimizar(skill: dict, executar, refletir, max_chamadas: int = 40):
    casos = skill["casos"]
    avaliacoes = {}

    def avaliador(candidato: str, example: dict):
        import gepa.optimize_anything as oa
        resposta = executar(candidato, example["pedido"])
        n, falhas = nota(resposta, example)
        oa.log(f"pedido: {example['pedido']}\nresposta: {resposta[:300]}\nfalhas: {falhas or 'nenhuma'}")
        return n

    treino, validacao = casos[: max(1, len(casos) - 1)], casos[-1:] if len(casos) > 1 else casos
    antes = sum(nota(executar(skill["instrucoes"], c["pedido"]), c)[0] for c in validacao) / len(validacao)
    res = optimize_anything(seed_candidate=skill["instrucoes"], evaluator=avaliador, dataset=treino, valset=validacao,
                            objective="Instruções de skill que fazem o agente cumprir todos os critérios dos casos.",
                            config=GEPAConfig(engine=EngineConfig(max_metric_calls=max_chamadas, display_progress_bar=False, parallel=False),
                                              reflection=ReflectionConfig(reflection_lm=refletir)))
    melhor = res.best_candidate if isinstance(res.best_candidate, str) else next(iter(res.best_candidate.values()))
    depois = sum(nota(executar(melhor, c["pedido"]), c)[0] for c in validacao) / len(validacao)
    return {"antes": round(antes, 3), "depois": round(depois, 3), "melhorou": depois > antes, "melhor": melhor}


def selftest():
    """Modelos de MENTIRA, só para provar que GEPA roda de ponta a ponta aqui. O 'agente' obedece se a instrução contiver 'cite a fonte';
    o 'refletor' sugere acrescentar essa frase. NÃO é resultado de otimização com IA real."""
    skill = {"instrucoes": "Responda curto.", "casos": [{"pedido": "Quem descobriu o Brasil?", "deve_conter": ["fonte"]}, {"pedido": "Capital da França?", "deve_conter": ["fonte"]}, {"pedido": "Maior rio?", "deve_conter": ["fonte"]}]}
    executar = lambda instr, pedido: "Resposta com fonte: enciclopédia." if "cite a fonte" in instr.lower() else "Resposta curta."
    refletir = lambda prompt: "```\nResponda curto e cite a fonte em toda resposta.\n```"
    r = otimizar(skill, executar, refletir, max_chamadas=12)
    print(json.dumps(r, ensure_ascii=False))
    assert r["melhorou"] and "fonte" in r["melhor"].lower(), "GEPA não produziu a melhoria esperada no teste de encanamento"


if __name__ == "__main__":
    if "--selftest" in sys.argv:
        selftest()
    elif len(sys.argv) > 1:
        base, modelo = os.environ.get("LM_BASE_URL"), os.environ.get("LM_MODEL")
        if not (base and modelo):
            sys.exit("defina LM_BASE_URL e LM_MODEL (modelo gratuito ou local)")
        lm = lm_openai(base, modelo, os.environ.get("LM_API_KEY"))
        sk = json.load(open(sys.argv[1], encoding="utf-8"))
        executar = lambda instr, pedido: lm([{"role": "system", "content": instr}, {"role": "user", "content": pedido}])
        print(json.dumps(otimizar(sk, executar, lm), ensure_ascii=False, indent=1))
    else:
        sys.exit(__doc__)
