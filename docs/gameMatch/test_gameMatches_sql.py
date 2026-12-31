"""
sp_gameMatches against a real, LOCAL and disposable SQL Server.
The server is always 127.0.0.1: it can't be pointed at a shared database.
The run drops and recreates dbo.gameMatches, so it also proves the migration, its re-run and the rollback.
The database needs dbo.sp_duplicateKeyError (smartloans_backend/sql).

Run:  GAMEMATCH_SQL_TEST_PASSWORD=... GAMEMATCH_SQL_TEST_PORT=14399 GAMEMATCH_SQL_TEST_DB=gmo_local \\
      <smartloans_backend>/venv/bin/python docs/gameMatch/test_gameMatches_sql.py -v
"""
import json
import os
import re
import unittest
import uuid
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import pymssql

SQL = Path(__file__).parent / "sql"
MIGRATION = next((SQL / "migrations").glob("*_gameMatches.sql"))
ROLLBACK = next((SQL / "migrations").glob("*_gameMatches_ROLLBACK.sql"))
PROC = SQL / "sp_gameMatches.sql"
PASSWORD = os.getenv("GAMEMATCH_SQL_TEST_PASSWORD")


def connect():
    return pymssql.connect(server="127.0.0.1", port=int(os.getenv("GAMEMATCH_SQL_TEST_PORT", "14399")), user="sa",
                           password=PASSWORD, database=os.getenv("GAMEMATCH_SQL_TEST_DB", "gmo_local"), autocommit=True)


def run_file(conn, path):
    for batch in re.split(r"^\s*GO\s*$", path.read_text(encoding="utf-8"), flags=re.M | re.I):
        if batch.strip():
            conn.cursor().execute(batch)


