"""Cérebro: usa um modelo local via Ollama (gratuito) se existir; senão, modo offline.

Nada aqui chama API paga. Só conecta em localhost.
"""
import json
import urllib.request

from .modes import MODES, system_prompt

OLLAMA_URL = "http://localhost:11434"


def ollama_models(url=OLLAMA_URL, timeout=1.0):
    try:
        with urllib.request.urlopen(url + "/api/tags", timeout=timeout) as r:
            return [m["name"] for m in json.load(r).get("models", [])]
    except Exception:
        return []


class OllamaBrain:
    def __init__(self, model, url=OLLAMA_URL):
        self.model, self.url = model, url
        self.name = f"ollama:{model}"

    def reply(self, mode, history, user_text, context=""):
        sys_p = system_prompt(mode) + ("\n" + context if context else "")
        msgs = [{"role": "system", "content": sys_p}]
        msgs += [{"role": r, "content": t} for r, t in history]
        msgs.append({"role": "user", "content": user_text})
        # Passo 1: rascunho; passo 2: autocrítica e versão final (raciocínio próprio).
        draft = self._chat(msgs)
        msgs += [{"role": "assistant", "content": draft},
                 {"role": "user", "content":
                  "Revise sua resposta: está concreta, realista e segura? "
                  "Entregue a versão final melhorada, curta, com a próxima ação."}]
        return self._chat(msgs)

    def _chat(self, msgs):
        body = json.dumps({"model": self.model, "messages": msgs, "stream": False}).encode()
        req = urllib.request.Request(self.url + "/api/chat", body,
                                     {"Content-Type": "application/json"})
        with urllib.request.urlopen(req, timeout=300) as r:
            return json.load(r)["message"]["content"].strip()


class OfflineBrain:
    """Sem IA generativa: conduz um roteiro de perguntas do modo e monta um plano."""
    name = "offline"

    def reply(self, mode, history, user_text, context=""):
        steps = MODES[mode]["steps"]
        answered = sum(1 for r, _ in history if r == "user") + 1  # inclui a mensagem atual
        if answered < len(steps):
            return f"Entendi. Próxima pergunta: {steps[answered]}"
        answers = [t for r, t in history if r == "user"] + [user_text]
        plan = "\n".join(f"- {s} -> {a}" for s, a in zip(steps, answers))
        return ("Com o que você me contou:\n" + plan +
                "\n\nPlano: escolha UMA ação para hoje (menos de 15 min), faça, e registre "
                "com `check`. Amanhã ajustamos. Para respostas mais inteligentes, instale o "
                "Ollama (grátis) e um modelo local.")


def pick_brain(prefer=None):
    models = ollama_models()
    if models:
        return OllamaBrain(prefer if prefer in models else models[0])
    return OfflineBrain()
