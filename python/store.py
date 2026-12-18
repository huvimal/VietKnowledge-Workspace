"""Workspace-scoped data access and an atomic SQLite indexing queue."""
import hashlib
import hmac
import os
import re
import secrets
import sqlite3
import time
import unicodedata
from contextlib import contextmanager
from pathlib import Path

DB_PATH = Path(os.environ.get("VIETKNOWLEDGE_DB", Path(__file__).with_name("workspace.sqlite3")))
LOGIN_ITERATIONS = 600_000
SCHEMA = """
CREATE TABLE IF NOT EXISTS users (name TEXT PRIMARY KEY, salt TEXT NOT NULL, password_hash TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS memberships (workspace TEXT, username TEXT REFERENCES users(name), PRIMARY KEY (workspace, username));
CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, username TEXT REFERENCES users(name), expires_at REAL);
CREATE TABLE IF NOT EXISTS documents (
    id TEXT PRIMARY KEY, workspace TEXT NOT NULL, owner TEXT REFERENCES users(name),
    visibility TEXT NOT NULL CHECK (visibility IN ('workspace', 'private')), active_version INTEGER
);
CREATE TABLE IF NOT EXISTS grants (document_id TEXT REFERENCES documents(id), username TEXT REFERENCES users(name),
    PRIMARY KEY(document_id, username));
CREATE TABLE IF NOT EXISTS revisions (document_id TEXT REFERENCES documents(id), version INTEGER,
    title TEXT NOT NULL, body TEXT NOT NULL, PRIMARY KEY(document_id, version));
CREATE TABLE IF NOT EXISTS jobs (id INTEGER PRIMARY KEY, document_id TEXT, version INTEGER,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'done')),
    FOREIGN KEY(document_id, version) REFERENCES revisions(document_id, version),
    UNIQUE(document_id, version));
CREATE VIRTUAL TABLE IF NOT EXISTS chunks USING fts5(
    document_id UNINDEXED, version UNINDEXED, part UNINDEXED, text UNINDEXED, terms);
"""
ACCESS = """d.workspace = ? AND EXISTS (
    SELECT 1 FROM memberships m WHERE m.workspace = d.workspace AND m.username = ?
) AND (d.visibility = 'workspace' OR d.owner = ? OR EXISTS (
    SELECT 1 FROM grants g WHERE g.document_id = d.id AND g.username = ?
))"""


def password_hash(password, salt):
    return hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), bytes.fromhex(salt), LOGIN_ITERATIONS).hex()


def token_hash(token):
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def query_tokens(text):
    folded = unicodedata.normalize("NFD", text.casefold()).replace("đ", "d")
    return set(re.findall(r"\w+", "".join(c for c in folded if not unicodedata.combining(c)))) - {
        "la", "co", "cua", "toi", "cho", "bao", "nhieu", "nhu", "the", "nao", "va", "hay", "duoc",
    }


