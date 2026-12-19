import type { Paragraph } from './engine/passages'
import { glyphs, layout, type Line } from './pdfText'

export type Problem = 'emptyFile' | 'badFile' | 'big'
export class ReadError extends Error { constructor(public reason: Problem) { super(reason) } }

const lines = (text: string): Paragraph[] => text.split(/\r?\n/).map((line) => ({ text: line, page: null }))

/** Paragraphs of a file. The parsers are large, so they load only when needed. */
export async function readFile(file: File): Promise<Paragraph[]> {
  if (file.size > 30 * 1024 * 1024) throw new ReadError('big')
  const name = file.name.toLowerCase()
  let out: Paragraph[]
  try {
    if (name.endsWith('.docx')) {
      const { default: mammoth } = await import('mammoth')
      out = lines((await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })).value)
    } else if (name.endsWith('.pdf')) out = await readPdf(await file.arrayBuffer())
    else if (/\.(?:txt|md)$/.test(name)) out = lines(new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer()))
    else throw new ReadError('badFile')
  } catch (error) {
    throw error instanceof ReadError ? error : new ReadError('badFile')
  }
  if (!out.some((p) => /\p{L}/u.test(p.text))) throw new ReadError('emptyFile')
  return out
}

async function readPdf(data: ArrayBuffer): Promise<Paragraph[]> {
  const pdf = await import('pdfjs-dist')
  pdf.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
  const task = pdf.getDocument({ data })
  const document = await task.promise
  const pages: Line[][] = []
  for (let n = 1; n <= document.numPages; n++) pages.push(layout(await glyphs((await document.getPage(n)) as never, pdf.OPS)))
  await task.destroy()
  return joinPages(pages)
}

const STARTS = /^(?:(?:Chương|Phần|Mục|Điều|Chapter|Part|Article|Clause|Section)\s+[\dIVXLC]+\s*(?:[.:)]|$)|\d+(?:\.\d+)*[.)]\s|[a-zđ][.)]\s|[-•+]\s)/iu
const digitless = (text: string) => text.replace(/\d+/g, '#')

/** Puts paragraphs back together: a full line goes on below, also over a page break. Page numbers and repeated headers are dropped. */
export function joinPages(pages: Line[][]): Paragraph[] {
  const seen = new Map<string, number>()
  for (const page of pages) for (const text of new Set([...page.slice(0, 2), ...page.slice(-2)].map((l) => digitless(l.text)))) seen.set(text, (seen.get(text) ?? 0) + 1)
  const repeated = (text: string) => pages.length > 2 && (seen.get(digitless(text)) ?? 0) > pages.length / 2
  const out: Paragraph[] = []
  let open = false
  pages.forEach((page, n) => page.forEach(({ text, full }, i) => {
    const edge = i < 2 || i >= page.length - 2
    if (edge && (/^(?:trang\s+|page\s+)?\d+(?:\s*\/\s*\d+)?$/i.test(text) || repeated(text))) return
    if (open && !STARTS.test(text)) out[out.length - 1]!.text += ` ${text}`
    else out.push({ text, page: n + 1 })
    open = full
  }))
  return out
}