@unittest.skipUnless(PASSWORD, "needs a local SQL Server (GAMEMATCH_SQL_TEST_PASSWORD)")
class GameMatchesSql(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        conn = connect()
        run_file(conn, ROLLBACK)
        run_file(conn, MIGRATION)
        run_file(conn, PROC)
        conn.close()

    def setUp(self):
        self.conn = connect()
        self.addCleanup(self.conn.close)
        self.key = str(uuid.uuid4())

    def sql(self, query, *args):
        cur = self.conn.cursor()
        cur.execute(query, args or None)
        return cur.fetchall() if cur.description else []

    def raw(self, body, conn=None):
        cur = (conn or self.conn).cursor()
        cur.execute("EXEC [dbo].[sp_gameMatches] @pjsonfile = %s", (body,))
        return json.loads("".join(r[0] for r in cur.fetchall()))

    def call(self, action, conn=None, **item):
        return self.raw(json.dumps({"gameMatches": [{"action": action, "matchKey": self.key, **item}]}), conn)

    def ok(self, *a, **k):
        answer = self.call(*a, **k)
        self.assertNotIn("error", answer, answer)
        return answer["result"][0]["gameMatches"][0]

    def start(self, conn=None, **over):
        return self.ok("started", conn, **{"entryMode": "bots", "mapCode": "cantera", "teamSize": 3, "humanCount": 1,
                                           "botCount": 5, "serverVersion": "0.1.0", **over})

    END = {"roundsPlayed": 6, "scoreJade": 1, "scoreCempasuchil": 5, "dropCount": 2, "reconnectCount": 1,
           "averageTickMs": 2.345, "slowestTickMs": 43.6, "lateTickCount": 1}

    def test_whole_match(self):
        started = self.start()
        self.assertEqual(started["status"], "started")
        done = self.ok("finished", **self.END)
        self.assertEqual((done["gameMatchId"], done["status"]), (started["gameMatchId"], "finished"))
        row = self.sql("SELECT entryMode, mapCode, teamSize, humanCount, botCount, roundsPlayed, scoreJade, scoreCempasuchil,"
                       " dropCount, reconnectCount, averageTickMs, slowestTickMs, lateTickCount, serverVersion,"
                       " DATEDIFF(SECOND, startedAt, SYSUTCDATETIME()), DATEDIFF(MILLISECOND, startedAt, endedAt)"
                       " FROM gameMatches WHERE matchKey = %s", self.key)[0]
        self.assertEqual(row[:10], ("bots", "cantera", 3, 1, 5, 6, 1, 5, 2, 1))
        self.assertEqual([str(v) for v in row[10:12]], ["2.345", "43.600"])
        self.assertEqual(row[12:14], (1, "0.1.0"))
        self.assertLess(row[14], 30)
        self.assertGreaterEqual(row[15], 0)

    def test_repeats_change_nothing(self):
        first = self.start()
        self.assertEqual(self.start(teamSize=5, mapCode="astillero")["gameMatchId"], first["gameMatchId"])
        self.ok("finished", **self.END)
        before = self.sql("SELECT * FROM gameMatches WHERE matchKey = %s", self.key)
        self.assertEqual(self.ok("finished", **{**self.END, "scoreJade": 4})["status"], "finished")
        self.assertEqual(self.ok("abandoned")["status"], "finished")
        self.assertEqual(self.start()["status"], "finished")
        self.assertEqual(self.sql("SELECT * FROM gameMatches WHERE matchKey = %s", self.key), before)

    def test_abandoned_without_numbers(self):
        self.start()
        self.assertEqual(self.ok("abandoned")["status"], "abandoned")
        self.assertEqual(self.sql("SELECT scoreJade, IIF(endedAt IS NULL, 0, 1) FROM gameMatches WHERE matchKey = %s", self.key), [(None, 1)])

    def test_caller_never_sets_the_times(self):
        self.start(startedAt="2001-01-01T00:00:00", endedAt="2001-01-01T00:00:00", status="finished")
        self.assertEqual(self.sql("SELECT status, IIF(startedAt > '2020-01-01', 1, 0), endedAt FROM gameMatches WHERE matchKey = %s", self.key),
                         [("started", 1, None)])

    def test_bad_input_is_an_error_and_writes_nothing(self):
        count = lambda: self.sql("SELECT COUNT(*) FROM gameMatches")[0][0]
        before = count()
        good = {"entryMode": "bots", "mapCode": "cantera", "teamSize": 1, "humanCount": 1, "botCount": 1}
        bad = [("started", {**good, "teamSize": 6}), ("started", {**good, "teamSize": 0}), ("started", {**good, "entryMode": "ranked"}),
               ("started", {**good, "matchKey": "no-es-guid"}), ("started", {**good, "matchKey": None}), ("started", {**good, "mapCode": None}),
               ("started", {**good, "humanCount": -1}), ("delete", good), (None, good), ("finished", self.END), ("abandoned", {})]
        for action, item in bad:
            with self.subTest(action=action, item=item):
                self.assertIn("error", self.call(action, **item))
        for body in ("{}", "no json", '{"gameMatches":[]}'):
            with self.subTest(body=body):
                self.assertIn("error", self.raw(body))
        self.assertEqual(count(), before)

    def test_failed_finish_leaves_the_match_open(self):
        self.start()
        self.assertIn("error", self.call("finished", **{**self.END, "roundsPlayed": -1}))
        self.assertIn("error", self.call("finished", scoreJade=1))
        self.assertEqual(self.sql("SELECT status FROM gameMatches WHERE matchKey = %s", self.key), [("started",)])

    def test_errors_never_leak_the_server_text(self):
        text = json.dumps(self.call("started", entryMode="ranked", mapCode="cantera", teamSize=1, humanCount=1, botCount=1))
        self.assertNotRegex(text, r"CK_|constraint|dbo\.")

    def test_simultaneous_calls(self):
        conns = [connect() for _ in range(12)]
        try:
            with ThreadPoolExecutor(12) as pool:
                ids = {r["gameMatchId"] for r in pool.map(lambda c: self.start(c), conns)}
                self.assertEqual(len(ids), 1)
                ends = list(pool.map(lambda p: self.ok(p[1], p[0], **self.END), zip(conns, ["finished", "abandoned"] * 6)))
            self.assertEqual(len({r["status"] for r in ends}), 1)
            self.assertEqual(self.sql("SELECT COUNT(*) FROM gameMatches WHERE matchKey = %s", self.key), [(1,)])
        finally:
            for c in conns:
                c.close()

    def test_a_callers_transaction_survives(self):
        self.sql("BEGIN TRANSACTION")
        self.start()
        self.assertEqual(self.sql("SELECT @@TRANCOUNT"), [(1,)])
        self.sql("ROLLBACK TRANSACTION")
        self.assertEqual(self.sql("SELECT COUNT(*) FROM gameMatches WHERE matchKey = %s", self.key), [(0,)])

    def test_shape_has_no_company_and_no_person(self):
        cols = {r[0].lower() for r in self.sql("SELECT name FROM sys.columns WHERE object_id = OBJECT_ID('dbo.gameMatches')")}
        self.assertFalse(cols & {"companyid", "clientid", "userid", "playername", "name", "ipaddress", "deviceinfo", "roomcode", "sessionid"})
        indexed = {(r[0], r[1]) for r in self.sql(
            "SELECT c.name, i.is_unique FROM sys.indexes i JOIN sys.index_columns ic ON ic.object_id = i.object_id AND ic.index_id = i.index_id "
            "JOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id WHERE i.object_id = OBJECT_ID('dbo.gameMatches') AND ic.key_ordinal = 1")}
        self.assertIn(("matchKey", True), indexed)
        self.assertIn(("startedAt", False), indexed)

    def test_z_rerun_keeps_data_and_rollback_removes_everything(self):
        self.start()
        run_file(self.conn, MIGRATION)
        run_file(self.conn, PROC)
        self.assertEqual(self.sql("SELECT COUNT(*) FROM gameMatches WHERE matchKey = %s", self.key), [(1,)])
        others = self.sql("SELECT name FROM sys.objects WHERE type IN ('U','P') AND name NOT LIKE '%gameMatches%' ORDER BY name")
        for _ in range(2):
            run_file(self.conn, ROLLBACK)
        self.assertEqual(self.sql("SELECT name FROM sys.objects WHERE type IN ('U','P') ORDER BY name"), others)
        self.assertEqual(self.sql("SELECT name FROM sys.objects WHERE name LIKE '%gameMatches%'"), [])


if __name__ == "__main__":
    unittest.main()
