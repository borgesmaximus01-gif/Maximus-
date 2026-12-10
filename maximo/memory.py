"""Memória local em SQLite (arquivo no seu computador, custo zero)."""
import sqlite3
import time
from pathlib import Path

DEFAULT_DB = Path.home() / ".maximo" / "memoria.db"


class Memory:
    def __init__(self, path=DEFAULT_DB):
        if str(path) != ":memory:":
            Path(path).parent.mkdir(parents=True, exist_ok=True)
        self.db = sqlite3.connect(str(path))
        self.db.executescript(
            """
            CREATE TABLE IF NOT EXISTS goals(id INTEGER PRIMARY KEY, area TEXT, text TEXT,
                done INTEGER DEFAULT 0, created REAL);
            CREATE TABLE IF NOT EXISTS habits(id INTEGER PRIMARY KEY, name TEXT UNIQUE);
            CREATE TABLE IF NOT EXISTS checkins(id INTEGER PRIMARY KEY, habit_id INTEGER, day TEXT,
                UNIQUE(habit_id, day));
            CREATE TABLE IF NOT EXISTS notes(id INTEGER PRIMARY KEY, mode TEXT, role TEXT,
                text TEXT, created REAL);
            """
        )

    # metas
    def add_goal(self, area, text):
        cur = self.db.execute(
            "INSERT INTO goals(area,text,created) VALUES(?,?,?)", (area, text, time.time()))
        self.db.commit()
        return cur.lastrowid

    def goals(self, only_open=True):
        q = "SELECT id,area,text,done FROM goals" + (" WHERE done=0" if only_open else "")
        return self.db.execute(q + " ORDER BY id").fetchall()

    def finish_goal(self, goal_id):
        cur = self.db.execute("UPDATE goals SET done=1 WHERE id=?", (goal_id,))
        self.db.commit()
        return cur.rowcount > 0

    # hábitos
    def add_habit(self, name):
        self.db.execute("INSERT OR IGNORE INTO habits(name) VALUES(?)", (name,))
        self.db.commit()

    def check_in(self, name, day):
        self.add_habit(name)
        hid = self.db.execute("SELECT id FROM habits WHERE name=?", (name,)).fetchone()[0]
        self.db.execute("INSERT OR IGNORE INTO checkins(habit_id,day) VALUES(?,?)", (hid, day))
        self.db.commit()

    def streak(self, name, today):
        """Dias consecutivos terminando em `today` (ou ontem)."""
        from datetime import date, timedelta
        rows = self.db.execute(
            "SELECT day FROM checkins c JOIN habits h ON h.id=c.habit_id WHERE h.name=?",
            (name,)).fetchall()
        days = {r[0] for r in rows}
        d = date.fromisoformat(today)
        if d.isoformat() not in days:
            d -= timedelta(days=1)
        n = 0
        while d.isoformat() in days:
            n += 1
            d -= timedelta(days=1)
        return n

    def habits(self):
        return [r[0] for r in self.db.execute("SELECT name FROM habits ORDER BY name")]

    # conversa
    def remember(self, mode, role, text):
        self.db.execute("INSERT INTO notes(mode,role,text,created) VALUES(?,?,?,?)",
                        (mode, role, text, time.time()))
        self.db.commit()

    def recent(self, mode, n=6):
        rows = self.db.execute(
            "SELECT role,text FROM notes WHERE mode=? ORDER BY id DESC LIMIT ?", (mode, n)).fetchall()
        return rows[::-1]
