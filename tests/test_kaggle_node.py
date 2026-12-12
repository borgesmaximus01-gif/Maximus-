"""Testes do nó Kaggle (kaggle/maximus_kaggle_node.py): hardware, perfil, autenticação, limites e túnel.
O "modelo" destes testes é um servidor HTTP falso SÓ para exercitar a porta de entrada; o nó real nunca simula inferência."""
import importlib.util
import json
import subprocess
import sys
import threading
import unittest
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location("no", RAIZ / "kaggle" / "maximus_kaggle_node.py")
no = importlib.util.module_from_spec(spec)
spec.loader.exec_module(no)

TOKEN = "t" * 40


class Falso(BaseHTTPRequestHandler):
    visto = []

    def log_message(self, *a):
        pass

    def do_POST(self):
        corpo = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        Falso.visto.append(corpo)
        r = json.dumps({"choices": [{"message": {"content": "ok"}}]}).encode()
        self.send_response(200)
        self.send_header("Content-Length", str(len(r)))
        self.end_headers()
        self.wfile.write(r)


def chamar(porta, caminho, token=None, corpo=None, metodo=None):
    h = {"Content-Type": "application/json"}
    if token:
        h["Authorization"] = f"Bearer {token}"
    req = urllib.request.Request(f"http://127.0.0.1:{porta}{caminho}", data=json.dumps(corpo).encode() if corpo is not None else None, headers=h, method=metodo)
    try:
        with urllib.request.urlopen(req, timeout=10) as r:
            return r.status, json.loads(r.read())
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read() or b"{}")


class TestHardware(unittest.TestCase):
    def test_gpus_do_nvidia_smi(self):
        g = no.ler_gpus("Tesla T4, 15360\nTesla T4, 15360\n")
        self.assertEqual([x["vram_mib"] for x in g], [15360, 15360])
        self.assertEqual(no.ler_gpus("lixo\n"), [])

    def test_ram_cgroup_menor_vale(self):
        info = "MemTotal:       32768000 kB\n"
        self.assertEqual(no.ler_ram_mib(info), 32000)
        self.assertEqual(no.ler_ram_mib(info, str(20 * 1024**3)), 20480)
        self.assertEqual(no.ler_ram_mib(info, "max"), 32000)

    def test_perfil_pela_vram(self):
        duas_t4 = {"gpus": [{"nome": "T4", "vram_mib": 15360}] * 2}
        uma_p100 = {"gpus": [{"nome": "P100", "vram_mib": 16384}]}
        self.assertEqual(no.escolher_perfil(duas_t4)[1], "qwen3-30b-a3b")
        self.assertEqual(no.escolher_perfil(uma_p100)[1], "gpt-oss-20b")
        self.assertEqual(no.escolher_perfil({"gpus": []})[1], "qwen3-4b")

    def test_so_medir_roda(self):
        r = subprocess.run([sys.executable, str(RAIZ / "kaggle" / "maximus_kaggle_node.py"), "--so-medir"], capture_output=True, text=True, timeout=60)
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertIn("hardware medido", r.stdout)


class TestTunelEIdentidade(unittest.TestCase):
    def test_url_do_tunel(self):
        log = "INF |  https://api.trycloudflare.com ...\nINF |  https://uso-gato-azul-lua.trycloudflare.com  |"
        self.assertEqual(no.extrair_url_tunel("x " + log.split("\n")[1]), "https://uso-gato-azul-lua.trycloudflare.com")
        self.assertIsNone(no.extrair_url_tunel("nada"))
        self.assertIsNone(no.extrair_url_tunel("https://api.trycloudflare.com"))

    def test_identidade_igual_ao_navegador(self):
        # vetor fixo: o mesmo valor é conferido em tests/kaggle.test.ts
        i, a = no.identidade("abcdefghijklmnopqrstuvwxyz012345")
        self.assertEqual(i, "1085c63fd1989731ed0781c1ca1adf31")
        self.assertEqual(a, "647bef811258bd87b79031b2432ba4dc2e7a43bae8bdf5b4c384500a2a2cca50")


