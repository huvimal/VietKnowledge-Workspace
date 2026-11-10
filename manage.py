"""Seed fictional accounts or process pending document-index jobs."""
import argparse
import secrets
import time

from store import Store


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=("seed", "worker"))
    parser.add_argument("--once", action="store_true", help="Drain pending jobs and exit.")
    args = parser.parse_args()
    store = Store()
    if args.command == "seed":
        with store.connect() as db:
            if db.execute("SELECT 1 FROM users LIMIT 1").fetchone():
                parser.error("This database already contains users. Seed an empty database.")
        for name, workspace in (("alice", "ops"), ("an", "ops"), ("bao", "sales")):
            password = secrets.token_urlsafe(12)
            store.create_user(name, password, workspace)
            print(f"{name} ({workspace}) password: {password}")
        ids = {
            "ops_shared": store.create_document("ops", "alice", "workspace", "Lịch trực OPS",
                                                "Lịch trực OPS bắt đầu lúc 08:00 vào thứ Hai."),
            "ops_private": store.create_document("ops", "alice", "private", "Lịch trực nội bộ",
                                                 "Lịch trực riêng của nhóm OPS có mã ca DEMO-ALPHA."),
            "sales_shared": store.create_document("sales", "bao", "workspace", "Lịch trực Sales",
                                                  "Lịch trực Sales bắt đầu lúc 09:30 vào thứ Hai."),
        }
        for label, doc_id in ids.items():
            print(f"{label}: {doc_id}")
        print("Documents are pending. Run manage.py worker --once to index them.")
        return
    while True:
        if not store.work_once():
            if args.once:
                print("Index queue drained.")
                return
            time.sleep(1)


if __name__ == "__main__":
    main()
