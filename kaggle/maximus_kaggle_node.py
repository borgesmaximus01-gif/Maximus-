#!/usr/bin/env python3
"""
Nó Kaggle do MAXIMUS: serve um modelo aberto na GPU grátis do Kaggle e o oferece ao Conselho de IAs do Max.

Roda DENTRO de um notebook do Kaggle (GPU ligada, Internet ligada). Só biblioteca padrão do Python 3.9+.

O que ele faz, em ordem:
  1. Mede o hardware de verdade (nvidia-smi, /proc/meminfo, cgroup, df) e escolhe um modelo que cabe.
  2. Baixa o modelo (GGUF, Hugging Face) e sobe o llama.cpp (llama-server) só em 127.0.0.1.
  3. Sobe uma porta de entrada com autenticação (token Bearer) na frente do modelo: só 3 rotas, corpo limitado, ritmo limitado.
  4. Abre um túnel grátis (Cloudflare Quick Tunnel) para essa porta e imprime o endereço.
  5. Anuncia o endereço novo ao registro do Max (opcional) e repete a cada minuto (batimento).
  6. Vigia: se o modelo ou o túnel cair, reinicia e anuncia o endereço novo. Antes do teto da sessão, encerra de forma limpa.

Segurança:
  - O token vem de MAXIMUS_NODE_TOKEN (Segredo do Kaggle). Nunca é impresso, gravado em arquivo ou enviado ao registro
    (ao registro vai só um valor derivado dele).
  - O modelo escuta só em 127.0.0.1; o túnel aponta para a porta de entrada, que exige o token em toda rota.
  - Nada é simulado: se algo falhar, o erro é dito e o nó não finge estar vivo.

Termos: o Kaggle limita o uso a fins pessoais e não comerciais e tem cotas. Use só para você. Veja kaggle/LEIAME.md.
"""
from __future__ import annotations

import argparse
import base64
import hashlib
import hmac
import http.client
import json
import os
import re
import shutil
import signal
import subprocess
import sys
import tempfile
import threading
import time
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

VERSAO = "1.0"
PORTA_MODELO = 8081
PORTA_ENTRADA = 8080
MAX_CORPO = 256 * 1024
MAX_TOKENS_TETO = 4096
SIMULTANEOS = 2
RITMO_POR_MIN = 60
MAX_IMAGEM_3D = 3 * 1024 * 1024
MAX_GLB = 24 * 1024 * 1024
TEMPO_3D_S = 300
URL_TUNEL = re.compile(r"https://[a-z0-9-]+(?:-[a-z0-9]+)*\.trycloudflare\.com")
TOKEN_OK = re.compile(r"^[A-Za-z0-9_-]{24,128}$")
RAIZ_PADRAO = Path("/kaggle/working/maximus-no") if Path("/kaggle/working").exists() else Path.home() / ".maximus-no"

# Modelos que cabem em GPUs do Kaggle (2× T4 = ~30 GiB de VRAM somados; P100 = 16 GiB). Os nomes de repositório/arquivo
# do Hugging Face foram escritos de memória e o nó CONFERE se existem antes de baixar (HEAD); se não existirem, ele diz e para.
# Use --hf-repo/--hf-arquivo para escolher outro.
PERFIS = [
    # (VRAM mínima em MiB, apelido servido, repo, arquivo, contexto)
    (28_000, "qwen3-30b-a3b", "unsloth/Qwen3-30B-A3B-GGUF", "Qwen3-30B-A3B-Q4_K_M.gguf", 16384),
    (13_500, "gpt-oss-20b", "ggml-org/gpt-oss-20b-GGUF", "gpt-oss-20b-mxfp4.gguf", 16384),
    (0, "qwen3-4b", "unsloth/Qwen3-4B-GGUF", "Qwen3-4B-Q4_K_M.gguf", 8192),
]


def log(msg: str) -> None:
    print(f"[maximus-no {time.strftime('%H:%M:%S')}] {msg}", flush=True)


# ----------------------------------------------------------------------------- hardware (medido, nunca assumido)
def _run(argv: list[str], timeout: int = 15) -> str:
    try:
        return subprocess.run(argv, capture_output=True, text=True, timeout=timeout).stdout
    except (OSError, subprocess.SubprocessError):
        return ""


