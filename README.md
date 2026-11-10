# VietKnowledge Workspace

Local FastAPI prototype for authorized Vietnamese document retrieval. It
combines username/password login, workspace membership, document ACLs, an
indexing worker and source URLs pointing to immutable document revisions.

## Start on Windows

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe manage.py seed
.\.venv\Scripts\python.exe manage.py worker --once
.\.venv\Scripts\python.exe -m uvicorn app:app --host 127.0.0.1 --port 8506
```

Seed once on an empty database. Keep the generated demo passwords and document
IDs locally. Open http://127.0.0.1:8506/docs. Use POST /login to obtain a token,
then paste the token into **Authorize**. Sign out of the Swagger authorization
dialog and enter the new token before switching users.

| User | Workspace | Initially visible documents |
| --- | --- | --- |
| alice | ops | OPS shared and Alice's private OPS document |
| an | ops | OPS shared |
| bao | sales | Sales shared |

## Verify retrieval and authorization

In POST /workspaces/{workspace}/ask, use `ops` and:

```json
{"question":"Lịch trực","generate":false}
```

Alice sees both OPS documents. An sees only the shared OPS document. Bao
gets an empty result in OPS and sees the Sales document when workspace is
sales. Try GET /workspaces/{workspace}/documents/{doc_id}/versions/{version}
with Alice's private document ID. An gets 404 before the owner grants access.
Open PUT /workspaces/{workspace}/documents/{doc_id}/grant with Alice's token
and send `{"username":"an","allow":true}`. After switching to An, repeat the
search and direct read. Revoke with `allow:false` as Alice and check again.
Grants apply only to existing members of the document's workspace.

## Verify document versioning

As Alice, call POST /workspaces/ops/documents/{doc_id}/versions using the
shared OPS document ID and `{"title":"Lịch trực OPS","body":"Lịch trực OPS bắt đầu lúc 10:00 vào thứ Hai."}`.
The API returns version 2 pending. Search still returns version 1 until the
worker indexes the update. In another terminal in the same folder:

```powershell
.\.venv\Scripts\python.exe manage.py worker --once
```

Repeat the search. It now returns version 2. An authorized user can still
read the version 1 source URL. A private document's current permissions also
apply to its older versions.

## Optional answer generation

Set GROQ_API_KEY in the terminal before starting the API, and set
`"generate":true` in /ask. Groq receives only the question and excerpts that
passed authorization for that request. Test with fictional text. The app
checks that citations point to an exact quote in the supplied excerpts.
Quote validation does not establish that the quote supports the answer.

## Run verification

```powershell
.\.venv\Scripts\python.exe -m unittest discover -s tests -v
```

Tests use temporary databases. They cover cross-workspace isolation, private
documents and revocation, active-index version changes, and authorized
excerpts passed to a mocked generator.

## Scope and next milestone

SQLite stores the documents, opaque expiring sessions and durable indexing
jobs. The worker uses one short transaction to switch the index and mark the
job done. Pending jobs remain available if that transaction rolls back.
Retrieval is a Vietnamese-aware keyword baseline, with a fixed scan cap of
200 authorized matches. This demo accepts text in JSON, without PDF ingestion.

Keep the prototype on localhost. It has no production login rate limiting,
user administration, public deployment or semantic search. The next milestone
is a staging deployment with PostgreSQL, a worker service, and an evaluation
dataset for retrieval quality and access control.
