/** Retrieval on 100 everyday questions about Vietnam's Labor Code, using the code and model file that the app uses. */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { split } from '../src/engine/passages'
import { cosine, fuse, Index, order, search } from '../src/engine/search'
import { expand, parseSynonyms } from '../src/engine/text'
import { MODEL, OPTIONS, passageInput, questionInput } from '../src/model'

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8')
const passages = split(read('../public/labor-code.txt').split('\n').map((text) => ({ text, page: null })))
const article = passages.map((p) => Number(/^Điều (\d+)/.exec(p.heading)?.[1] ?? 0))
const questions = read('data/questions.jsonl').trim().split('\n').map((l) => JSON.parse(l) as { id: string; question: string; article: number | null; split: 'dev' | 'test' })
const synonyms = parseSynonyms(read('../public/labor-synonyms.txt'))
const index = new Index(passages)

type Method = (question: string) => Promise<number[]> | number[]
const methods: Record<string, Method> = {
  'Word search': (q) => order(index.scores(q)),
  'Word search with synonyms': (q) => order(index.scores(expand(q, synonyms))),
}
let embedTime = 0
if (process.argv.includes('--e5')) {
  const { pipeline } = await import('@huggingface/transformers')
  const embedder = await pipeline('feature-extraction', MODEL, OPTIONS)
  const embed = async (texts: string[]) => (await embedder(texts, { pooling: 'mean', normalize: true })).data as Float32Array
  const start = performance.now(), parts: Float32Array[] = []
  for (let i = 0; i < passages.length; i += 8) parts.push(Float32Array.from(await embed(passages.slice(i, i + 8).map(passageInput))))
  embedTime = performance.now() - start
  const size = parts.reduce((n, p) => n + p.length, 0), vectors = new Float32Array(size)
  parts.reduce((at, p) => (vectors.set(p, at), at + p.length), 0)
  const meaning = async (q: string) => cosine(vectors, Float32Array.from(await embed([questionInput(q)])))
  methods['Meaning search (E5) alone'] = async (q) => order(await meaning(q))
  methods['Words and meaning together'] = async (q) => order(fuse(index.scores(q), await meaning(q)))
  methods['Words and meaning together, with synonyms'] = async (q) => order(fuse(index.scores(expand(q, synonyms)), await meaning(q)))
}

const rows: string[] = [], misses: string[] = []
for (const [name, method] of Object.entries(methods))
  for (const part of ['dev', 'test'] as const) {
    const asked = questions.filter((q) => q.split === part && q.article)
    const ranks = await Promise.all(asked.map(async (q) => (await method(q.question)).findIndex((row) => article[row] === q.article) + 1))
    const within = (k: number) => `${((100 * ranks.filter((r) => r && r <= k).length) / asked.length).toFixed(1)}%`
    const mrr = ranks.reduce((sum, r) => sum + (r && r <= 10 ? 1 / r : 0), 0) / asked.length
    const line = `| ${name} | ${part} (${asked.length}) | ${within(1)} | ${within(3)} | ${within(5)} | ${mrr.toFixed(3)} |`
    rows.push(line)
    if (part === 'test') misses.push(`\n**${name}**\n`, ...asked.flatMap((q, i) => (ranks[i]! > 5 || !ranks[i] ? [`- ${q.question} (Article ${q.article}, the right article comes at place ${ranks[i] || 'none'})`] : [])))
  }

const start = performance.now()
for (const q of questions) search(index, expand(q.question, synonyms), 8)
const speed = (performance.now() - start) / questions.length

const report = `# Search quality

${passages.length} passages from the 220 articles of the 2019 Labor Code, and everyday questions written without the wording of the law. A question counts as found when a passage from the right article is among the first results. The synonym list was written with the dev questions in view, so only the test rows are a fair measure. The questions come from [VietRAG-Bench](https://github.com/huvimal/VietRAG-Bench).

| Method | Questions | First | Top 3 | Top 5 | MRR@10 |
| --- | --- | ---: | ---: | ---: | ---: |
${rows.join('\n')}

${embedTime ? 'The 8-bit model rounds a little differently from one processor to another, so rows with E5 move by a question or two between machines.\n' : ''}
## Speed

Word search takes ${speed.toFixed(1)} ms a question.${embedTime ? ` Reading all passages with the model took ${(embedTime / 1000).toFixed(0)} s in Node on the machine that ran this; a browser is slower.` : ''}

## Test questions not found in the top 5
${misses.join('\n')}
`
console.log(report)
if (process.argv.includes('--save')) { mkdirSync('reports', { recursive: true }); writeFileSync('reports/benchmark.md', report) }
