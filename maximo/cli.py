"""Interface de linha de comando do Máximo."""
import argparse
from datetime import date

from .brain import pick_brain
from .memory import Memory, DEFAULT_DB
from .modes import MODES

AJUDA = """Comandos: /modo <nome> | /modos | /meta <área> <texto> | /metas | /feito <id>
          /check <hábito> | /habitos | /sair   (qualquer outro texto conversa com o Máximo)"""


def context_for(mem):
    goals = mem.goals()
    ctx = ""
    if goals:
        ctx += "Metas abertas do usuário: " + "; ".join(f"[{a}] {t}" for _, a, t, _ in goals)
    return ctx


def handle(line, state, mem, brain):
    """Processa uma linha; devolve (resposta, continuar)."""
    line = line.strip()
    if not line:
        return "", True
    if not line.startswith("/"):
        mode = state["mode"]
        hist = mem.recent(mode)
        ans = brain.reply(mode, hist, line, context_for(mem))
        mem.remember(mode, "user", line)
        mem.remember(mode, "assistant", ans)
        return ans, True
    cmd, _, rest = line[1:].partition(" ")
    rest = rest.strip()
    if cmd == "sair":
        return "Até logo. Constância vence intensidade.", False
    if cmd == "modos":
        return "\n".join(f"{k}: {v['desc']}" for k, v in MODES.items()), True
    if cmd == "modo":
        if rest not in MODES:
            return f"Modo inválido. Use: {', '.join(MODES)}", True
        state["mode"] = rest
        return f"Modo {rest} ativo. {MODES[rest]['steps'][0]}", True
    if cmd == "meta":
        area, _, text = rest.partition(" ")
        if not text:
            return "Uso: /meta <área> <texto>", True
        return f"Meta #{mem.add_goal(area, text)} registrada.", True
    if cmd == "metas":
        g = mem.goals()
        return "\n".join(f"#{i} [{a}] {t}" for i, a, t, _ in g) or "Sem metas abertas.", True
    if cmd == "feito":
        ok = rest.isdigit() and mem.finish_goal(int(rest))
        return ("Meta concluída. Parabéns!" if ok else "Meta não encontrada."), True
    if cmd == "check":
        if not rest:
            return "Uso: /check <hábito>", True
        today = date.today().isoformat()
        mem.check_in(rest, today)
        return f"'{rest}' registrado. Sequência: {mem.streak(rest, today)} dia(s).", True
    if cmd == "habitos":
        today = date.today().isoformat()
        return "\n".join(f"{h}: {mem.streak(h, today)} dia(s)" for h in mem.habits()) \
            or "Sem hábitos ainda.", True
    return AJUDA, True


def main(argv=None):
    p = argparse.ArgumentParser(prog="maximo", description="Máximo: seu treinador pessoal local")
    p.add_argument("--modo", default="geral", choices=list(MODES))
    p.add_argument("--modelo", help="modelo do Ollama (opcional)")
    p.add_argument("--db", default=str(DEFAULT_DB))
    a = p.parse_args(argv)
    mem, brain = Memory(a.db), pick_brain(a.modelo)
    state = {"mode": a.modo}
    print(f"Máximo online (cérebro: {brain.name}). Modo: {a.modo}.\n{AJUDA}")
    while True:
        try:
            line = input(f"[{state['mode']}] > ")
        except (EOFError, KeyboardInterrupt):
            print()
            break
        out, go = handle(line, state, mem, brain)
        if out:
            print(out)
        if not go:
            break


if __name__ == "__main__":
    main()
