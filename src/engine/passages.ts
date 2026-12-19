export interface Paragraph { text: string; page: number | null }
export interface Passage { heading: string; text: string; page: number | null }

const PART = /^(?:chương|phần|mục|điều|chapter|part|section|article)\s+(?:\d+|[ivxlc]+)(?=[\s.:)]|$)/iu
const NUMBERED = /^\d+(?:\.\d+)*[.)]?\s+\p{Lu}/u
const CLAUSE = /^\d+(?:\.\d+)*[.)]\s/
const words = (text: string) => text.split(/\s+/).length
const MOST = 130, TOO_LONG = 220

export function isHeading(text: string): boolean {
  if (text.length > 160) return false
  if (/^#{1,6}\s/.test(text) || PART.test(text)) return true
  const letters = text.match(/\p{L}/gu) ?? []
  if (letters.length < 4 || words(text) > 16 || /[.;:,?!]$/.test(text)) return false
  return NUMBERED.test(text) || letters.every((c) => c === c.toUpperCase())
}

/** Cuts text that runs on for pages at the end of a sentence. */
function pieces(text: string): string[] {
  if (words(text) <= TOO_LONG) return [text]
  const out: string[] = []
  for (const sentence of text.split(/(?<=[.;!?])\s+|\n/u)) {
    const last = out.at(-1)
    if (last !== undefined && words(last) + words(sentence) <= MOST) out[out.length - 1] = `${last} ${sentence}`
    else out.push(sentence)
  }
  return out
}

/** Splits a document into passages short enough to read at a glance. Numbered clauses stay apart and keep their heading. */
export function split(paragraphs: Paragraph[]): Passage[] {
  const out: Passage[] = []
  let heading = '', open = false
  for (const { text: raw, page } of paragraphs) {
    const text = raw.normalize('NFC').replace(/\s+/g, ' ').trim()
    if (!text) continue
    if (isHeading(text)) { heading = text.replace(/^#+\s*/, ''); open = false; continue }
    const last = out.at(-1)
    if (open && last && !CLAUSE.test(text) && words(last.text) + words(text) <= MOST) last.text += `\n${text}`
    else out.push({ heading, text, page })
    open = true
  }
  return out.flatMap((p) => pieces(p.text).map((text) => ({ ...p, text })))
}
