"""Testes do motor local (motor/maximus_motor.py).
Servidor, segurança e cliente de provedor são testados contra um servidor HTTP local que fala o formato OpenAI
(um DUPLO de teste, dito aqui): isso prova o cliente e a segurança, NÃO a qualidade de modelos reais.
Os testes de DSPy e OpenJarvis usam os pacotes REAIS quando instalados (senão são pulados, com o motivo)."""
import importlib.util
import json
import re
import tempfile
import threading
import unittest
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location("maximus_motor", RAIZ / "motor" / "maximus_motor.py")
motor = importlib.util.module_from_spec(spec)
spec.loader.exec_module(motor)
ORIGEM = "https://maximus-virtus-honor.vercel.app"


class Falso(BaseHTTPRequestHandler):
    modo = "ok"
    visto = []

    def log_message(self, *a):
        pass

    def do_GET(self):
        corpo = json.dumps({"data": [{"id": "llama-local"}]}).encode()
        self.send_response(200)
        self.send_header("Content-Length", str(len(corpo)))
        self.end_headers()
        self.wfile.write(corpo)

    def do_POST(self):
        n = int(self.headers.get("Content-Length"))
        Falso.visto.append((self.headers.get("Authorization"), json.loads(self.rfile.read(n))))
        if Falso.modo == "429":
            self.send_response(429)
            self.end_headers()
            return
        texto = {"ok": "Conta: 5 centavos.\nRESPOSTA: 5", "errado": "RESPOSTA: 10", "vazio": "", "think": "<think>pensando</think>RESPOSTA: 5"}[Falso.modo]
        corpo = json.dumps({"choices": [{"message": {"content": texto}}]}).encode()
        self.send_response(200)
        self.send_header("Content-Length", str(len(corpo)))
        self.end_headers()
        self.wfile.write(corpo)


