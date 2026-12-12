"""Testes da ponte local do MAXIMUS (ponte/maximus_ponte.py): autenticação, origem, Host, pastas e comandos."""
import importlib.util
import json
import tempfile
import threading
import unittest
import urllib.error
import urllib.request
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location("maximus_ponte", RAIZ / "ponte" / "maximus_ponte.py")
ponte = importlib.util.module_from_spec(spec)
spec.loader.exec_module(ponte)

ORIGEM = "https://maximus-virtus-honor.vercel.app"


class TestPonte(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        base = Path(cls.tmp.name)
        (base / "docs").mkdir()
        (base / "docs" / "nota.txt").write_text("olá ponte", encoding="utf-8")
        (base / "segredo.txt").write_text("fora", encoding="utf-8")
        cls.cfg = ponte.carregar_config(base / "cfg.json")
        cls.cfg["pastas"] = {"docs": str(base / "docs")}
        cls.cfg["comandos"] = {"eco": {"argv": ["python3", "-c", "print('oi')"], "confirmar": True}}
        cls.respostas = []
        cls.srv = ponte.criar_servidor(cls.cfg, total=True, confirmar=ponte.Confirmador(lambda t: cls.respostas.pop(0) if cls.respostas else False), porta=0)
        cls.porta = cls.srv.server_address[1]
        threading.Thread(target=cls.srv.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        cls.srv.shutdown()
        cls.srv.server_close()
        cls.tmp.cleanup()

    def pedir(self, metodo="GET", caminho="/estado", corpo=None, token=True, origem=ORIGEM, host=None):
        dados = json.dumps(corpo).encode() if corpo is not None else None
        r = urllib.request.Request(f"http://127.0.0.1:{self.porta}{caminho}", data=dados, method=metodo)
        if token:
            r.add_header("Authorization", f"Bearer {self.cfg['token']}")
        if origem:
            r.add_header("Origin", origem)
        if dados is not None:
            r.add_header("Content-Type", "application/json")
        if host:
            r.add_header("Host", host)
        try:
            with urllib.request.urlopen(r, timeout=5) as resp:
                return resp.status, json.loads(resp.read() or b"{}"), dict(resp.headers)
        except urllib.error.HTTPError as e:
            corpo = e.read()
            return e.code, (json.loads(corpo) if corpo else {}), dict(e.headers)

    def test_estado_com_token(self):
        st, corpo, cab = self.pedir()
        self.assertEqual(st, 200)
        self.assertTrue(corpo["total"])
        self.assertEqual(cab.get("Access-Control-Allow-Origin"), ORIGEM)

    def test_sem_token_401(self):
        self.assertEqual(self.pedir(token=False)[0], 401)

    def test_origem_estranha_403(self):
        self.assertEqual(self.pedir(origem="https://malicioso.example")[0], 403)

    def test_host_forjado_421(self):
        self.assertEqual(self.pedir(host="maximus.attacker.example")[0], 421)

    def test_preflight_rede_privada(self):
        r = urllib.request.Request(f"http://127.0.0.1:{self.porta}/acao", method="OPTIONS")
        r.add_header("Origin", ORIGEM)
        r.add_header("Access-Control-Request-Private-Network", "true")
        with urllib.request.urlopen(r, timeout=5) as resp:
            self.assertEqual(resp.status, 204)
            self.assertEqual(resp.headers.get("Access-Control-Allow-Private-Network"), "true")

    def test_url_javascript_recusada(self):
        self.assertEqual(self.pedir("POST", "/acao", {"acao": "abrir_url", "url": "javascript:alert(1)"})[0], 400)

    def test_ler_dentro_da_pasta(self):
        st, corpo, _ = self.pedir("POST", "/acao", {"acao": "ler", "pasta": "docs", "caminho": "nota.txt"})
        self.assertEqual((st, corpo["texto"]), (200, "olá ponte"))

    def test_traversal_bloqueado(self):
        self.assertEqual(self.pedir("POST", "/acao", {"acao": "ler", "pasta": "docs", "caminho": "../segredo.txt"})[0], 403)

    def test_pasta_nao_cadastrada(self):
        self.assertEqual(self.pedir("POST", "/acao", {"acao": "listar", "pasta": "raiz"})[0], 404)

    def test_comando_precisa_de_confirmacao(self):
        self.respostas[:] = [False]
        self.assertEqual(self.pedir("POST", "/acao", {"acao": "comando", "nome": "eco"})[0], 403)
        self.respostas[:] = [True]
        st, corpo, _ = self.pedir("POST", "/acao", {"acao": "comando", "nome": "eco"})
        self.assertEqual((st, corpo["texto"].strip()), (200, "oi"))

    def test_executar_livre_pede_confirmacao(self):
        self.respostas[:] = [False]
        self.assertEqual(self.pedir("POST", "/acao", {"acao": "executar", "linha": "echo nao"})[0], 403)

    def test_acao_desconhecida(self):
        self.assertEqual(self.pedir("POST", "/acao", {"acao": "formatar_disco"})[0], 404)

    def test_token_gerado_forte(self):
        self.assertRegex(self.cfg["token"], r"^[A-Za-z0-9_-]{32,128}$")


class TestModoSeguro(unittest.TestCase):
    def test_executar_desligado_sem_total(self):
        with tempfile.TemporaryDirectory() as d:
            cfg = ponte.carregar_config(Path(d) / "c.json")
            srv = ponte.criar_servidor(cfg, total=False, confirmar=ponte.Confirmador(lambda t: True), porta=0)
            porta = srv.server_address[1]
            threading.Thread(target=srv.serve_forever, daemon=True).start()
            try:
                r = urllib.request.Request(f"http://127.0.0.1:{porta}/acao", data=json.dumps({"acao": "executar", "linha": "echo x"}).encode(), method="POST")
                r.add_header("Authorization", f"Bearer {cfg['token']}")
                r.add_header("Content-Type", "application/json")
                with self.assertRaises(urllib.error.HTTPError) as e:
                    urllib.request.urlopen(r, timeout=5)
                self.assertEqual(e.exception.code, 403)
            finally:
                srv.shutdown()
                srv.server_close()


if __name__ == "__main__":
    unittest.main()
