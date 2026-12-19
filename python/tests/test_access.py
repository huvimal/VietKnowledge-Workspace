import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from app import Question, ask
from store import Store


class WorkspaceTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.store = Store(Path(folder.name) / "test.sqlite3")
        for user, workspace in (("alice", "ops"), ("an", "ops"), ("bao", "sales")):
            self.store.create_user(user, "test-password", workspace)
        self.shared = self.store.create_document("ops", "alice", "workspace", "OPS", "Lịch trực OPS lúc 08:00.")
        self.private = self.store.create_document("ops", "alice", "private", "Private", "Lịch trực DEMO-ALPHA.")
        self.sales = self.store.create_document("sales", "bao", "workspace", "Sales", "Lịch trực Sales lúc 09:30.")

    def drain(self):
        while self.store.work_once():
            pass

    def search_ids(self, workspace, username):
        return {row["document_id"] for row in self.store.search(workspace, username, "lich truc")}

    def test_isolation_in_search_and_direct_read(self):
        self.assertEqual(self.search_ids("ops", "alice"), set())
        self.drain()
        self.assertEqual(self.search_ids("ops", "alice"), {self.shared, self.private})
        self.assertEqual(self.search_ids("ops", "an"), {self.shared})
        self.assertEqual(self.search_ids("sales", "bao"), {self.sales})
        self.assertEqual(self.search_ids("ops", "bao"), set())
        self.assertIsNone(self.store.version("ops", "bao", self.shared, 1))
        self.assertIsNone(self.store.version("ops", "an", self.private, 1))

    def test_owner_can_grant_and_revoke_same_workspace_reader(self):
        self.drain()
        self.assertFalse(self.store.grant("ops", "alice", self.private, "bao", True))
        self.assertFalse(self.store.grant("ops", "an", self.private, "an", True))
        self.assertTrue(self.store.grant("ops", "alice", self.private, "an", True))
        self.assertIn(self.private, self.search_ids("ops", "an"))
        self.assertTrue(self.store.grant("ops", "alice", self.private, "an", False))
        self.assertNotIn(self.private, self.search_ids("ops", "an"))
        self.assertIsNone(self.store.version("ops", "an", self.private, 1))

    def test_index_switch_and_historical_reference(self):
        self.drain()
        self.assertIsNone(self.store.revise("ops", "an", self.shared, "OPS", "An overwrite"))
        self.assertEqual(self.store.revise("ops", "alice", self.shared, "OPS", "Lịch trực OPS lúc 10:00."), 2)
        self.assertIsNone(self.store.version("ops", "an", self.shared, 2))
        self.assertEqual(self.store.search("ops", "an", "lịch trực")[0]["version"], 1)
        self.drain()
        self.assertEqual(self.store.search("ops", "an", "lịch trực")[0]["version"], 2)
        self.assertIn("08:00", self.store.version("ops", "an", self.shared, 1)["body"])

    def test_generation_only_receives_authorized_sources(self):
        self.drain()
        with patch("app.database", return_value=self.store), patch("app.answer", return_value=None) as generate:
            with patch.dict("os.environ", {"GROQ_API_KEY": "fake"}):
                result = ask("ops", Question(question="lịch trực", generate=True), "an")
                self.assertEqual(result["status"], "no_verified_citations")
                sources = generate.call_args.args[1]
                self.assertEqual({source["document_id"] for source in sources}, {self.shared})
                generate.reset_mock()
                self.assertEqual(ask("ops", Question(question="lịch trực", generate=True), "bao")["status"], "no_sources")
                generate.assert_not_called()

    def test_login_uses_valid_unexpired_token(self):
        self.assertIsNone(self.store.login("alice", "wrong"))
        token = self.store.login("alice", "test-password")
        self.assertEqual(self.store.authenticate(token), "alice")
        with patch("store.time.time", return_value=10_000_000_000):
            self.assertIsNone(self.store.authenticate(token))