class TestEntrada(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.falso = HTTPServer(("127.0.0.1", 0), Falso)
        threading.Thread(target=cls.falso.serve_forever, daemon=True).start()
        cls.estado = no.Estado(TOKEN, {"gpus": [{"nome": "T4", "vram_mib": 15360}], "ram_mib": 29000, "disco_trabalho_gib": 19.5, "cpus": 4}, "gpt-oss-20b", "llama.cpp", 11)
        cls.estado.backend_vivo = True
        cls.estado.url = "https://a-b.trycloudflare.com"
        cls.entrada = no.criar_entrada(cls.estado, 0, cls.falso.server_port)
        threading.Thread(target=cls.entrada.serve_forever, daemon=True).start()
        cls.porta = cls.entrada.server_port

    @classmethod
    def tearDownClass(cls):
        cls.entrada.shutdown()
        cls.falso.shutdown()

    def test_sem_token_ou_errado_401_em_toda_rota(self):
        for caminho in ("/maximus/estado", "/v1/models", "/qualquer"):
            self.assertEqual(chamar(self.porta, caminho)[0], 401)
            self.assertEqual(chamar(self.porta, caminho, "errado")[0], 401)
        self.assertEqual(chamar(self.porta, "/v1/chat/completions", None, {"messages": []}, "POST")[0], 401)

    def test_estado_mostra_hardware_real(self):
        c, j = chamar(self.porta, "/maximus/estado", TOKEN)
        self.assertEqual(c, 200)
        self.assertTrue(j["vivo"])
        self.assertEqual(j["hardware"]["ram_mib"], 29000)
        self.assertNotIn(TOKEN, json.dumps(j))

    def test_rotas_fora_da_lista(self):
        self.assertEqual(chamar(self.porta, "/v1/completions", TOKEN, {}, "POST")[0], 404)
        self.assertEqual(chamar(self.porta, "/etc/passwd", TOKEN)[0], 404)

    def test_chat_repassa_com_teto_e_sem_fluxo(self):
        Falso.visto.clear()
        c, j = chamar(self.porta, "/v1/chat/completions", TOKEN, {"model": "outro", "stream": True, "max_tokens": 999999, "messages": [{"role": "user", "content": "oi"}]}, "POST")
        self.assertEqual(c, 200)
        self.assertEqual(j["choices"][0]["message"]["content"], "ok")
        v = Falso.visto[-1]
        self.assertEqual(v["model"], "gpt-oss-20b")
        self.assertIs(v["stream"], False)
        self.assertEqual(v["max_tokens"], no.MAX_TOKENS_TETO)

    def test_corpo_grande_e_invalido(self):
        self.assertEqual(chamar(self.porta, "/v1/chat/completions", TOKEN, {"x": "a" * (no.MAX_CORPO + 10)}, "POST")[0], 413)
        req = urllib.request.Request(f"http://127.0.0.1:{self.porta}/v1/chat/completions", data=b"nao-json", headers={"Authorization": f"Bearer {TOKEN}", "Content-Type": "application/json"}, method="POST")
        with self.assertRaises(urllib.error.HTTPError) as e:
            urllib.request.urlopen(req, timeout=10)
        self.assertEqual(e.exception.code, 400)

    def test_modelo_nao_pronto_503(self):
        self.estado.backend_vivo = False
        try:
            self.assertEqual(chamar(self.porta, "/v1/chat/completions", TOKEN, {"messages": []}, "POST")[0], 503)
            self.assertFalse(chamar(self.porta, "/maximus/estado", TOKEN)[1]["vivo"])
        finally:
            self.estado.backend_vivo = True


class TestNotebook(unittest.TestCase):
    def test_notebook_em_dia_com_o_script(self):
        r = subprocess.run([sys.executable, str(RAIZ / "kaggle" / "gerar_notebook.py"), "--checar"])
        self.assertEqual(r.returncode, 0, "rode: python kaggle/gerar_notebook.py")

    def test_notebook_nao_leva_segredos(self):
        txt = (RAIZ / "kaggle" / "maximus_kaggle_no.ipynb").read_text()
        nb = json.loads(txt)
        self.assertEqual([c["cell_type"] for c in nb["cells"]], ["markdown", "code", "code", "code"])
        self.assertNotRegex(txt, r"KGAT_|\"key\"\s*:\s*\"[0-9a-f]{32}\"")


if __name__ == "__main__":
    unittest.main()