def ler_gpus(saida: str) -> list[dict]:
    """Linhas `nome, MiB` do `nvidia-smi --query-gpu=name,memory.total --format=csv,noheader,nounits`."""
    gpus = []
    for linha in saida.strip().splitlines():
        partes = [p.strip() for p in linha.rsplit(",", 1)]
        if len(partes) == 2 and partes[1].isdigit():
            gpus.append({"nome": partes[0][:60], "vram_mib": int(partes[1])})
    return gpus


def ler_ram_mib(meminfo: str, limite_cgroup: str | None = None) -> int:
    """MemTotal do /proc/meminfo; se o cgroup impuser um teto menor (contêiner), vale o teto."""
    m = re.search(r"^MemTotal:\s+(\d+)\s+kB", meminfo, re.M)
    total = int(m.group(1)) // 1024 if m else 0
    if limite_cgroup and limite_cgroup.strip().isdigit():
        teto = int(limite_cgroup.strip()) // (1024 * 1024)
        if 0 < teto < total or total == 0:
            total = teto
    return total


def medir_hardware(pasta: Path | None = None) -> dict:
    gpus = ler_gpus(_run(["nvidia-smi", "--query-gpu=name,memory.total", "--format=csv,noheader,nounits"]))
    try:
        meminfo = Path("/proc/meminfo").read_text()
    except OSError:
        meminfo = ""
    cg = None
    for c in ("/sys/fs/cgroup/memory.max", "/sys/fs/cgroup/memory/memory.limit_in_bytes"):
        try:
            cg = Path(c).read_text()
            break
        except OSError:
            continue
    try:
        cpus = len(os.sched_getaffinity(0))
    except AttributeError:
        cpus = os.cpu_count() or 0
    disco = None
    try:
        alvo = pasta or RAIZ_PADRAO
        alvo = alvo if alvo.exists() else Path(".")
        disco = round(shutil.disk_usage(alvo).total / 2**30, 1)
    except OSError:
        pass
    return {"gpus": gpus, "ram_mib": ler_ram_mib(meminfo, cg), "disco_trabalho_gib": disco, "cpus": cpus}


def escolher_perfil(hw: dict):
    vram = sum(g["vram_mib"] for g in hw["gpus"])
    for p in PERFIS:
        if vram >= p[0]:
            return p
    return PERFIS[-1]


# ----------------------------------------------------------------------------- identidade no registro (igual ao navegador)
def identidade(token: str) -> tuple[str, str]:
    """id e auth derivados do token; o token em si nunca sai do nó. Igual a `identidadeNo` em src/lib/kaggle.ts."""
    i = hashlib.sha256(f"maximus-no-id:{token}".encode()).hexdigest()[:32]
    a = hashlib.sha256(f"maximus-no-auth:{token}".encode()).hexdigest()
    return i, a


# ----------------------------------------------------------------------------- porta de entrada autenticada
class Estado:
    """O que o nó sabe de si mesmo. Compartilhado entre a porta de entrada, o vigia e o batimento."""

    def __init__(self, token: str, hw: dict, modelo: str, backend: str, max_horas: float):
        self.token = token
        self.hw = hw
        self.modelo = modelo
        self.backend = backend
        self.max_horas = max_horas
        self.inicio = time.time()
        self.backend_vivo = False
        self.url: str | None = None
        self.lock = threading.Lock()
        self.vagas = threading.Semaphore(SIMULTANEOS)
        self.janela: list[float] = []

    def json(self) -> dict:
        return {"vivo": bool(self.backend_vivo and self.url), "modelo": self.modelo, "backend": self.backend, "hardware": self.hw, "sessao_s": int(time.time() - self.inicio), "sessao_max_h": self.max_horas}

    def ritmo_ok(self) -> bool:
        agora = time.time()
        with self.lock:
            self.janela = [t for t in self.janela if agora - t < 60]
            if len(self.janela) >= RITMO_POR_MIN:
                return False
            self.janela.append(agora)
            return True


# ----------------------------------------------------------------------------- imagem -> 3D (TripoSR)
def eh_png_ou_jpeg(b: bytes) -> bool:
    return b[:8] == b"\x89PNG\r\n\x1a\n" or b[:3] == b"\xff\xd8\xff"


def executar_triposr(argv: list[str], timeout: int) -> int:
    """Roda o TripoSR como processo filho, sem shell. Separado para os testes trocarem por um falso."""
    return subprocess.run(argv, capture_output=True, timeout=timeout, check=False).returncode


