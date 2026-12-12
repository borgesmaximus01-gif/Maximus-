#!/usr/bin/env python3
"""
Ponte do MAXIMUS: deixa o site controlar ESTE computador, só pelo que você permitir.

Uso:
    python maximus_ponte.py              # modo seguro (ações da lista)
    python maximus_ponte.py --total      # libera comandos livres; cada um pede "s" aqui no terminal
    python maximus_ponte.py --origem https://meu-dominio.com

Segurança:
- Escuta só em 127.0.0.1 (nada da rede chega aqui) e confere o cabeçalho Host (contra DNS rebinding).
- Exige o token de pareamento (gerado no primeiro uso e guardado em ~/.maximus-ponte.json).
- Só aceita pedidos das origens da lista (CORS), com limite de tamanho e de ritmo.
- Desligar, suspender, comandos marcados e qualquer comando livre pedem confirmação AQUI, no teclado do PC.
  Um site comprometido não consegue confirmar por você.
Só biblioteca padrão do Python 3.9+. Windows, macOS e Linux.
"""
from __future__ import annotations

import argparse
import json
import os
import platform
import re
import secrets
import socket
import subprocess
import sys
import threading
import time
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

VERSAO = "1.0"
PORTA_PADRAO = 47800
ORIGENS_PADRAO = ["https://maximus-virtus-honor.vercel.app", "http://localhost:3000", "http://127.0.0.1:3000"]
CONFIG = Path(os.environ.get("MAXIMUS_PONTE_CONFIG", Path.home() / ".maximus-ponte.json"))
MAX_CORPO = 64 * 1024
MAX_LEITURA = 200 * 1024
SISTEMA = platform.system()  # "Windows", "Darwin", "Linux"

TECLAS_WIN = {"tocar_pausar": 0xB3, "proxima": 0xB0, "anterior": 0xB1, "volume_mais": 0xAF, "volume_menos": 0xAE, "mudo": 0xAD}