class TestProvedor(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.f = HTTPServer(("127.0.0.1", 0), Falso)
        threading.Thread(target=cls.f.serve_forever, daemon=True).start()
        motor.PROVEDORES["ollama"]["base"] = f"http://127.0.0.1:{cls.f.server_port}/v1"
        motor.PROVEDORES["groq"]["base"] = f"http://127.0.0.1:{cls.f.server_port}/v1"

    @classmethod
    def tearDownClass(cls):
        cls.f.shutdown()

    def test_inferencia_mede_tempo_e_confere_resposta(self):
        Falso.modo = "ok"
        r = motor.testar_modelo("ollama", "llama-local")
        self.assertEqual(r["estado"], "ok")
        self.assertTrue(r["acertou"])
        self.assertGreaterEqual(r["ms"], 0)

    def test_modelo_que_erra_a_conta_responde_mas_nao_acerta(self):
        Falso.modo = "errado"
        self.assertFalse(motor.testar_modelo("ollama", "m")["acertou"])

    def test_erros_reais_do_provedor_viram_status(self):
        Falso.modo = "429"
        self.assertEqual(motor.testar_modelo("ollama", "m")["status"], 429)
        Falso.modo = "vazio"
        self.assertEqual(motor.testar_modelo("ollama", "m")["status"], 502)

    def test_pensamento_nao_vaza(self):
        Falso.modo = "think"
        self.assertNotIn("pensando", motor.chamar_provedor("ollama", "m", [{"role": "user", "content": "x"}])["texto"])

    def test_chave_so_de_variavel_de_ambiente_e_vai_so_ao_proprio_provedor(self):
        import os
        Falso.modo = "ok"
        with self.assertRaises(motor.MotorErro) as c:
            os.environ.pop("GROQ_API_KEY", None)
            motor.chamar_provedor("groq", "m", [{"role": "user", "content": "x"}])
        self.assertEqual(c.exception.status, 401)
        os.environ["GROQ_API_KEY"] = "gsk_chave_de_teste_0123456789"
        try:
            Falso.visto.clear()
            motor.chamar_provedor("groq", "m", [{"role": "user", "content": "x"}])
            self.assertEqual(Falso.visto[0][0], "Bearer gsk_chave_de_teste_0123456789")
            motor.chamar_provedor("ollama", "m", [{"role": "user", "content": "x"}])
            self.assertIsNone(Falso.visto[1][0])  # motor local não recebe chave nenhuma
        finally:
            os.environ.pop("GROQ_API_KEY")

    def test_modelo_invalido_e_provedor_desconhecido(self):
        for prov, mod in (("x", "m"), ("ollama", "../etc"), ("ollama", "")):
            with self.assertRaises(motor.MotorErro):
                motor.chamar_provedor(prov, mod, [{"role": "user", "content": "x"}])

    def test_conferencia_da_bateria(self):
        q = motor.BATERIA[0]
        self.assertTrue(motor.acertou(q, "pensei\nRESPOSTA: 215 minutos"))
        self.assertFalse(motor.acertou(q, "RESPOSTA: 214"))
        self.assertFalse(motor.acertou(q, "sem número"))

    def test_bateria_tem_paridade_com_o_site(self):
        ts = (RAIZ / "src" / "lib" / "bateria.ts").read_text(encoding="utf-8")
        for q in motor.BATERIA:
            self.assertIn(f'id: "{q["id"]}"', ts)
            self.assertIn(q["texto"], ts)


class TestServidor(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.cfg = motor.carregar_config(Path(cls.tmp.name) / "c.json")
        cls.srv = motor.criar_servidor(cls.cfg, porta=0)
        cls.porta = cls.srv.server_address[1]
        threading.Thread(target=cls.srv.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        cls.srv.shutdown()
        cls.tmp.cleanup()

    def pedir(self, caminho, corpo=None, cab=None):
        h = {"x-maximus-motor": self.cfg["token"], **(cab or {})}
        req = urllib.request.Request(f"http://127.0.0.1:{self.porta}{caminho}", data=json.dumps(corpo).encode() if corpo is not None else None, headers=h, method="POST" if corpo is not None else "GET")
        try:
            with urllib.request.urlopen(req, timeout=10) as r:
                return r.status, json.loads(r.read()), r.headers
        except urllib.error.HTTPError as e:
            return e.code, json.loads(e.read() or b"{}"), e.headers

    def test_sem_token_ou_token_errado_401(self):
        self.assertEqual(self.pedir("/saude", cab={"x-maximus-motor": "errado"})[0], 401)

    def test_origem_de_fora_403_e_origem_permitida_recebe_cors(self):
        self.assertEqual(self.pedir("/saude", cab={"Origin": "https://evil.test"})[0], 403)
        s, _, h = self.pedir("/saude", cab={"Origin": ORIGEM})
        self.assertEqual((s, h["Access-Control-Allow-Origin"]), (200, ORIGEM))

    def test_host_estranho_e_recusado_contra_dns_rebinding(self):
        self.assertEqual(self.pedir("/saude", cab={"Host": "evil.test"})[0], 403)

    def test_saude_diz_o_que_existe_sem_inventar(self):
        s, d, _ = self.pedir("/saude")
        self.assertEqual(s, 200)
        for p in ("openrouter", "nvidia", "groq", "gemini"):
            self.assertIn("chave", d["provedores"][p])
        self.assertIn("instalado", d["openjarvis"])
        self.assertIn("instalado", d["dspy"])
        self.assertNotRegex(json.dumps(d), r"(sk-|gsk_|nvapi-|AIza)[A-Za-z0-9_-]{8,}")

    def test_corpo_grande_e_json_invalido(self):
        self.assertEqual(self.pedir("/inferir", {"mensagens": [], "prov": "ollama", "modelo": "m"})[0], 400)
        self.assertEqual(self.pedir("/inferir", {"x": "a" * 70_000})[0], 413)

    def test_rota_inexistente_404(self):
        self.assertEqual(self.pedir("/nada", {"a": 1})[0], 404)

    def test_token_gerado_forte_e_arquivo_reutilizado(self):
        self.assertRegex(self.cfg["token"], r"^[A-Za-z0-9_-]{32,128}$")
        again = motor.carregar_config(Path(self.tmp.name) / "c.json")
        self.assertEqual(again["token"], self.cfg["token"])


try:
    import dspy  # noqa: F401
    TEM_DSPY = True
except Exception:
    TEM_DSPY = False
try:
    import openjarvis  # noqa: F401
    TEM_OJ = True
except Exception:
    TEM_OJ = False


@unittest.skipUnless(TEM_DSPY, "DSPy não instalado neste Python (pip install dspy, Python 3.11+)")
class TestDspy(unittest.TestCase):
    def test_programas_sao_modulos_dspy_reais_com_assinaturas_tipadas(self):
        import dspy
        p = motor.dspy_programas()
        self.assertIsInstance(p["planejar"], dspy.Module)
        self.assertEqual(set(p["Planejar"].output_fields), {"intencao", "subtarefas_json"})
        self.assertEqual(set(p["Auditar"].input_fields), {"pedido", "entregas"})

    def test_lm_exige_chave_e_modelo_valido(self):
        import os
        os.environ.pop("GROQ_API_KEY", None)
        with self.assertRaises(motor.MotorErro):
            motor.dspy_lm("groq", "openai/gpt-oss-120b")
        with self.assertRaises(motor.MotorErro):
            motor.dspy_lm("ollama", "../x")

    def test_planejar_sem_motor_alcancavel_falha_com_erro_claro_e_nao_inventa_plano(self):
        motor.PROVEDORES["ollama"]["base"] = "http://127.0.0.1:9/v1"
        with self.assertRaises(motor.MotorErro) as c:
            motor.dspy_planejar("ollama", "nenhum", "monte meu treino", "rocky: Rocky — treino")
        self.assertEqual(c.exception.status, 503)


@unittest.skipUnless(TEM_OJ, "OpenJarvis não instalado neste Python (pip install OpenJarvis, Python 3.11+)")
class TestOpenJarvis(unittest.TestCase):
    def test_info_usa_o_pacote_real_e_confirma_a_licenca(self):
        i = motor.openjarvis_info()
        self.assertTrue(i["instalado"])
        self.assertRegex(i["versao"], r"^\d+\.\d+")
        self.assertIn("Apache", i["licenca"])

    def test_sem_motor_de_modelo_alcancavel_diz_indisponivel(self):
        with self.assertRaises(motor.MotorErro) as c:
            motor.openjarvis_perguntar("oi")
        self.assertEqual(c.exception.status, 503)


class FalsoOllama(BaseHTTPRequestHandler):
    """DUPLO de teste do Ollama: responde /api/tags no formato documentado em docs.ollama.com (isto não prova modelos reais)."""
    def log_message(self, *a):
        pass

    def do_GET(self):
        corpo = json.dumps({"models": [
            {"name": "gpt-oss:20b", "size": 13_000_000_000, "details": {"parameter_size": "20.9B", "quantization_level": "MXFP4"}},
            {"name": "llama3.2:3b", "size": 2_000_000_000, "details": {"parameter_size": "3.2B", "quantization_level": "Q4_K_M"}},
            {"name": "nuvem:671b", "size": 0, "remote_host": "https://ollama.com", "remote_model": "x", "details": {}},
            {"name": "../ruim", "size": 1, "details": {}},
        ]}).encode()
        self.send_response(200)
        self.send_header("Content-Length", str(len(corpo)))
        self.end_headers()
        self.wfile.write(corpo)


class TestOllama(unittest.TestCase):
    def setUp(self):
        self.srv = HTTPServer(("127.0.0.1", 0), FalsoOllama)
        threading.Thread(target=self.srv.serve_forever, daemon=True).start()
        import os
        self._antes = os.environ.get("OLLAMA_HOST")
        os.environ["OLLAMA_HOST"] = f"127.0.0.1:{self.srv.server_port}"

    def tearDown(self):
        import os
        self.srv.shutdown()
        if self._antes is None:
            os.environ.pop("OLLAMA_HOST", None)
        else:
            os.environ["OLLAMA_HOST"] = self._antes

    def test_lista_so_modelos_baixados_com_tamanho_e_quantizacao(self):
        d = motor.ollama_detalhes()
        self.assertEqual([m["nome"] for m in d], ["gpt-oss:20b", "llama3.2:3b"])
        self.assertEqual(d[0]["gb"], 13.0)
        self.assertEqual(d[1]["quant"], "Q4_K_M")

    def test_saude_inclui_detalhes_do_ollama(self):
        self.assertEqual(len(motor.saude()["provedores"]["ollama"]["detalhes"]), 2)

    def test_ollama_host_fora_deste_computador_e_ignorado(self):
        import os
        for h in ["10.0.0.5:11434", "evil.com", "127.0.0.1.evil.com", "http://169.254.169.254"]:
            os.environ["OLLAMA_HOST"] = h
            self.assertEqual(motor._base_ollama(), "http://127.0.0.1:11434")


class TestComputador(unittest.TestCase):
    """Controle do PC: escopo fechado, aprovação por ação, parada imediata e auditoria. Executa de verdade em pastas temporárias."""

    def setUp(self):
        import sys
        self.tmp = tempfile.TemporaryDirectory()
        self.raiz = Path(self.tmp.name) / "projeto"
        self.raiz.mkdir()
        (self.raiz / "a.txt").write_text("olá", encoding="utf-8")
        (self.raiz / ".env").write_text("SEGREDO=1", encoding="utf-8")
        self.fora = Path(self.tmp.name) / "fora.txt"
        self.fora.write_text("não pode", encoding="utf-8")
        self.py = sys.executable
        self.pc = motor.Computador({"computador": {"pastas": [str(self.raiz)], "comandos": [[self.py, "-c", "print(6*7)"], [self.py, "-c", "import time; time.sleep(30)"]]}}, Path(self.tmp.name) / "aud.jsonl")

    def tearDown(self):
        self.tmp.cleanup()

    def erro(self, f, *a):
        with self.assertRaises(motor.MotorErro) as c:
            f(*a)
        return c.exception.status

    def test_sem_configuracao_tudo_e_negado(self):
        vazio = motor.Computador({}, Path(self.tmp.name) / "v.jsonl")
        self.assertEqual(self.erro(vazio.propor, {"tipo": "listar", "caminho": "."}), 403)

    def test_ler_e_listar_dentro_do_escopo_sao_livres_e_segredos_nunca(self):
        self.assertEqual(self.pc.propor({"tipo": "ler", "caminho": "a.txt"})["texto"], "olá")
        self.assertEqual(self.pc.propor({"tipo": "listar", "caminho": "."})["itens"], ["a.txt"])  # .env nem aparece
        self.assertEqual(self.erro(self.pc.propor, {"tipo": "ler", "caminho": ".env"}), 403)

    def test_fora_do_escopo_traversal_e_link_simbolico_sao_recusados(self):
        self.assertEqual(self.erro(self.pc.propor, {"tipo": "ler", "caminho": "../fora.txt"}), 403)
        self.assertEqual(self.erro(self.pc.propor, {"tipo": "ler", "caminho": str(self.fora)}), 403)
        try:
            (self.raiz / "atalho.txt").symlink_to(self.fora)
        except (OSError, NotImplementedError):
            self.skipTest("sem permissão para criar link simbólico")
        self.assertEqual(self.erro(self.pc.propor, {"tipo": "ler", "caminho": "atalho.txt"}), 403)

    def test_escrever_exige_aprovacao_uso_unico_e_faz_copia(self):
        r = self.pc.propor({"tipo": "escrever", "caminho": "a.txt", "conteudo": "novo"})
        self.assertFalse(r["livre"])
        self.assertEqual(self.erro(self.pc.executar, r["id"]), 403)  # sem aprovar
        self.assertEqual((self.raiz / "a.txt").read_text(encoding="utf-8"), "olá")
        self.pc.aprovar(r["id"])
        out = self.pc.executar(r["id"])
        self.assertTrue(out["feito"])
        self.assertEqual((self.raiz / "a.txt").read_text(encoding="utf-8"), "novo")
        self.assertEqual(Path(out["copia"]).read_text(encoding="utf-8"), "olá")  # rollback possível
        self.assertEqual(self.erro(self.pc.executar, r["id"]), 403)  # uso único

    def test_executar_so_comando_da_lista_e_so_aprovado(self):
        self.assertEqual(self.erro(self.pc.propor, {"tipo": "executar", "comando": ["rm", "-rf", "/"]}), 403)
        self.assertEqual(self.erro(self.pc.propor, {"tipo": "executar", "comando": [self.py, "-c", "print(1)"]}), 403)  # quase igual, mas fora da lista
        r = self.pc.propor({"tipo": "executar", "comando": [self.py, "-c", "print(6*7)"]})
        self.assertEqual(self.erro(self.pc.executar, r["id"]), 403)
        self.pc.aprovar(r["id"])
        out = self.pc.executar(r["id"])
        self.assertEqual((out["codigo"], out["saida"].strip()), (0, "42"))

    def test_comando_nao_herda_chaves_de_provedor(self):
        import os
        os.environ["GROQ_API_KEY"] = "segredo-de-teste"
        try:
            pc = motor.Computador({"computador": {"pastas": [str(self.raiz)], "comandos": [[self.py, "-c", "import os;print(os.environ.get('GROQ_API_KEY'))"]]}}, Path(self.tmp.name) / "e.jsonl")
            r = pc.propor({"tipo": "executar", "comando": [self.py, "-c", "import os;print(os.environ.get('GROQ_API_KEY'))"]})
            pc.aprovar(r["id"])
            self.assertEqual(pc.executar(r["id"])["saida"].strip(), "None")
        finally:
            del os.environ["GROQ_API_KEY"]

    def test_parar_mata_o_processo_trava_tudo_e_so_o_dono_retoma(self):
        r = self.pc.propor({"tipo": "executar", "comando": [self.py, "-c", "import time; time.sleep(30)"]})
        self.pc.aprovar(r["id"])
        resultado = {}
        t = threading.Thread(target=lambda: resultado.update(self.pc.executar(r["id"])))
        t.start()
        import time
        for _ in range(50):
            if self.pc.proc is not None:
                break
            time.sleep(0.05)
        self.pc.parar()
        t.join(10)
        self.assertFalse(t.is_alive())
        self.assertTrue(resultado["interrompido"])
        self.assertEqual(self.erro(self.pc.propor, {"tipo": "ler", "caminho": "a.txt"}), 423)
        self.pc.retomar()
        self.assertEqual(self.pc.propor({"tipo": "ler", "caminho": "a.txt"})["texto"], "olá")

    def test_auditoria_registra_decisoes_sem_conteudo(self):
        self.pc.propor({"tipo": "ler", "caminho": "a.txt"})
        r = self.pc.propor({"tipo": "escrever", "caminho": "b.txt", "conteudo": "SEGREDO-NO-CONTEUDO"})
        self.pc.recusar(r["id"])
        a = self.pc.lista_auditoria()
        self.assertEqual([x["decisao"] for x in a], ["livre", "aguardando aprovação", "recusado pelo dono"])
        self.assertNotIn("SEGREDO-NO-CONTEUDO", json.dumps(a))

    def test_pedido_expirado_nao_executa(self):
        r = self.pc.propor({"tipo": "escrever", "caminho": "c.txt", "conteudo": "x"})
        self.pc.aprovar(r["id"])
        self.pc.pendentes[r["id"]]["criado"] -= 400
        self.assertEqual(self.erro(self.pc.executar, r["id"]), 403)


@unittest.skipUnless(importlib.util.find_spec("sympy"), "SymPy não instalado (pip install sympy)")
class TestAlgebra(unittest.TestCase):
    def test_operacoes_reais(self):
        a = motor.algebra_simbolica
        self.assertEqual(a("derivar", "x^3 + 2x")["resultado"], "3*x**2 + 2")
        self.assertEqual(a("integrar", "2*x")["resultado"], "x**2")
        self.assertEqual(a("expandir", "(x+1)^2")["resultado"], "x**2 + 2*x + 1")
        self.assertEqual(a("fatorar", "x^2 - 1")["resultado"], "(x - 1)*(x + 1)")
        self.assertEqual(a("simplificar", "sin(x)^2 + cos(x)^2")["resultado"], "1")
        self.assertEqual(sorted(a("resolver", "x^2 = 4")["resultado"].strip("[]").split(", ")), ["-2", "2"])
        self.assertIn("sympy", a("derivar", "x")["motor"])

    def test_variavel_escolhida(self):
        self.assertEqual(motor.algebra_simbolica("derivar", "t^2", "t")["resultado"], "2*t")

    def test_recusa_codigo_e_entradas_ruins(self):
        for ruim in ("__import__('os').system('id')", "open('/etc/passwd')", "x.__class__", "a;b", "os", "x" * 301, ""):
            with self.assertRaises(motor.MotorErro, msg=ruim):
                motor.algebra_simbolica("simplificar", ruim)
        with self.assertRaises(motor.MotorErro):
            motor.algebra_simbolica("apagar", "x")
        with self.assertRaises(motor.MotorErro):
            motor.algebra_simbolica("derivar", "x=1")
        with self.assertRaises(motor.MotorErro):
            motor.algebra_simbolica("derivar", "x", "xx")


class TestRitmo(unittest.TestCase):
    def test_comporta_os_dois_paineis_abertos_e_ainda_limita(self):
        # painel do computador (3 s) + de tarefas (4 s) = ~35 pedidos/min: não pode estourar o limite
        r = motor.Ritmo()
        self.assertTrue(all(r.ok() for _ in range(60)))
        self.assertFalse(all(r.ok() for _ in range(200)))


class _NoFalso(BaseHTTPRequestHandler):
    visto_auth = []

    def log_message(self, *a):
        pass

    def do_POST(self):
        n = int(self.headers.get("Content-Length"))
        self.rfile.read(n)
        _NoFalso.visto_auth.append((self.path, self.headers.get("Authorization")))
        if self.path.startswith("/limitado"):
            self.send_response(429)
            self.end_headers()
            return
        if self.path.startswith("/lento"):
            import time as _t
            _t.sleep(2)
        corpo = json.dumps({"choices": [{"message": {"content": "resposta do nó " + self.path.split("/")[1]}}]}).encode()
        self.send_response(200)
        self.send_header("Content-Length", str(len(corpo)))
        self.end_headers()
        self.wfile.write(corpo)


class TestNosRemotos(unittest.TestCase):
    """Nós externos: servidor HTTP local fala o formato OpenAI (DUPLO de teste: prova roteamento, auth, fallback e cancelamento, NÃO a qualidade de um modelo)."""

    @classmethod
    def setUpClass(cls):
        cls.f = HTTPServer(("127.0.0.1", 0), _NoFalso)
        threading.Thread(target=cls.f.serve_forever, daemon=True).start()
        b = f"http://127.0.0.1:{cls.f.server_port}"
        cls.cfg = [
            {"id": "gpu-ok", "tipo": "gpu-gratis", "base": b + "/ok", "env": "NO_OK_CHAVE", "modelos": ["m-grande"], "cota": "teste"},
            {"id": "gpu-lim", "base": b + "/limitado", "env": None, "modelos": ["m-grande"]},
            {"id": "gpu-lento", "base": b + "/lento", "env": None, "modelos": ["m-grande"], "timeout": 10},
        ]
        cls.env = {"NO_OK_CHAVE": "segredo-do-no"}

    @classmethod
    def tearDownClass(cls):
        cls.f.shutdown()

    def nos(self):
        return motor.Nos(self.cfg, getenv=lambda k, d=None: self.env.get(k, d))

    M = [{"role": "user", "content": "oi"}]

    def test_lista_sem_expor_chave_e_diz_se_ha(self):
        lst = self.nos().listar()
        ids = {n["id"]: n for n in lst}
        self.assertTrue(ids["gpu-ok"]["chave"])
        self.assertFalse(ids["nvidia"]["chave"])  # sem NVIDIA_API_KEY aqui
        self.assertNotIn("segredo-do-no", json.dumps(lst))
        self.assertTrue(all(n["cota"] for n in lst if n["id"] in ("nvidia", "openrouter", "groq", "gemini")))

    def test_inferencia_remota_com_chave_so_do_ambiente(self):
        _NoFalso.visto_auth.clear()
        r = self.nos().inferir("gpu-ok", "m-grande", self.M)
        self.assertEqual(r["texto"], "resposta do nó ok")
        self.assertEqual(r["no"], "gpu-ok")
        self.assertIn(("/ok/chat/completions", "Bearer segredo-do-no"), _NoFalso.visto_auth)

    def test_sem_chave_recusa_sem_chamar_a_rede(self):
        _NoFalso.visto_auth.clear()
        n = motor.Nos(self.cfg, getenv=lambda k, d=None: None)
        with self.assertRaises(motor.MotorErro) as c:
            n.inferir("gpu-ok", "m-grande", self.M)
        self.assertEqual(c.exception.status, 401)
        self.assertEqual(_NoFalso.visto_auth, [])

    def test_fallback_explicito_lista_a_causa_de_cada_falha(self):
        r = self.nos().rotear([{"no": "gpu-lim", "modelo": "m-grande"}, {"no": "gpu-ok", "modelo": "m-grande"}], self.M)
        self.assertTrue(r["fallback"])
        self.assertEqual(r["no"], "gpu-ok")
        self.assertEqual(r["tentativas"][0]["no"], "gpu-lim")
        self.assertEqual(r["tentativas"][0]["status"], 429)

    def test_tudo_falhando_vira_erro_sem_resposta_inventada(self):
        with self.assertRaises(motor.MotorErro) as c:
            self.nos().rotear([{"no": "gpu-lim", "modelo": "m-grande"}], self.M)
        self.assertEqual(c.exception.status, 503)
        self.assertIn("gpu-lim=429", c.exception.mensagem)

    def test_cancelamento_interrompe_a_espera(self):
        import time as _t
        n = self.nos()
        threading.Timer(0.3, lambda: n.cancelar("req1")).start()
        t0 = _t.monotonic()
        with self.assertRaises(motor.MotorErro) as c:
            n.inferir("gpu-lento", "m-grande", self.M, rid="req1")
        self.assertEqual(c.exception.status, 499)
        self.assertLess(_t.monotonic() - t0, 1.5)

    def test_cliente_nao_escolhe_endereco_nem_modelo_nao_declarado(self):
        n = self.nos()
        for no, mod in (("http://evil.test", "m"), ("gpu-ok", "outro-modelo"), ("../x", "m")):
            with self.assertRaises(motor.MotorErro):
                n.inferir(no, mod, self.M)

    def test_config_invalida_e_recusada(self):
        for ruim in ({"id": "x", "base": "http://exemplo.com", "modelos": ["m"]},      # http fora do PC
                     {"id": "nvidia", "base": "https://a.com", "modelos": ["m"]},      # sobrescrever provedor fixo
                     {"id": "Maiusc", "base": "https://a.com", "modelos": ["m"]},
                     {"id": "y", "base": "https://a.com", "modelos": []},
                     {"id": "z", "base": "https://a.com", "modelos": ["m"], "env": "minusculo"}):
            with self.assertRaises(motor.MotorErro, msg=str(ruim)):
                motor.Nos([ruim])


class TestChaveLocal(unittest.TestCase):
    def test_chave_guardada_so_em_arquivo_local_e_usada_pelos_nos(self):
        import os
        with tempfile.TemporaryDirectory() as d:
            antigo = motor.CONFIG
            motor.CONFIG = Path(d) / "m.json"
            try:
                self.assertIsNone(motor.valor_chave("GROQ_API_KEY") if "GROQ_API_KEY" not in os.environ else None)
                motor.guardar_chave("GROQ_API_KEY", "gsk_" + "a" * 30)
                self.assertEqual(motor.valor_chave("GROQ_API_KEY"), "gsk_" + "a" * 30)
                if os.name == "posix":
                    self.assertEqual(oct(motor.arquivo_chaves().stat().st_mode)[-3:], "600")
                lst = {n["id"]: n for n in motor.Nos().listar()}
                self.assertTrue(lst["groq"]["chave"])
                self.assertNotIn("gsk_", json.dumps(lst))  # a lista nunca devolve o valor
                with self.assertRaises(motor.MotorErro):
                    motor.guardar_chave("OUTRA_VARIAVEL", "x" * 30)
                with self.assertRaises(motor.MotorErro):
                    motor.guardar_chave("GROQ_API_KEY", "curta")
            finally:
                motor.CONFIG = antigo


if __name__ == "__main__":
    unittest.main()


class FalsaTela:
    """Substituto de pyautogui só nos testes: registra o que o Computador mandaria fazer. Não é uma tela real."""

    def __init__(self):
        self.chamadas = []

    def size(self):
        return (1920, 1080)

    def click(self, x, y, button="left", clicks=1):
        self.chamadas.append(("click", x, y, button, clicks))

    def write(self, texto, interval=0):
        self.chamadas.append(("write", texto))

    def hotkey(self, *t):
        self.chamadas.append(("hotkey", t))

    def scroll(self, n):
        self.chamadas.append(("scroll", n))

    def screenshot(self):
        class Img:
            size = (4, 4)

            def save(self, buf, format="PNG"):
                buf.write(b"\x89PNG-teste")

        return Img()


class TestTela(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.aud = Path(self.tmp.name) / "aud.jsonl"

    def tearDown(self):
        self.tmp.cleanup()

    def pc(self, ligada=True):
        pc = motor.Computador({"computador": {"pastas": [self.tmp.name], "tela": ligada}}, self.aud)
        pc._tela_backend = FalsaTela()
        return pc

    def erro(self, f, *a):
        with self.assertRaises(motor.MotorErro) as c:
            f(*a)
        return c.exception.status

    def test_desligado_por_padrao_mesmo_com_pastas(self):
        pc = self.pc(ligada=False)
        self.assertEqual(self.erro(pc.propor, {"tipo": "tela_clicar", "x": 1, "y": 1}), 403)

    def test_clique_so_executa_depois_de_aprovado_e_uma_vez(self):
        pc = self.pc()
        r = pc.propor({"tipo": "tela_clicar", "x": 100, "y": 200})
        self.assertFalse(r["livre"])
        self.assertEqual(self.erro(pc.executar, r["id"]), 403)
        pc.aprovar(r["id"])
        self.assertTrue(pc.executar(r["id"])["feito"])
        self.assertEqual(pc._tela_backend.chamadas, [("click", 100, 200, "left", 1)])
        self.assertEqual(self.erro(pc.executar, r["id"]), 403)

    def test_limites_de_tela_teclas_e_texto(self):
        pc = self.pc()
        self.assertEqual(self.erro(pc.propor, {"tipo": "tela_clicar", "x": 5000, "y": 1}), 400)
        self.assertEqual(self.erro(pc.propor, {"tipo": "tela_tecla", "teclas": "ctrl+alt+delete"}), 403)
        self.assertEqual(self.erro(pc.propor, {"tipo": "tela_tecla", "teclas": "alt+f4"}), 403)
        self.assertEqual(self.erro(pc.propor, {"tipo": "tela_digitar", "texto": "x" * 501}), 400)
        self.assertEqual(self.erro(pc.propor, {"tipo": "tela_rolar", "passos": 99}), 400)

    def test_parar_trava_tela_e_pedidos_pendentes(self):
        pc = self.pc()
        r = pc.propor({"tipo": "tela_digitar", "texto": "olá"})
        pc.aprovar(r["id"])
        pc.parar()
        self.assertEqual(self.erro(pc.executar, r["id"]), 423)
        self.assertEqual(self.erro(pc.propor, {"tipo": "tela_ver"}), 423)
        pc.retomar()
        self.assertEqual(pc._tela_backend.chamadas, [])

    def test_texto_digitado_nao_vai_para_a_auditoria_e_captura_devolve_png(self):
        pc = self.pc()
        r = pc.propor({"tipo": "tela_digitar", "texto": "SENHA-SECRETA-123"})
        pc.aprovar(r["id"])
        pc.executar(r["id"])
        self.assertNotIn("SENHA-SECRETA-123", self.aud.read_text(encoding="utf-8"))
        v = pc.propor({"tipo": "tela_ver"})
        pc.aprovar(v["id"])
        out = pc.executar(v["id"])
        self.assertEqual(out["largura"], 4)
        self.assertTrue(out["png_base64"])

    def test_sem_pyautogui_diz_como_instalar(self):
        pc = motor.Computador({"computador": {"pastas": [self.tmp.name], "tela": True}}, self.aud)
        import builtins
        real = builtins.__import__

        def sem(nome, *a, **k):
            if nome == "pyautogui":
                raise ImportError("sem")
            return real(nome, *a, **k)

        builtins.__import__ = sem
        try:
            self.assertEqual(self.erro(pc.propor, {"tipo": "tela_ver"}), 501)
        finally:
            builtins.__import__ = real


class TestTarefas(unittest.TestCase):
    """Fila persistente: executa de verdade em arquivo temporário; o modelo é substituído por uma função de teste (não é inferência real)."""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.arq = Path(self.tmp.name) / "t.json"
        self.chamadas = []

    def tearDown(self):
        self.tmp.cleanup()

    def fila(self, inferir=None, pc=None):
        def f(prompt, modelo):
            self.chamadas.append(prompt)
            return f"resposta {len(self.chamadas)}"

        return motor.Tarefas(self.arq, inferir or f, pc)

    def drenar(self, t, n=30):
        for _ in range(n):
            if not t.passo():
                break

    def test_dependencias_ordem_e_contexto_dos_passos_anteriores(self):
        t = self.fila()
        r = t.criar("pesquisar e resumir", [{"id": "a", "tipo": "inferir", "prompt": "pesquise"}, {"id": "b", "tipo": "inferir", "prompt": "resuma", "depende": ["a"]}])
        self.drenar(t)
        self.assertEqual(t.tarefas[r["id"]]["estado"], "concluida")
        self.assertIn("resposta 1", self.chamadas[1])  # o passo b recebeu a saída do a como dado

    def test_validacao_recusa_ciclo_tipo_e_passo_vazio(self):
        t = self.fila()
        for passos in ([], [{"tipo": "formatar_disco"}], [{"id": "a", "tipo": "inferir", "prompt": "x", "depende": ["b"]}], [{"id": "a", "tipo": "inferir", "prompt": " "}]):
            with self.assertRaises(motor.MotorErro):
                t.criar("x", passos)

    def test_falha_tenta_duas_vezes_e_marca_falhou(self):
        def ruim(p, m):
            raise motor.MotorErro(503, "modelo fora do ar")

        t = self.fila(ruim)
        r = t.criar("x", [{"id": "a", "tipo": "inferir", "prompt": "oi"}, {"id": "b", "tipo": "inferir", "prompt": "depois", "depende": ["a"]}])
        self.drenar(t)
        tt = t.tarefas[r["id"]]
        self.assertEqual((tt["estado"], tt["passos"][0]["tentativas"], tt["passos"][1]["estado"]), ("falhou", 2, "pendente"))

    def test_passo_de_aprovacao_pausa_ate_o_dono_liberar(self):
        t = self.fila()
        r = t.criar("x", [{"id": "a", "tipo": "inferir", "prompt": "rascunho"}, {"id": "ok", "tipo": "aprovar", "motivo": "enviar o e-mail?", "depende": ["a"]}, {"id": "c", "tipo": "inferir", "prompt": "final", "depende": ["ok"]}])
        self.drenar(t)
        self.assertEqual(t.tarefas[r["id"]]["estado"], "aguardando_aprovacao")
        self.assertEqual(len(self.chamadas), 1)
        t.aprovar(r["id"], "ok")
        self.drenar(t)
        self.assertEqual((t.tarefas[r["id"]]["estado"], len(self.chamadas)), ("concluida", 2))

    def test_reinicio_retoma_do_ultimo_checkpoint_sem_refazer(self):
        t = self.fila()
        r = t.criar("x", [{"id": "a", "tipo": "inferir", "prompt": "um"}, {"id": "b", "tipo": "inferir", "prompt": "dois", "depende": ["a"]}])
        t.passo()  # conclui só o a
        t.tarefas[r["id"]]["passos"][1]["estado"] = "rodando"  # simula queda no meio do passo b
        t._gravar()
        n = self.fila()  # processo novo lendo o mesmo arquivo
        self.chamadas.clear()
        self.drenar(n)
        self.assertEqual((n.tarefas[r["id"]]["estado"], len(self.chamadas)), ("concluida", 1))  # só o b rodou

    def test_cancelar_e_parar_bloqueiam(self):
        pc = motor.Computador({}, Path(self.tmp.name) / "a.jsonl")
        t = self.fila(pc=pc)
        r = t.criar("x", [{"id": "a", "tipo": "inferir", "prompt": "um"}])
        pc.parar()
        self.assertFalse(t.passo())
        self.assertEqual(self.chamadas, [])
        pc.retomar()
        t.cancelar(r["id"])
        self.assertFalse(t.passo())
        self.assertEqual(t.tarefas[r["id"]]["estado"], "cancelada")

    def test_trabalhador_em_segundo_plano_conclui_sozinho(self):
        import time as _t

        t = self.fila()
        r = t.criar("x", [{"id": "a", "tipo": "inferir", "prompt": "um"}, {"id": "e", "tipo": "esperar", "segundos": 0, "depende": ["a"]}])
        t.iniciar(intervalo=0.05)
        for _ in range(100):
            if t.tarefas[r["id"]]["estado"] == "concluida":
                break
            _t.sleep(0.05)
        t.encerrar()
        self.assertEqual(t.tarefas[r["id"]]["estado"], "concluida")
