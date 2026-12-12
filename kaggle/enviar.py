#!/usr/bin/env python3
"""Envia o notebook ao SEU Kaggle e o executa (também serve para retomar depois que a sessão caiu).

Pré-requisitos (no seu computador, não neste repositório):
  pip install kaggle
  Token da API: kaggle.com/settings > API > Create New Token  (grava ~/.kaggle/kaggle.json, ou use a variável KAGGLE_API_TOKEN).
O token do Kaggle NUNCA entra no repositório. O segredo MAXIMUS_NODE_TOKEN é criado no site, em Add-ons > Secrets do notebook.

Uso: python kaggle/enviar.py --usuario SEU_USUARIO_KAGGLE [--slug maximus-no] [--gerar-so]
"""
import argparse
import json
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

AQUI = Path(__file__).resolve().parent


def metadados(usuario: str, slug: str) -> dict:
    if not re.fullmatch(r"[A-Za-z0-9_-]{2,40}", usuario) or not re.fullmatch(r"[a-z0-9-]{3,50}", slug):
        raise SystemExit("usuário ou slug fora do formato")
    return {
        "id": f"{usuario}/{slug}",
        "title": slug,
        "code_file": "maximus_kaggle_no.ipynb",
        "language": "python",
        "kernel_type": "notebook",
        "is_private": "true",
        "enable_gpu": "true",
        "enable_internet": "true",
        "dataset_sources": [],
        "competition_sources": [],
        "kernel_sources": [],
    }


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--usuario", required=True)
    ap.add_argument("--slug", default="maximus-no")
    ap.add_argument("--gerar-so", action="store_true", help="só monta a pasta e mostra, sem enviar")
    a = ap.parse_args()
    subprocess.run([sys.executable, str(AQUI / "gerar_notebook.py")], check=True)
    with tempfile.TemporaryDirectory() as t:
        pasta = Path(t)
        shutil.copy(AQUI / "maximus_kaggle_no.ipynb", pasta)
        (pasta / "kernel-metadata.json").write_text(json.dumps(metadados(a.usuario, a.slug), indent=1))
        if a.gerar_so:
            print((pasta / "kernel-metadata.json").read_text())
            return 0
        if not shutil.which("kaggle"):
            raise SystemExit("Instale o cliente do Kaggle: pip install kaggle")
        r = subprocess.run(["kaggle", "kernels", "push", "-p", str(pasta)])
        if r.returncode == 0:
            print("Enviado. Acompanhe: kaggle kernels status", f"{a.usuario}/{a.slug}")
            print("Lembrete: o segredo MAXIMUS_NODE_TOKEN precisa estar anexado ao notebook (Add-ons > Secrets) na primeira vez.")
        return r.returncode


if __name__ == "__main__":
    sys.exit(main())