def gerar_glb(imagem: bytes, pasta_triposr: Path | None, runner=executar_triposr, timeout: int = TEMPO_3D_S) -> bytes:
    """
    Gera um GLB a partir de UMA imagem com o TripoSR (MIT) já instalado em `pasta_triposr` (git clone + requirements).
    Levanta ValueError (pedido ruim) ou RuntimeError (o gerador falhou); nunca devolve um modelo inventado.
    O comando segue o README do TripoSR (`python run.py <imagem> --output-dir <pasta> --model-save-format glb`);
    NÃO foi executado numa GPU nesta sessão de desenvolvimento.
    """
    if pasta_triposr is None or not (pasta_triposr / "run.py").is_file():
        raise RuntimeError("TripoSR não está instalado neste nó (use --triposr com a pasta clonada)")
    if not imagem or len(imagem) > MAX_IMAGEM_3D or not eh_png_ou_jpeg(imagem):
        raise ValueError("imagem inválida: envie PNG ou JPEG de até 3 MiB")
    with tempfile.TemporaryDirectory(prefix="maximus3d-") as tmp:
        entrada = Path(tmp) / "entrada.png"
        saida = Path(tmp) / "saida"
        entrada.write_bytes(imagem)
        argv = [sys.executable, str(pasta_triposr / "run.py"), str(entrada), "--output-dir", str(saida), "--model-save-format", "glb"]
        try:
            codigo = runner(argv, timeout)
        except subprocess.TimeoutExpired as e:
            raise RuntimeError("o TripoSR passou do tempo limite") from e
        achados = sorted(saida.rglob("*.glb")) if saida.exists() else []
        if codigo != 0 or not achados:
            raise RuntimeError("o TripoSR não produziu um GLB")
        glb = achados[0].read_bytes()
        if len(glb) > MAX_GLB or glb[:4] != b"glTF":
            raise RuntimeError("o arquivo produzido não é um GLB válido")
        return glb


def criar_entrada(estado: Estado, porta: int, porta_modelo: int, pasta_triposr: Path | None = None, runner=executar_triposr) -> ThreadingHTTPServer:
    token_b = estado.token.encode()

    class H(BaseHTTPRequestHandler):
        server_version = "MaximusNo"
        sys_version = ""
        protocol_version = "HTTP/1.1"

        def log_message(self, *a):  # nunca registra cabeçalhos nem corpo
            pass

        def _resp(self, code: int, obj: dict | None = None, raw: bytes | None = None, ctype: str = "application/json") -> None:
            corpo = raw if raw is not None else json.dumps(obj or {}).encode()
            self.send_response(code)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(corpo)))
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.end_headers()
            self.wfile.write(corpo)

        def _autorizado(self) -> bool:
            h = self.headers.get("Authorization", "")
            if not h.startswith("Bearer "):
                return False
            return hmac.compare_digest(h[7:].encode(), token_b)

        def _cabeca(self) -> bool:
            if not self._autorizado():
                self._resp(401, {"error": "não autorizado"})
                return False
            return True

        def do_GET(self):
            if not self._cabeca():
                return
            caminho = self.path.split("?", 1)[0]
            if caminho == "/maximus/estado":
                return self._resp(200, estado.json())
            if caminho == "/v1/models":
                return self._resp(200, {"object": "list", "data": [{"id": estado.modelo, "object": "model", "owned_by": "kaggle-node"}]})
            self._resp(404, {"error": "rota não existe"})

        def _gerar_3d(self, pasta: Path | None, run) -> None:
            if pasta is None:
                return self._resp(501, {"error": "este nó não tem o TripoSR instalado"})
            if not estado.ritmo_ok():
                return self._resp(429, {"error": "devagar"})
            try:
                n = int(self.headers.get("Content-Length", "0"))
            except ValueError:
                return self._resp(400, {"error": "Content-Length inválido"})
            if n <= 0 or n > MAX_IMAGEM_3D * 2:
                return self._resp(413, {"error": "corpo fora do limite"})
            try:
                corpo = json.loads(self.rfile.read(n))
                imagem = base64.b64decode(corpo["imagem_base64"], validate=True)
            except (ValueError, KeyError, TypeError):
                return self._resp(400, {"error": "JSON ou imagem inválidos"})
            if not estado.vagas.acquire(blocking=False):
                return self._resp(429, {"error": "ocupado"})
            try:
                glb = gerar_glb(imagem, pasta, run)
                self._resp(200, {"glb_base64": base64.b64encode(glb).decode(), "gerador": "triposr"})
            except ValueError as e:
                self._resp(400, {"error": str(e)})
            except RuntimeError as e:
                self._resp(502, {"error": str(e)})
            finally:
                estado.vagas.release()

        def do_POST(self):
            if not self._cabeca():
                return
            rota = self.path.split("?", 1)[0]
            if rota == "/maximus/3d":
                return self._gerar_3d(pasta_triposr, runner)
            if rota != "/v1/chat/completions":
                return self._resp(404, {"error": "rota não existe"})
            if not estado.backend_vivo:
                return self._resp(503, {"error": "modelo ainda não está pronto"})
            if not estado.ritmo_ok():
                return self._resp(429, {"error": "devagar"})
            try:
                n = int(self.headers.get("Content-Length", "0"))
            except ValueError:
                return self._resp(400, {"error": "Content-Length inválido"})
            if n <= 0 or n > MAX_CORPO:
                return self._resp(413, {"error": "corpo fora do limite"})
            try:
                pedido = json.loads(self.rfile.read(n))
                if not isinstance(pedido, dict):
                    raise ValueError
            except ValueError:
                return self._resp(400, {"error": "JSON inválido"})
            pedido["model"] = estado.modelo
            mt = pedido.get("max_tokens")
            pedido["max_tokens"] = min(int(mt), MAX_TOKENS_TETO) if isinstance(mt, int) and mt > 0 else MAX_TOKENS_TETO
            # o túnel grátis não entrega SSE: respostas sempre inteiras
            pedido["stream"] = False
            if not estado.vagas.acquire(blocking=False):
                return self._resp(429, {"error": "ocupado"})
            try:
                c = http.client.HTTPConnection("127.0.0.1", porta_modelo, timeout=600)
                c.request("POST", "/v1/chat/completions", body=json.dumps(pedido), headers={"Content-Type": "application/json"})
                r = c.getresponse()
                dados = r.read(4 * 1024 * 1024)
                self._resp(r.status, raw=dados)
                c.close()
            except (OSError, http.client.HTTPException):
                self._resp(502, {"error": "o modelo não respondeu"})
            finally:
                estado.vagas.release()

    srv = ThreadingHTTPServer(("127.0.0.1", porta), H)
    srv.daemon_threads = True
    return srv