class Store:
    def __init__(self, path=DB_PATH):
        self.path = path
        with self.connect() as db:
            db.executescript(SCHEMA)

    @contextmanager
    def connect(self):
        db = sqlite3.connect(self.path, timeout=10)
        db.row_factory = sqlite3.Row
        db.execute("PRAGMA foreign_keys = ON")
        try:
            with db:
                yield db
        finally:
            db.close()

    def create_user(self, username, password, workspace):
        salt = secrets.token_hex(16)
        digest = password_hash(password, salt)
        with self.connect() as db:
            db.execute("INSERT INTO users VALUES (?, ?, ?)", (username, salt, digest))
            db.execute("INSERT INTO memberships VALUES (?, ?)", (workspace, username))

    def login(self, username, password):
        with self.connect() as db:
            row = db.execute("SELECT salt, password_hash FROM users WHERE name = ?", (username,)).fetchone()
        # Perform the same costly hash for unknown usernames.
        digest = password_hash(password, row["salt"] if row else "00" * 16)
        if not row or not hmac.compare_digest(digest, row["password_hash"]):
            return None
        token = secrets.token_urlsafe(32)
        now = time.time()
        with self.connect() as db:
            db.execute("DELETE FROM sessions WHERE expires_at <= ?", (now,))
            db.execute("INSERT INTO sessions VALUES (?, ?, ?)", (token_hash(token), username, now + 3600))
        return token

    def authenticate(self, token):
        with self.connect() as db:
            row = db.execute("SELECT username FROM sessions WHERE token_hash = ? AND expires_at > ?",
                             (token_hash(token), time.time())).fetchone()
        return row["username"] if row else None

    @staticmethod
    def member(db, workspace, username):
        return db.execute("SELECT 1 FROM memberships WHERE workspace = ? AND username = ?",
                          (workspace, username)).fetchone() is not None

    @staticmethod
    def add_revision(db, doc_id, version, title, body):
        db.execute("INSERT INTO revisions VALUES (?, ?, ?, ?)", (doc_id, version, title, body))
        db.execute("INSERT INTO jobs(document_id, version) VALUES (?, ?)", (doc_id, version))

    def create_document(self, workspace, username, visibility, title, body):
        with self.connect() as db:
            if not self.member(db, workspace, username):
                return None
            doc_id = secrets.token_hex(12)
            db.execute("INSERT INTO documents VALUES (?, ?, ?, ?, NULL)", (doc_id, workspace, username, visibility))
            self.add_revision(db, doc_id, 1, title, body)
            return doc_id

    def revise(self, workspace, username, doc_id, title, body):
        with self.connect() as db:
            db.execute("BEGIN IMMEDIATE")
            if not self.owner(db, workspace, username, doc_id):
                return None
            version = db.execute("SELECT max(version)+1 FROM revisions WHERE document_id = ?", (doc_id,)).fetchone()[0]
            self.add_revision(db, doc_id, version, title, body)
            return version

    def owner(self, db, workspace, username, doc_id):
        return self.member(db, workspace, username) and db.execute(
            "SELECT 1 FROM documents WHERE id = ? AND workspace = ? AND owner = ?",
            (doc_id, workspace, username),
        ).fetchone() is not None

    def grant(self, workspace, owner, doc_id, reader, allow):
        with self.connect() as db:
            db.execute("BEGIN IMMEDIATE")
            if not self.owner(db, workspace, owner, doc_id) or not self.member(db, workspace, reader):
                return False
            if allow:
                db.execute("INSERT OR IGNORE INTO grants VALUES (?, ?)", (doc_id, reader))
            else:
                db.execute("DELETE FROM grants WHERE document_id = ? AND username = ?", (doc_id, reader))
            return True

    def version(self, workspace, username, doc_id, version):
        with self.connect() as db:
            row = db.execute(
                f"""SELECT r.title, r.body, r.version, j.status FROM documents d
                JOIN revisions r ON r.document_id = d.id
                JOIN jobs j ON j.document_id = d.id AND j.version = r.version
                WHERE {ACCESS} AND d.id = ? AND r.version = ? AND (j.status = 'done' OR d.owner = ?)""",
                (workspace, username, username, username, doc_id, version, username),
            ).fetchone()
        return dict(row) if row else None

    def work_once(self):
        with self.connect() as db:
            db.execute("BEGIN IMMEDIATE")
            job = db.execute("""SELECT j.id, j.document_id, j.version, r.body FROM jobs j
                             JOIN revisions r ON r.document_id = j.document_id AND r.version = j.version
                             WHERE j.status = 'pending' ORDER BY j.id LIMIT 1""").fetchone()
            if not job:
                return False
            doc_id, version = job["document_id"], job["version"]
            words = job["body"].split()
            db.execute("DELETE FROM chunks WHERE document_id = ?", (doc_id,))
            for part, start in enumerate(range(0, len(words), 100), 1):
                chunk = " ".join(words[start:start + 120])
                db.execute("INSERT INTO chunks VALUES (?, ?, ?, ?, ?)",
                           (doc_id, version, part, chunk, " ".join(sorted(query_tokens(chunk)))))
            db.execute("UPDATE documents SET active_version = ? WHERE id = ?", (version, doc_id))
            db.execute("UPDATE jobs SET status = 'done' WHERE id = ?", (job["id"],))
            return True

    def search(self, workspace, username, question, limit=5):
        terms = sorted(query_tokens(question))[:24]
        if not terms:
            return []
        expression = " OR ".join(f'"{term}"' for term in terms)
        with self.connect() as db:
            rows = db.execute(
                f"""SELECT c.document_id, c.version, c.part, c.text, r.title FROM chunks c
                JOIN documents d ON d.id = c.document_id AND d.active_version = c.version
                JOIN revisions r ON r.document_id = d.id AND r.version = c.version
                WHERE chunks MATCH ? AND {ACCESS}
                ORDER BY c.document_id, c.part LIMIT 200""",
                (expression, workspace, username, username, username),
            ).fetchall()
        # Ranking uses only text from authorized chunks, not global corpus statistics.
        results = sorted((dict(row) for row in rows), key=lambda row: -len(set(terms) & query_tokens(row["text"])))
        return results[:limit]