def carregar_config(caminho: Path = CONFIG) -> dict:
    cfg: dict = {}
    if caminho.exists():
        try:
            cfg = json.loads(caminho.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            print("Aviso: config ilegível; criando uma nova.", file=sys.stderr)
            cfg = {}
    mudou = False
    if not isinstance(cfg.get("token"), str) or not re.fullmatch(r"[A-Za-z0-9_-]{32,128}", cfg["token"]):
        cfg["token"] = secrets.token_urlsafe(32)
        mudou = True
    cfg.setdefault("porta", PORTA_PADRAO)
    cfg.setdefault("origens", list(ORIGENS_PADRAO))
    cfg.setdefault("apps", apps_padrao())
    cfg.setdefault("comandos", {})
    cfg.setdefault("pastas", {})
    if mudou or not caminho.exists():
        caminho.write_text(json.dumps(cfg, indent=2, ensure_ascii=False), encoding="utf-8")
        try:
            os.chmod(caminho, 0o600)
        except OSError:
            pass
    return cfg


def apps_padrao() -> dict:
    if SISTEMA == "Windows":
        return {"spotify": ["cmd", "/c", "start", "", "spotify:"], "explorador": ["explorer.exe"], "calculadora": ["calc.exe"], "bloco de notas": ["notepad.exe"]}
    if SISTEMA == "Darwin":
        return {"spotify": ["open", "-a", "Spotify"], "finder": ["open", "-a", "Finder"], "calculadora": ["open", "-a", "Calculator"], "notas": ["open", "-a", "Notes"]}
    return {"spotify": ["spotify"], "arquivos": ["xdg-open", str(Path.home())], "calculadora": ["gnome-calculator"]}


def rodar(argv: list[str], espera: bool = False) -> str:
    """Roda um programa sem shell (nada de interpretar texto do site)."""
    if espera:
        r = subprocess.run(argv, capture_output=True, text=True, timeout=30)
        return (r.stdout + r.stderr)[-4000:]
    subprocess.Popen(argv, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    return ""


def tecla_midia(nome: str) -> None:
    if nome not in TECLAS_WIN:
        raise ValueError("Tecla desconhecida.")
    if SISTEMA == "Windows":
        import ctypes

        vk = TECLAS_WIN[nome]
        ctypes.windll.user32.keybd_event(vk, 0, 0, 0)  # type: ignore[attr-defined]
        ctypes.windll.user32.keybd_event(vk, 0, 2, 0)  # type: ignore[attr-defined]
    elif SISTEMA == "Darwin":
        scripts = {
            "tocar_pausar": 'tell application "Spotify" to playpause',
            "proxima": 'tell application "Spotify" to next track',
            "anterior": 'tell application "Spotify" to previous track',
            "volume_mais": "set volume output volume ((output volume of (get volume settings)) + 8)",
            "volume_menos": "set volume output volume ((output volume of (get volume settings)) - 8)",
            "mudo": "set volume output muted (not (output muted of (get volume settings)))",
        }
        rodar(["osascript", "-e", scripts[nome]], espera=True)
    else:
        mapa = {
            "tocar_pausar": ["playerctl", "play-pause"],
            "proxima": ["playerctl", "next"],
            "anterior": ["playerctl", "previous"],
            "volume_mais": ["pactl", "set-sink-volume", "@DEFAULT_SINK@", "+5%"],
            "volume_menos": ["pactl", "set-sink-volume", "@DEFAULT_SINK@", "-5%"],
            "mudo": ["pactl", "set-sink-mute", "@DEFAULT_SINK@", "toggle"],
        }
        rodar(mapa[nome], espera=True)


def energia(acao: str) -> None:
    tabela = {
        "Windows": {"bloquear": ["rundll32.exe", "user32.dll,LockWorkStation"], "suspender": ["rundll32.exe", "powrprof.dll,SetSuspendState", "0,1,0"], "desligar": ["shutdown", "/s", "/t", "60"]},
        "Darwin": {"bloquear": ["pmset", "displaysleepnow"], "suspender": ["pmset", "sleepnow"], "desligar": ["osascript", "-e", 'tell app "System Events" to shut down']},
        "Linux": {"bloquear": ["loginctl", "lock-session"], "suspender": ["systemctl", "suspend"], "desligar": ["systemctl", "poweroff"]},
    }
    rodar(tabela.get(SISTEMA, tabela["Linux"])[acao])


def acordar(mac: str) -> None:
    """Wake-on-LAN: acorda OUTRO computador da rede (rode a ponte num aparelho sempre ligado)."""
    limpo = re.sub(r"[^0-9A-Fa-f]", "", mac)
    if len(limpo) != 12:
        raise ValueError("MAC inválido.")
    pacote = b"\xff" * 6 + bytes.fromhex(limpo) * 16
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
        s.setsockopt(socket.SOL_SOCKET, socket.SO_BROADCAST, 1)
        s.sendto(pacote, ("255.255.255.255", 9))


def dentro(base: Path, rel: str) -> Path:
    """Resolve rel dentro de base; recusa ../, links para fora e caminhos absolutos."""
    raiz = base.expanduser().resolve()
    alvo = (raiz / rel).resolve()
    if alvo != raiz and raiz not in alvo.parents:
        raise PermissionError("Fora da pasta permitida.")
    return alvo


class Confirmador:
    """Pergunta no terminal, um pedido por vez. Em testes, troque por uma função."""

    def __init__(self, perguntar=None):
        self.trava = threading.Lock()
        self.perguntar = perguntar or self._terminal

    @staticmethod
    def _terminal(texto: str) -> bool:
        try:
            return input(f"\n[MAXIMUS] {texto}\nPermitir? [s/N] ").strip().lower() in ("s", "sim", "y")
        except EOFError:
            return False

    def __call__(self, texto: str) -> bool:
        with self.trava:
            return bool(self.perguntar(texto))


class Ritmo:
    def __init__(self, por_minuto: int = 60):
        self.max = por_minuto
        self.marcas: list[float] = []
        self.trava = threading.Lock()

    def ok(self) -> bool:
        with self.trava:
            agora = time.monotonic()
            self.marcas = [m for m in self.marcas if agora - m < 60]
            if len(self.marcas) >= self.max:
                return False
            self.marcas.append(agora)
            return True


def criar_servidor(cfg: dict, total: bool = False, confirmar: Confirmador | None = None, porta: int | None = None) -> ThreadingHTTPServer:
    confirmar = confirmar or Confirmador()
    ritmo = Ritmo()
    porta_real = porta if porta is not None else int(cfg["porta"])
    origens = set(cfg["origens"])

    def executar(pedido: dict) -> dict:
        acao = pedido.get("acao")
        if acao == "abrir_url":
            url = str(pedido.get("url", ""))
            if not re.match(r"^https?://[^\s]{1,2000}$", url):
                raise ValueError("Só endereços http(s).")
            webbrowser.open(url)
            return {"ok": True, "texto": "Abri no navegador."}
        if acao == "abrir_app":
            nome = str(pedido.get("nome", "")).lower()
            argv = cfg["apps"].get(nome)
            if not isinstance(argv, list) or not argv:
                raise LookupError(f"App não cadastrado: {nome}. Cadastre em {CONFIG}.")
            rodar([str(a) for a in argv])
            return {"ok": True, "texto": f"Abrindo {nome}."}
        if acao == "midia":
            tecla_midia(str(pedido.get("tecla", "")))
            return {"ok": True, "texto": "Feito."}
        if acao in ("bloquear", "suspender", "desligar"):
            if acao != "bloquear" and not confirmar(f"O site pediu para {acao} o computador."):
                raise PermissionError("Recusado no computador.")
            energia(acao)
            return {"ok": True, "texto": "Desligando em 60 s (cancele com shutdown /a)." if acao == "desligar" and SISTEMA == "Windows" else "Feito."}
        if acao == "comando":
            nome = str(pedido.get("nome", ""))
            c = cfg["comandos"].get(nome)
            if not isinstance(c, dict) or not isinstance(c.get("argv"), list):
                raise LookupError("Comando não cadastrado.")
            if c.get("confirmar", True) and not confirmar(f"Rodar o comando cadastrado “{nome}”: {' '.join(map(str, c['argv']))}"):
                raise PermissionError("Recusado no computador.")
            return {"ok": True, "texto": rodar([str(a) for a in c["argv"]], espera=True) or "Feito."}
        if acao == "executar":
            if not total:
                raise PermissionError("Comandos livres estão desligados. Rode a ponte com --total.")
            linha = str(pedido.get("linha", ""))[:500]
            if not linha.strip():
                raise ValueError("Comando vazio.")
            if not confirmar(f"O site pediu para executar:\n    {linha}"):
                raise PermissionError("Recusado no computador.")
            r = subprocess.run(linha, shell=True, capture_output=True, text=True, timeout=60)  # noqa: S602 (confirmado no terminal)
            return {"ok": r.returncode == 0, "texto": (r.stdout + r.stderr)[-20000:] or f"Saiu com código {r.returncode}."}
        if acao in ("listar", "ler"):
            pasta = cfg["pastas"].get(str(pedido.get("pasta", "")))
            if not isinstance(pasta, str):
                raise LookupError("Pasta não cadastrada.")
            alvo = dentro(Path(pasta), str(pedido.get("caminho", "")))
            if acao == "listar":
                if not alvo.is_dir():
                    raise LookupError("Não é uma pasta.")
                itens = sorted(alvo.iterdir(), key=lambda p: (not p.is_dir(), p.name.lower()))[:200]
                return {"ok": True, "itens": [{"nome": p.name, "pasta": p.is_dir(), "tamanho": p.stat().st_size if p.is_file() else 0} for p in itens if not p.name.startswith(".")]}
            if not alvo.is_file():
                raise LookupError("Arquivo não encontrado.")
            dados = alvo.read_bytes()[:MAX_LEITURA]
            return {"ok": True, "texto": dados.decode("utf-8", errors="replace")}
        if acao == "acordar":
            acordar(str(pedido.get("mac", "")))
            return {"ok": True, "texto": "Sinal de acordar enviado."}
        raise LookupError("Ação desconhecida.")

    class Manipulador(BaseHTTPRequestHandler):
        server_version = "MaximusPonte/" + VERSAO
        sys_version = ""

        def log_message(self, formato, *args):  # registro curto no terminal
            sys.stderr.write("[ponte] " + (formato % args) + "\n")

        def _host_ok(self) -> bool:
            host = (self.headers.get("Host") or "").lower()
            p = self.server.server_address[1]
            return host in (f"127.0.0.1:{p}", f"localhost:{p}")

        def _cors(self) -> str | None:
            o = self.headers.get("Origin")
            return o if o in origens else None

        def _resposta(self, status: int, corpo: dict, origem: str | None):
            dados = json.dumps(corpo, ensure_ascii=False).encode("utf-8")
            self.send_response(status)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(dados)))
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            if origem:
                self.send_header("Access-Control-Allow-Origin", origem)
                self.send_header("Vary", "Origin")
            self.end_headers()
            self.wfile.write(dados)

        def _barrar(self) -> tuple[bool, str | None]:
            origem = self._cors()
            if not self._host_ok():
                self._resposta(421, {"erro": "Host não permitido."}, None)
                return True, None
            if self.headers.get("Origin") and not origem:
                self._resposta(403, {"erro": "Origem não permitida."}, None)
                return True, None
            if not ritmo.ok():
                self._resposta(429, {"erro": "Calma: muitos pedidos."}, origem)
                return True, origem
            auth = self.headers.get("Authorization") or ""
            if not secrets.compare_digest(auth.encode(), f"Bearer {cfg['token']}".encode()):
                self._resposta(401, {"erro": "Token de pareamento inválido."}, origem)
                return True, origem
            return False, origem

        def do_OPTIONS(self):
            origem = self._cors()
            if not self._host_ok() or not origem:
                self.send_response(403)
                self.end_headers()
                return
            self.send_response(204)
            self.send_header("Access-Control-Allow-Origin", origem)
            self.send_header("Access-Control-Allow-Methods", "GET, POST")
            self.send_header("Access-Control-Allow-Headers", "Authorization, Content-Type")
            self.send_header("Access-Control-Allow-Private-Network", "true")
            self.send_header("Access-Control-Max-Age", "600")
            self.send_header("Vary", "Origin")
            self.end_headers()

        def do_GET(self):
            barrado, origem = self._barrar()
            if barrado:
                return
            if self.path != "/estado":
                return self._resposta(404, {"erro": "Não encontrado."}, origem)
            self._resposta(200, {"nome": socket.gethostname()[:60], "sistema": SISTEMA, "versao": VERSAO, "total": total, "apps": sorted(cfg["apps"]), "comandos": sorted(cfg["comandos"]), "pastas": sorted(cfg["pastas"])}, origem)

        def do_POST(self):
            barrado, origem = self._barrar()
            if barrado:
                return
            if self.path != "/acao":
                return self._resposta(404, {"erro": "Não encontrado."}, origem)
            if not (self.headers.get("Content-Type") or "").startswith("application/json"):
                return self._resposta(415, {"erro": "Use JSON."}, origem)
            try:
                tamanho = int(self.headers.get("Content-Length") or 0)
            except ValueError:
                tamanho = MAX_CORPO + 1
            if tamanho <= 0 or tamanho > MAX_CORPO:
                return self._resposta(413, {"erro": "Pedido grande demais."}, origem)
            try:
                pedido = json.loads(self.rfile.read(tamanho))
                if not isinstance(pedido, dict):
                    raise ValueError
            except ValueError:
                return self._resposta(400, {"erro": "JSON inválido."}, origem)
            try:
                self.log_message("ação %s", str(pedido.get("acao"))[:40])
                self._resposta(200, executar(pedido), origem)
            except PermissionError as e:
                self._resposta(403, {"erro": str(e)}, origem)
            except LookupError as e:
                self._resposta(404, {"erro": str(e)}, origem)
            except (ValueError, subprocess.TimeoutExpired) as e:
                self._resposta(400, {"erro": str(e) or "Pedido inválido."}, origem)
            except (OSError, subprocess.SubprocessError):
                self._resposta(500, {"erro": "O computador não conseguiu fazer isso (programa ausente?)."}, origem)

    servidor = ThreadingHTTPServer(("127.0.0.1", porta_real), Manipulador)
    servidor.daemon_threads = True
    return servidor


