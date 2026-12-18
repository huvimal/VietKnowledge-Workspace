import { syllables, tokens } from './text'
import type { Passage } from './passages'

/** Words that only make a sentence a question. Reporting them as missing would tell the reader nothing. */
const ASKING = new Set('ai gì nào sao bao nhiêu mấy đâu hả nhỉ thế vậy à ạ ơi tôi mình em anh chị bạn what when where who why how which is are do does did can i my the a an'.split(' '))

const K1 = 1.2, B = 0.75
export class Index {
  private postings = new Map<string, [row: number, weight: number][]>()
  private idf = new Map<string, number>()
  readonly size: number

  constructor(passages: Pick<Passage, 'heading' | 'text'>[]) {
    this.size = passages.length
    const counts = passages.map((p) => {
      const count = new Map<string, number>()
      for (const t of tokens(`${p.heading} ${p.text}`)) count.set(t, (count.get(t) ?? 0) + 1)
      return count
    })
    const lengths = counts.map((c) => [...c.values()].reduce((a, b) => a + b, 0))
    const mean = lengths.reduce((a, b) => a + b, 0) / (this.size || 1)
    counts.forEach((count, row) => {
      for (const [token, n] of count) {
        const weight = (n * (K1 + 1)) / (n + K1 * (1 - B + (B * lengths[row]!) / mean))
        const list = this.postings.get(token)
        if (list) list.push([row, weight])
        else this.postings.set(token, [[row, weight]])
      }
    })
    for (const [token, list] of this.postings) this.idf.set(token, Math.log(1 + (this.size - list.length + 0.5) / (list.length + 0.5)))
  }

  weight(token: string): number { return this.idf.get(token) ?? 0 }

  /** BM25 score of every passage. */
  scores(question: string): Float64Array {
    const out = new Float64Array(this.size)
    for (const token of new Set(tokens(question))) for (const [row, weight] of this.postings.get(token) ?? []) out[row]! += weight * this.idf.get(token)!
    return out
  }

  /** Words of a question that stand nowhere in the library. */
  unknown(question: string): string[] { return [...new Set(syllables(question))].filter((word) => !ASKING.has(word) && !this.postings.has(word)) }
}

/** Rows from best to worst. Ties keep document order. */
export const order = (scores: ArrayLike<number>) => Array.from(scores, (score, row) => ({ score, row })).sort((a, b) => b.score - a.score || a.row - b.row).map((x) => x.row)

export function cosine(vectors: Float32Array, question: Float32Array): Float64Array {
  const size = question.length, out = new Float64Array(vectors.length / size)
  for (let row = 0; row < out.length; row++) {
    let sum = 0
    for (let i = 0; i < size; i++) sum += vectors[row * size + i]! * question[i]!
    out[row] = sum
  }
  return out
}

/** Adds two rankings by position, so scores on different scales never need comparing. */
export function fuse(words: ArrayLike<number>, meaning: ArrayLike<number>, k = 60): Float64Array {
  const out = new Float64Array(words.length)
  for (const ranking of [order(words), order(meaning)]) ranking.forEach((row, i) => { out[row]! += 1 / (k + i + 1) })
  return out
}

/** The best rows for a question that already has its synonyms added. */
export function search(index: Index, asked: string, limit: number, meaning?: { vectors: Float32Array; question: Float32Array }): number[] {
  const words = index.scores(asked)
  const scores = meaning ? fuse(words, cosine(meaning.vectors, meaning.question)) : words
  return order(scores).filter((row) => scores[row]! > 0).slice(0, limit)
}

/** Where in a passage the sentence that shares the most information with the question starts and ends. */
export function bestSentence(index: Index, text: string, asked: string): [start: number, end: number] {
  const wanted = new Set(tokens(asked))
  let best: [number, number] = [0, 0], most = 0
  for (const m of text.matchAll(/[^\s.;](?:[^\n.;]|[.;](?=\S))*[.;]?/gu)) {
    const score = [...new Set(tokens(m[0]))].reduce((sum, t) => sum + (wanted.has(t) ? index.weight(t) : 0), 0)
    if (score > most) { most = score; best = [m.index, m.index + m[0].length] }
  }
  return best
}