# ----------------------------------------------------------------------------- modelo (llama.cpp)
def conferir_arquivo_hf(repo: str, arquivo: str) -> None:
    url = f"https://huggingface.co/{repo}/resolve/main/{arquivo}"
    try:
        req = urllib.request.Request(url, method="HEAD")
        urllib.request.urlopen(req, timeout=30).close()
    except urllib.error.URLError as e:
        raise SystemExit(f"Não achei {repo}/{arquivo} no Hugging Face ({e}). Escolha outro com --hf-repo e --hf-arquivo, e confira se a Internet do notebook está ligada.")


def baixar(repo: str, arquivo: str, pasta: Path) -> Path:
    destino = pasta / arquivo
    url = f"https://huggingface.co/{repo}/resolve/main/{arquivo}"
    pasta.mkdir(parents=True, exist_ok=True)
    parcial = destino.with_suffix(destino.suffix + ".parte")
    if destino.exists():
        log(f"modelo já em cache: {destino.name}")
        return destino
    for tentativa in range(1, 6):
        ja = parcial.stat().st_size if parcial.exists() else 0
        req = urllib.request.Request(url, headers={"Range": f"bytes={ja}-"} if ja else {})
        try:
            with urllib.request.urlopen(req, timeout=60) as r, open(parcial, "ab" if ja and r.status == 206 else "wb") as f:
                while True:
                    bloco = r.read(8 * 1024 * 1024)
                    if not bloco:
                        break
                    f.write(bloco)
            parcial.rename(destino)
            return destino
        except (urllib.error.URLError, OSError) as e:
            log(f"download interrompido ({e}); tentativa {tentativa}/5")
            time.sleep(5 * tentativa)
    raise SystemExit("Não consegui baixar o modelo. Veja a Internet e o espaço em disco.")


def achar_llama_server(pasta: Path) -> str:
    for c in (shutil.which("llama-server"), str(pasta / "llama.cpp/build/bin/llama-server")):
        if c and Path(c).exists():
            return c
    log("llama-server não encontrado: compilando o llama.cpp com CUDA (leva uns 10 a 20 minutos na primeira vez)")
    fonte = pasta / "llama.cpp"
    if not fonte.exists():
        subprocess.run(["git", "clone", "--depth", "1", "https://github.com/ggml-org/llama.cpp", str(fonte)], check=True)
    # 60 = P100, 75 = T4
    subprocess.run(["cmake", "-S", str(fonte), "-B", str(fonte / "build"), "-DGGML_CUDA=ON", "-DCMAKE_CUDA_ARCHITECTURES=60;75", "-DLLAMA_CURL=OFF", "-DCMAKE_BUILD_TYPE=Release"], check=True)
    subprocess.run(["cmake", "--build", str(fonte / "build"), "--target", "llama-server", "-j", str(os.cpu_count() or 2)], check=True)
    return str(fonte / "build/bin/llama-server")