def main(argv: list[str] | None = None) -> None:
    p = argparse.ArgumentParser(description="Ponte do MAXIMUS para este computador.")
    p.add_argument("--total", action="store_true", help="libera comandos livres (cada um pede confirmação aqui)")
    p.add_argument("--porta", type=int, help=f"porta local (padrão {PORTA_PADRAO})")
    p.add_argument("--origem", action="append", default=[], help="site extra que pode usar a ponte")
    a = p.parse_args(argv)
    cfg = carregar_config()
    for o in a.origem:
        if re.match(r"^https?://[A-Za-z0-9.\-]+(:\d+)?$", o) and o not in cfg["origens"]:
            cfg["origens"].append(o)
    porta = a.porta or int(cfg["porta"])
    srv = criar_servidor(cfg, total=a.total, porta=porta)
    print(f"Ponte do MAXIMUS {VERSAO} em http://127.0.0.1:{porta}  ({SISTEMA})")
    print(f"Token de pareamento (cole no MAXIMUS, em Império > Conexões > Seu PC):\n\n    {cfg['token']}\n")
    print(f"Modo: {'TOTAL (comandos livres com confirmação)' if a.total else 'seguro'}. Config: {CONFIG}")
    print("Ctrl+C para parar.")
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        print("\nPonte encerrada.")


if __name__ == "__main__":
    main()
