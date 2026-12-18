import { describe, expect, test } from 'vitest'
import { readFileSync } from 'node:fs'
import { isHeading, split } from '../src/engine/passages'
import { bestSentence, cosine, fuse, Index, order, search } from '../src/engine/search'
import { expand, parseSynonyms, tokens } from '../src/engine/text'
import { joinPages } from '../src/read'

const para = (text: string) => text.split('\n').map((line) => ({ text: line, page: null }))
const file = (name: string) => readFileSync(`public/${name}`, 'utf8')

describe('text', () => {
  test('composed and decomposed accents are the same word', () => expect(tokens('Nghỉ phép'.normalize('NFD'))).toEqual(['nghỉ', 'phép', 'nghỉ_phép']))
  test('the longest synonym wins and partial words do not count', () => {
    const list = parseSynonyms('phép = nghỉ\nngày phép = nghỉ hằng năm\nbad line\n= x')
    expect(list).toHaveLength(2)
    expect(expand('Ngày phép là gì', list)).toBe('Ngày phép là gì nghỉ hằng năm')
    expect(expand('phépX', list)).toBe('phépX')
  })
})

describe('passages', () => {
  test('headings', () => {
    for (const yes of ['Điều 35. Quyền đơn phương chấm dứt hợp đồng lao động', 'Chương II. VIỆC LÀM', '3. Nghỉ phép', '# Intro', 'QUY TRÌNH HOÀN ỨNG']) expect(isHeading(yes), yes).toBe(true)
    for (const no of ['1. Người lao động có quyền nghỉ.', 'Điều kiện làm việc tốt', '250.000', 'a) Ít nhất 45 ngày;']) expect(isHeading(no), no).toBe(false)
  })
  test('numbered clauses stay apart, their points stay together', () => {
    const out = split(para('Điều 1. Báo trước\n1. Người lao động báo trước:\na) 45 ngày;\nb) 30 ngày.\n2. Trường hợp khác.'))
    expect(out.map((p) => p.text)).toEqual(['1. Người lao động báo trước:\na) 45 ngày;\nb) 30 ngày.', '2. Trường hợp khác.'])
    expect(out.every((p) => p.heading === 'Điều 1. Báo trước')).toBe(true)
  })
  test('nothing is lost and no passage runs on', () => {
    for (const name of ['labor-code.txt', 'handbook.txt', 'expenses.txt']) {
      const source = file(name), out = split(para(source)), kept = new Set(tokens(out.map((p) => `${p.heading} ${p.text}`).join(' ')))
      expect(Math.max(...out.map((p) => p.text.split(/\s+/).length))).toBeLessThanOrEqual(220)
      const body = source.split('\n').filter((l) => !isHeading(l)).join(' ').replace(/\s+/g, ' ')
      expect(out.map((p) => p.text).join(' ').replace(/\s+/g, ' ')).toBe(body.trim())
      expect(kept.size).toBeGreaterThan(50)
    }
  })
})

describe('search', () => {
  const passages = split(para(`${file('handbook.txt')}\n${file('expenses.txt')}`)), index = new Index(passages)
  const first = (q: string) => passages[search(index, q, 1)[0]!]!.text
  test('finds the right passage', () => {
    expect(first('mất hóa đơn thì làm sao')).toContain('giải trình')
    expect(first('làm việc từ xa mấy ngày một tuần')).toContain('tối đa 2 ngày')
  })
  test('marks the sentence that answers, without the space before it', () => {
    const text = first('mất hóa đơn thì làm sao'), [a, b] = bestSentence(index, text, 'mất hóa đơn')
    expect(text.slice(a, b)).toMatch(/^Mất hóa đơn thì làm giải trình.*năm\.$/)
  })
  test('amounts are not cut at their dots', () => {
    const text = 'Phòng tối đa 1.200.000 đồng một đêm. Ăn riêng.'
    expect(text.slice(...bestSentence(new Index([{ heading: '', text }]), text, 'phòng đêm'))).toBe('Phòng tối đa 1.200.000 đồng một đêm.')
  })
  test('reports words the library lacks, not question words', () => expect(index.unknown('Cổ phiếu thưởng là bao nhiêu')).toEqual(expect.arrayContaining(['cổ', 'thưởng'])))
  test('question words are left out', () => expect(index.unknown('bao nhiêu')).toEqual([]))
  test('no match and an empty library return nothing', () => { expect(search(index, 'xyzzy', 5)).toEqual([]); expect(search(new Index([]), 'gì', 5)).toEqual([]) })
  test('both rankings count when meaning is on', () => {
    expect(order(fuse([3, 2, 1], [1, 2, 3]))).toHaveLength(3)
    expect(order(fuse([0, 5, 4], [0.1, 0.2, 0.9]))[0]).toBe(1)
    expect([...cosine(Float32Array.of(1, 0, 0, 1), Float32Array.of(0, 1))]).toEqual([0, 1])
  })
})

test('pdf pages: joins sentences over a page break and drops repeated headers and page numbers', () => {
  const page = (n: number, ...body: { text: string; full: boolean }[]) => [{ text: 'CÔNG TY SEN VIỆT', full: false }, ...body, { text: `Trang ${n}/3`, full: false }]
  expect(joinPages([page(1, { text: 'Điều 1. Nghỉ phép', full: false }, { text: 'Nhân viên được', full: true }), page(2, { text: 'nghỉ 12 ngày.', full: false }), page(3, { text: 'Hết.', full: false })]))
    .toEqual([{ text: 'Điều 1. Nghỉ phép', page: 1 }, { text: 'Nhân viên được nghỉ 12 ngày.', page: 1 }, { text: 'Hết.', page: 3 }])
})