def subir_modelo(binario: str, gguf: Path, apelido: str, ctx: int, tem_gpu: bool, porta: int) -> subprocess.Popen:
    argv = [binario, "-m", str(gguf), "--host", "127.0.0.1", "--port", str(porta), "-c", str(ctx), "--alias", apelido, "--jinja"]
    if tem_gpu:
        argv += ["-ngl", "999", "--split-mode", "layer"]
    return subprocess.Popen(argv, stdout=open(RAIZ_PADRAO / "llama.log", "ab") if RAIZ_PADRAO.exists() else subprocess.DEVNULL, stderr=subprocess.STDOUT)


def modelo_saudavel(porta: int) -> bool:
    try:
        c = http.client.HTTPConnection("127.0.0.1", porta, timeout=5)
        c.request("GET", "/health")
        ok = c.getresponse().status == 200
        c.close()
        return ok
    except (OSError, http.client.HTTPException):
        return False


# ----------------------------------------------------------------------------- túnel
def achar_cloudflared(pasta: Path) -> str:
    c = shutil.which("cloudflared")
    if c:
        return c
    alvo = pasta / "cloudflared"
    if not alvo.exists():
        log("baixando cloudflared (túnel grátis, sem conta)")
        urllib.request.urlretrieve("https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64", alvo)
        alvo.chmod(0o755)
    return str(alvo)


def extrair_url_tunel(texto: str) -> str | None:
    m = URL_TUNEL.search(texto)
    return m.group(0) if m and not m.group(0).startswith("https://api.") else None


