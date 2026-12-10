import unittest
from maximo.memory import Memory
from maximo.brain import OfflineBrain
from maximo.cli import handle


class T(unittest.TestCase):
    def setUp(self):
        self.mem, self.brain, self.st = Memory(":memory:"), OfflineBrain(), {"mode": "geral"}

    def test_streak(self):
        for d in ("2026-12-08", "2026-12-09", "2026-12-10"):
            self.mem.check_in("ler", d)
        self.assertEqual(self.mem.streak("ler", "2026-12-10"), 3)
        self.assertEqual(self.mem.streak("ler", "2026-12-12"), 0)

    def test_goals(self):
        out, _ = handle("/meta saude correr 5km", self.st, self.mem, self.brain)
        self.assertIn("#1", out)
        handle("/feito 1", self.st, self.mem, self.brain)
        self.assertEqual(self.mem.goals(), [])

    def test_modes_and_dialog(self):
        out, _ = handle("/modo fitness", self.st, self.mem, self.brain)
        self.assertEqual(self.st["mode"], "fitness")
        for _ in range(4):
            out, _ = handle("resposta", self.st, self.mem, self.brain)
        self.assertIn("Plano", out)

    def test_exit(self):
        self.assertFalse(handle("/sair", self.st, self.mem, self.brain)[1])


if __name__ == "__main__":
    unittest.main()
