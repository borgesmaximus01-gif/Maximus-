#!/usr/bin/env python3
"""Gera kaggle/maximus_kaggle_no.ipynb a partir de maximus_kaggle_node.py (o notebook leva o script embutido, sem baixar nada do GitHub).
Uso: python kaggle/gerar_notebook.py          # grava o notebook
     python kaggle/gerar_notebook.py --checar # sai com 1 se o notebook gravado estiver desatualizado"""
import json
import sys
from pathlib import Path

AQUI = Path(__file__).resolve().parent


def fonte(txt: str) -> list[str]:
    return txt.splitlines(keepends=True)


def montar() -> dict:
    script = (AQUI / "maximus_kaggle_node.py").read_text(encoding="utf-8")
    md = """# Nó Kaggle do MAXIMUS

Serve um modelo aberto na GPU grátis do Kaggle e o oferece ao Conselho de IAs do Max.

**Antes de rodar**
1. Settings → Accelerator: **GPU T4 x2** (ou P100). Settings → Internet: **On** (exige telefone verificado na conta).
2. Add-ons → Secrets: crie `MAXIMUS_NODE_TOKEN` com um token seu (`python -c "import secrets;print(secrets.token_urlsafe(32))"`). Opcional: `MAXIMUS_URL` com o endereço do seu Max, para ele achar o túnel sozinho.
3. Rode tudo (ou **Save Version → Save & Run All**, que não fecha por inatividade). Use só para você: os termos do Kaggle são de uso pessoal.

O endereço do túnel aparece no log. No Max cole `ENDEREÇO|SEU_TOKEN` em Conexões → Conselho de IAs → Nó Kaggle. O token nunca é impresso.
"""
    segredos = '''import os
from kaggle_secrets import UserSecretsClient
_s = UserSecretsClient()
os.environ["MAXIMUS_NODE_TOKEN"] = _s.get_secret("MAXIMUS_NODE_TOKEN")
try:
    os.environ["MAXIMUS_URL"] = _s.get_secret("MAXIMUS_URL")
except Exception:
    print("MAXIMUS_URL não definido: cole o endereço do túnel à mão no Max.")
'''
    escrever = "%%writefile maximus_kaggle_node.py\n" + script
    rodar = "import subprocess, sys\nsubprocess.run([sys.executable, '-u', 'maximus_kaggle_node.py'], check=False)\n"
    def cel(tipo, txt):
        c = {"cell_type": tipo, "metadata": {}, "source": fonte(txt)}
        if tipo == "code":
            c.update(execution_count=None, outputs=[])
        return c
    return {
        "cells": [cel("markdown", md), cel("code", segredos), cel("code", escrever), cel("code", rodar)],
        "metadata": {"kernelspec": {"display_name": "Python 3", "language": "python", "name": "python3"}, "language_info": {"name": "python"}},
        "nbformat": 4,
        "nbformat_minor": 5,
    }


def main() -> int:
    alvo = AQUI / "maximus_kaggle_no.ipynb"
    novo = json.dumps(montar(), ensure_ascii=False, indent=1) + "\n"
    if "--checar" in sys.argv:
        return 0 if alvo.exists() and alvo.read_text(encoding="utf-8") == novo else 1
    alvo.write_text(novo, encoding="utf-8")
    print(f"gravado {alvo}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