def abrir_tunel(binario: str, porta: int, espera: int = 60) -> tuple[subprocess.Popen, str]:
    p = subprocess.Popen([binario, "tunnel", "--no-autoupdate", "--url", f"http://127.0.0.1:{porta}"], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    achado: list[str] = []

    def ler():
        for linha in p.stdout or []:
            u = extrair_url_tunel(linha)
            if u and not achado:
                achado.append(u)

    threading.Thread(target=ler, daemon=True).start()
    fim = time.time() + espera
    while time.time() < fim and not achado and p.poll() is None:
        time.sleep(0.5)
    if not achado:
        p.kill()
        raise RuntimeError("o túnel não devolveu endereço (a Internet do notebook está ligada?)")
    return p, achado[0]


# ----------------------------------------------------------------------------- registro no Max (opcional)
def registrar(maximus_url: str, token: str, url: str | None, estado: dict) -> bool:
    if not maximus_url or not url:
        return False
    i, a = identidade(token)
    corpo = json.dumps({"op": "registrar", "id": i, "auth": a, "url": url, "estado": estado}).encode()
    req = urllib.request.Request(maximus_url.rstrip("/") + "/api/no", data=corpo, headers={"Content-Type": "application/json"}, method="POST")
    try:
        urllib.request.urlopen(req, timeout=20).close()
        return True
    except (urllib.error.URLError, OSError) as e:
        log(f"não consegui anunciar ao Max ({getattr(e, 'code', e)}): cole o endereço à mão em Conexões")
        return False


# ----------------------------------------------------------------------------- principal
def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Nó Kaggle do MAXIMUS")
    ap.add_argument("--max-horas", type=float, default=float(os.environ.get("MAXIMUS_NO_MAX_HORAS", "11")), help="teto da sessão (o Kaggle corta por volta de 12 h)")
    ap.add_argument("--maximus-url", default=os.environ.get("MAXIMUS_URL", ""), help="endereço do Max, para anunciar o túnel (opcional)")
    ap.add_argument("--hf-repo")
    ap.add_argument("--hf-arquivo")
    ap.add_argument("--apelido")
    ap.add_argument("--contexto", type=int)
    ap.add_argument("--triposr", default=os.environ.get("MAXIMUS_TRIPOSR", ""), help="pasta do TripoSR já clonado e instalado (liga a rota /maximus/3d, imagem -> GLB)")
    ap.add_argument("--so-medir", action="store_true", help="só mede e mostra o hardware e o modelo escolhido")
    a = ap.parse_args(argv)

    RAIZ_PADRAO.mkdir(parents=True, exist_ok=True)
    hw = medir_hardware(RAIZ_PADRAO)
    perfil = escolher_perfil(hw)
    _, apelido, repo, arquivo, ctx = perfil
    repo, arquivo, apelido, ctx = a.hf_repo or repo, a.hf_arquivo or arquivo, a.apelido or apelido, a.contexto or ctx
    log(f"hardware medido: {json.dumps(hw, ensure_ascii=False)}")
    log(f"modelo escolhido: {apelido} ({repo}/{arquivo})")
    if a.so_medir:
        return 0
    token = os.environ.get("MAXIMUS_NODE_TOKEN", "")
    if not TOKEN_OK.match(token):
        raise SystemExit("Falta o segredo MAXIMUS_NODE_TOKEN (24 a 128 caracteres de A-Z a-z 0-9 _ -). Crie um com: python -c \"import secrets;print(secrets.token_urlsafe(32))\" e guarde em Add-ons > Secrets do notebook.")
    if not hw["gpus"]:
        log("ATENÇÃO: nenhuma GPU encontrada; vai rodar na CPU, bem mais devagar. Ligue a GPU em Settings > Accelerator.")

    estado = Estado(token, hw, apelido, "llama.cpp", a.max_horas)
    parar = threading.Event()
    signal.signal(signal.SIGTERM, lambda *_: parar.set())
    conferir_arquivo_hf(repo, arquivo)
    gguf = baixar(repo, arquivo, RAIZ_PADRAO / "modelos")
    binario = achar_llama_server(RAIZ_PADRAO)
    llama = subir_modelo(binario, gguf, apelido, ctx, bool(hw["gpus"]), PORTA_MODELO)
    entrada = criar_entrada(estado, PORTA_ENTRADA, PORTA_MODELO, Path(a.triposr) if a.triposr else None)
    threading.Thread(target=entrada.serve_forever, daemon=True).start()

    log("esperando o modelo carregar na GPU…")
    fim = time.time() + 15 * 60
    while time.time() < fim and not modelo_saudavel(PORTA_MODELO):
        if llama.poll() is not None:
            raise SystemExit(f"O llama-server morreu (código {llama.returncode}). Veja {RAIZ_PADRAO / 'llama.log'}.")
        time.sleep(3)
    if not modelo_saudavel(PORTA_MODELO):
        raise SystemExit("O modelo não ficou pronto em 15 minutos.")
    estado.backend_vivo = True
    cf = achar_cloudflared(RAIZ_PADRAO)
    tunel, estado.url = abrir_tunel(cf, PORTA_ENTRADA)
    log(f"NÓ NO AR. Endereço (muda a cada sessão): {estado.url}")
    log("No Max: Conexões > Conselho de IAs > Nó Kaggle, cole  ENDEREÇO|SEU_TOKEN")
    registrar(a.maximus_url, token, estado.url, estado.json())

    ultimo_bat = time.time()
    try:
        while not parar.is_set():
            time.sleep(5)
            if (time.time() - estado.inicio) / 3600 >= a.max_horas:
                log("teto de sessão atingido: encerrando de forma limpa")
                break
            mudou = False
            if llama.poll() is not None or not modelo_saudavel(PORTA_MODELO):
                estado.backend_vivo = False
                log("o modelo caiu: reiniciando")
                llama = subir_modelo(binario, gguf, apelido, ctx, bool(hw["gpus"]), PORTA_MODELO)
                for _ in range(300):
                    if modelo_saudavel(PORTA_MODELO):
                        estado.backend_vivo = True
                        break
                    time.sleep(3)
                mudou = True
            if tunel.poll() is not None:
                log("o túnel caiu: abrindo outro (o endereço muda)")
                try:
                    tunel, estado.url = abrir_tunel(cf, PORTA_ENTRADA)
                    log(f"novo endereço: {estado.url}")
                except RuntimeError as e:
                    log(str(e))
                    continue
                mudou = True
            if mudou or time.time() - ultimo_bat > 60:
                registrar(a.maximus_url, token, estado.url, estado.json())
                ultimo_bat = time.time()
    finally:
        estado.backend_vivo = False
        registrar(a.maximus_url, token, estado.url, {**estado.json(), "vivo": False})
        for p in (tunel, llama):
            try:
                p.terminate()
            except OSError:
                pass
        entrada.shutdown()
    return 0


if __name__ == "__main__":
    sys.exit(main())
