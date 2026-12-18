export const normalize = (text: string) => text.normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase()
export const syllables = (text: string) => normalize(text).match(/[\p{L}\p{N}_]+/gu) ?? []

/** Syllables plus neighbouring pairs. Most Vietnamese words have two syllables, so pairs stand in for a word splitter. */
export function tokens(text: string): string[] {
  const units = syllables(text)
  return [...units, ...units.slice(1).map((unit, i) => `${units[i]}_${unit}`)]
}

export type Synonyms = [phrase: string, meaning: string][]

/** One pair a line, "tăng ca = làm thêm giờ". Lines without "=" are skipped. */
export const parseSynonyms = (text: string): Synonyms => text.split('\n').flatMap((line) => {
  const at = line.indexOf('=')
  const phrase = normalize(line.slice(0, at)), meaning = line.slice(at + 1).trim()
  return at > 0 && phrase && meaning ? [[phrase, meaning]] : []
})

/** Adds the meaning of everyday phrases to a question. The longest phrase wins and each word is used once. */
export function expand(question: string, synonyms: Synonyms): string {
  let text = ` ${(normalize(question).match(/[\p{L}\p{N}_/-]+/gu) ?? []).join(' ')} `
  const added: string[] = []
  for (const [phrase, meaning] of [...synonyms].sort((a, b) => b[0].length - a[0].length)) {
    if (!text.includes(` ${phrase} `)) continue
    text = text.replaceAll(` ${phrase} `, ' | ')
    added.push(meaning)
  }
  return [question, ...added].join(' ')
}
