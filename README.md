# VietKnowledge

Ask your own documents in everyday Vietnamese and get the exact passage, with its source. Everything runs in the browser: no server, no account, no API key, and your files are never uploaded.

![A question about a lost invoice, with the answering passage marked and opened in its document](docs/demo.png)

## What it does

- Reads PDF, Word and text files, and keeps them in the browser's own database
- Finds passages by words at once, and by meaning after one optional 118 MB download
- Marks the sentence that fits best and opens the document at that place
- Copies a passage together with its source and page
- Works without a connection after the first visit
- Lets you add your own synonyms, such as "tăng ca = làm thêm giờ"

It opens with a sample set: Vietnam's 2019 Labor Code and two policies of an invented company.

## Results

I asked 60 everyday questions about the Labor Code, worded without the terms of the law, against 748 passages. These questions were not used to choose any setting.

| Search | Right article in the top 5 | Right article first |
| --- | ---: | ---: |
| Words only | 63% | 38% |
| Words, with synonyms | 83% | 53% |
| Words and meaning, no synonyms | 78% | 58% |
| **Words and meaning, with synonyms** | **93%** | **67%** |

- With 60 questions the 95% interval of the last row is 84% to 97%. On the 40 questions used during development it found 87.5%, less than words with synonyms did.
- The synonyms are written for labor law. For your own documents, expect the rows without synonyms until you add some.
- A question takes under 1 ms by words. Reading all sample documents for meaning search took 94 s in Chromium on a GitHub runner, once.

[Full report, with every missed question](reports/benchmark.md)

## How it works

```mermaid
flowchart LR
    F[PDF, Word, text] --> P[Passages with heading and page]
    P --> W[Word index: BM25 on syllables and pairs]
    P --> M[Meaning: multilingual E5 in a web worker]
    Q[Question] --> S[Add synonyms] --> W
    Q --> M
    W --> R[Combine both rankings]
    M --> R
    R --> A[Passages, best sentence marked]
```

- **It quotes and does not write.** There is no generated answer, so there is nothing to make up. You read the original passage.
- **Syllable pairs stand in for a word splitter.** Most Vietnamese words have two syllables, so "hợp đồng" is matched as a pair without any dictionary.
- **PDF text is rebuilt from glyph positions**, because many Vietnamese PDFs take accented letters from a second font and come out scrambled otherwise.
- **The page's security policy allows one outside host**, Hugging Face, and only the optional model is fetched from it.

## Limits

- It cannot tell reliably when your documents hold no answer. I tried a threshold on shared words, but it also flagged 56 of 60 questions that the law does answer, so I left it out. The app only names the words that no document contains.
- Scanned PDFs need text recognition first.
- Documents stay in one browser. Clearing its site data removes them.
- The sample law is the 2019 text and is not legal advice.

## Run it

Needs Node 22:

```bash
npm install
npm run dev
```

Checks: `npm test` for the engine, `npm run bench` for word search, `npm run bench -- --e5` to include the model, and `npm run build && npm run e2e` for the app in a real browser.

The site is static. To publish it on GitHub Pages, open Settings > Pages and set Source to GitHub Actions. `netlify.toml` is ready for Netlify.

## The earlier version

[`python/`](python) holds the FastAPI prototype with user accounts, workspaces and document permissions.
