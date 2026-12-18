import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { split, type Passage } from './engine/passages'
import { bestSentence, Index, search } from './engine/search'
import { expand, parseSynonyms } from './engine/text'
import { texts, type Lang } from './i18n'
import { Embedder } from './meaning'
import { passageInput, questionInput } from './model'
import { readFile, ReadError, type Problem } from './read'
import { allDocs, deleteDoc, saveDoc, type Doc } from './store'

const SAMPLES = [['Bộ luật Lao động 2019', 'labor-code.txt'], ['Sổ tay nhân viên mẫu', 'handbook.txt'], ['Công tác phí mẫu', 'expenses.txt']] as const
const memory = {
  get: (key: string) => { try { return localStorage.getItem(`vk-${key}`) } catch { return null } },
  set: (key: string, value: string) => { try { localStorage.setItem(`vk-${key}`, value) } catch { /* Private windows may refuse. The setting then lasts until the page closes. */ } },
}
const text = async (path: string) => {
  const reply = await fetch(`${import.meta.env.BASE_URL}${path}`)
  if (!reply.ok) throw new Error(path)
  return reply.text()
}
const makeDoc = (name: string, passages: Passage[]): Doc => ({ id: crypto.randomUUID(), name, added: Date.now() + Math.random(), passages })
const samples = async () => {
  const docs: Doc[] = []
  for (const [name, path] of SAMPLES) docs.push(makeDoc(name, split((await text(path)).split('\n').map((line) => ({ text: line, page: null })))))
  return docs
}
const firstLang = (): Lang => {
  const asked = new URLSearchParams(location.search).get('lang') ?? memory.get('lang') ?? navigator.language
  return asked.startsWith('en') ? 'en' : 'vi'
}

type Meaning = { state: 'off' | 'ready' | 'failed' } | { state: 'loading'; share: number } | { state: 'reading'; done: number; all: number }

export default function App() {
  const [lang, setLang] = useState(firstLang)
  const [docs, setDocs] = useState<Doc[] | null>(null)
  const [draft, setDraft] = useState(''), [question, setQuestion] = useState('')
  const [limit, setLimit] = useState(5)
  const [reader, setReader] = useState<{ doc: string; row: number | null } | null>(null)
  const [synonymText, setSynonymText] = useState('')
  const [meaning, setMeaning] = useState<Meaning>({ state: 'off' })
  const [asked, setAsked] = useState<{ question: string; vector: Float32Array } | null>(null)
  const [problems, setProblems] = useState<{ name: string; reason: Problem }[]>([])
  const [busy, setBusy] = useState(''), [notSaved, setNotSaved] = useState(false), [gone, setGone] = useState<Doc | null>(null), [dragging, setDragging] = useState(false)
  const embedder = useRef<Embedder | null>(null), picker = useRef<HTMLInputElement>(null)
  const t = texts[lang]

  useEffect(() => { document.documentElement.lang = lang; document.title = `VietKnowledge: ${texts[lang].ask.toLowerCase()}`; memory.set('lang', lang) }, [lang])

  const keep = useCallback(async (doc: Doc) => { try { await saveDoc(doc) } catch { setNotSaved(true) } }, [])
  const addSamples = useCallback(async () => {
    const made = await samples()
    for (const doc of made) await keep(doc)
    setDocs((now) => [...(now ?? []), ...made])
  }, [keep])

  const started = useRef(false)
  useEffect(() => {
    if (started.current) return
    started.current = true
    void (async () => {
      const stored = await allDocs().catch(() => { setNotSaved(true); return [] as Doc[] })
      setSynonymText(memory.get('synonyms') ?? (await text('labor-synonyms.txt').catch(() => '')))
      if (stored.length || memory.get('visited')) setDocs(stored)
      else await addSamples().catch(() => setDocs([]))
      memory.set('visited', '1')
    })()
  }, [addSamples])

  const rows = useMemo(() => (docs ?? []).flatMap((doc) => doc.passages.map((passage, at) => ({ doc, passage, at }))), [docs])
  const index = useMemo(() => new Index(rows.map((r) => r.passage)), [rows])
  const synonyms = useMemo(() => parseSynonyms(synonymText), [synonymText])
  const expanded = useMemo(() => expand(question, synonyms), [question, synonyms])

  const vectors = useMemo(() => {
    if (meaning.state !== 'ready' || !docs?.length || docs.some((d) => !d.vectors)) return null
    const all = new Float32Array(docs.reduce((n, d) => n + d.vectors!.length, 0))
    docs.reduce((at, d) => (all.set(d.vectors!, at), at + d.vectors!.length), 0)
    return all
  }, [docs, meaning.state])
  const hits = useMemo(() => question ? search(index, expanded, limit, vectors && asked?.question === question ? { vectors, question: asked.vector } : undefined) : [], [index, question, expanded, limit, vectors, asked])
  const lit = useMemo(() => new Set(hits.map((row) => rows[row]!.doc.id)), [hits, rows])

  const fail = useCallback((error: unknown) => { console.error(error); setMeaning({ state: 'failed' }) }, [])

  // Reads documents that have no vectors yet, a few passages at a time, and keeps the result so it is done once.
  const reading = useRef(false)
  const readAll = useCallback(async (list: Doc[]) => {
    if (reading.current) return
    reading.current = true
    try {
      embedder.current ??= new Embedder((share) => setMeaning((now) => now.state === 'loading' ? { state: 'loading', share } : now))
      const todo = list.filter((d) => !d.vectors), all = todo.reduce((n, d) => n + d.passages.length, 0)
      let done = 0
      await embedder.current.embed([questionInput('')])
      for (const doc of todo) {
        const parts: Float32Array[] = []
        for (let i = 0; i < doc.passages.length; i += 8) {
          setMeaning((now) => now.state === 'off' ? now : { state: 'reading', done, all })
          parts.push(await embedder.current.embed(doc.passages.slice(i, i + 8).map(passageInput)))
          done += Math.min(8, doc.passages.length - i)
        }
        const made = new Float32Array(parts.reduce((n, p) => n + p.length, 0))
        parts.reduce((at, p) => (made.set(p, at), at + p.length), 0)
        let still = false
        setDocs((now) => now!.map((d) => { if (d.id !== doc.id) return d; still = true; return { ...d, vectors: made } }))
        await Promise.resolve()
        if (still) await keep({ ...doc, vectors: made })
      }
      setMeaning((now) => now.state === 'off' ? now : { state: 'ready' })
    } catch (error) { fail(error) } finally { reading.current = false }
  }, [fail, keep])

  useEffect(() => { if (meaning.state === 'ready' && docs?.some((d) => !d.vectors)) void readAll(docs) }, [docs, meaning.state, readAll])
  useEffect(() => {
    if (meaning.state !== 'ready' || !question || asked?.question === question) return
    let current = true
    embedder.current!.embed([questionInput(question)]).then((vector) => { if (current) setAsked({ question, vector }) }, fail)
    return () => { current = false }
  }, [question, meaning.state, asked, fail])

  const ask = (value: string) => { setDraft(value); setQuestion(value.trim()); setLimit(5); setReader(null) }
  const add = async (files: Iterable<File>) => {
    setProblems([])
    for (const file of files) {
      setBusy(file.name)
      try {
        const doc = makeDoc(file.name.replace(/\.[^.]+$/, ''), split(await readFile(file)))
        await keep(doc)
        setDocs((now) => [...(now ?? []), doc])
      } catch (error) {
        setProblems((now) => [...now, { name: file.name, reason: error instanceof ReadError ? error.reason : 'badFile' }])
      }
    }
    setBusy('')
  }
  const remove = (doc: Doc) => {
    setDocs((now) => now!.filter((d) => d.id !== doc.id)); setGone(doc); setReader(null)
    void deleteDoc(doc.id).catch(() => undefined)
  }
  const restore = (doc: Doc) => { setDocs((now) => [...now!, doc].sort((a, b) => a.added - b.added)); setGone(null); void keep(doc) }

  const shown = reader && docs?.find((d) => d.id === reader.doc)
  const unknown = question ? index.unknown(question) : []
  const extra = question ? expanded.slice(question.length).trim() : ''

  return (
    <div className={dragging ? 'app dragging' : 'app'}
      onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setDragging(true) } }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragging(false) }}
      onDrop={(e) => { e.preventDefault(); setDragging(false); void add(e.dataTransfer.files) }}>
      <header>
        <div className="bar"><strong>{t.title}</strong><button className="plain" lang={t.switchTo} onClick={() => setLang(t.switchTo)}>{t.switch}</button></div>
        <h1>{t.ask}</h1>
        <form role="search" onSubmit={(e) => { e.preventDefault(); ask(draft) }}>
          <input type="search" aria-label={t.ask} placeholder={t.placeholder} value={draft} onChange={(e) => { setDraft(e.target.value); if (!e.target.value) ask('') }} />
          <button>{t.find}</button>
        </form>
        <p className="private">{t.private}</p>
        <section aria-label={t.shelf} className="shelf">
          <ul>
            {docs?.map((doc) => (
              <li key={doc.id}>
                <button className={`spine${lit.has(doc.id) ? ' lit' : ''}${reader?.doc === doc.id ? ' open' : ''}`} style={{ '--pages': Math.min(46, 8 * Math.log2(1 + doc.passages.length / 4)), '--tone': tone(doc.id) } as CSSProperties}
                  onClick={() => setReader({ doc: doc.id, row: null })} title={`${doc.name} (${t.passages(doc.passages.length)})`}><span>{doc.name}</span></button>
              </li>
            ))}
            <li><button className="spine new" onClick={() => picker.current!.click()}><span>{busy ? t.adding(busy) : t.add}</span></button></li>
          </ul>
          <input ref={picker} data-testid="files" type="file" hidden multiple accept=".pdf,.docx,.txt,.md" onChange={(e) => { void add([...e.target.files!]); e.target.value = '' }} />
        </section>
      </header>

      <main className={shown ? 'two' : ''}>
        <div className="found">
          {problems.map((p) => <p key={p.name} role="alert" className="notice bad"><b>{p.name}</b> {t.problems[p.reason]}</p>)}
          {notSaved && <p className="notice">{t.storage}</p>}
          {gone && <p role="status" className="notice">{t.removed(gone.name)} <button className="link" onClick={() => restore(gone)}>{t.undo}</button></p>}

          {docs && !docs.length && <section className="start"><h2>{t.empty}</h2><p>{t.emptyHint}</p><button className="solid" onClick={() => picker.current!.click()}>{t.add}</button> <button className="link" onClick={() => void addSamples()}>{t.sample}</button></section>}
          {!question && docs?.some((d) => SAMPLES.some(([name]) => name === d.name)) && (
            <section className="start"><h2>{t.try}</h2><ul className="questions" lang="vi">{t.questions.map((q) => <li key={q}><button onClick={() => ask(q)}>{q}</button></li>)}</ul></section>
          )}

          {question && !!docs?.length && (
            <section aria-live="polite">
              <h2>{hits.length ? t.results(hits.length, lit.size) : t.none}</h2>
              {!hits.length && <p>{t.noneHint}</p>}
              {unknown.length > 0 && <p className="aside">{t.unknown(unknown.join(', '))}</p>}
              {extra && <p className="aside">{t.added}: {extra}</p>}
              <ol className="hits">
                {hits.map((row) => {
                  const { doc, passage, at } = rows[row]!
                  return (
                    <li key={`${doc.id}-${at}`} className={reader?.doc === doc.id && reader.row === at ? 'hit current' : 'hit'}>
                      <p className="where"><b>{doc.name}</b>{passage.page && <span>{t.page(passage.page)}</span>}</p>
                      {passage.heading && <h3>{passage.heading}</h3>}
                      <Marked text={passage.text} range={bestSentence(index, passage.text, expanded)} />
                      <p className="actions"><button className="link" onClick={() => setReader({ doc: doc.id, row: at })}>{t.open}</button><Copy label={t.copy} done={t.copied} text={`“${passage.text}”\n${t.source}: ${[doc.name, passage.heading, passage.page && t.page(passage.page)].filter(Boolean).join(', ')}`} /></p>
                    </li>
                  )
                })}
              </ol>
              {hits.length === limit && limit < 20 && <button className="link" onClick={() => setLimit(limit + 5)}>{t.more}</button>}
            </section>
          )}

        </div>
          <section className="settings">
            <div>
              <h2>{t.meaning}</h2>
              <p role="status">{{ off: () => t.meaningOff, failed: () => t.failed, ready: () => t.meaningOn, loading: () => t.loading(Math.round((meaning as { share: number }).share * 100)), reading: () => t.reading((meaning as { done: number }).done, (meaning as { all: number }).all) }[meaning.state]()}</p>
              {meaning.state === 'loading' && <progress aria-label={t.meaning} value={meaning.share} />}
              {meaning.state === 'reading' && <progress aria-label={t.meaning} value={meaning.done} max={meaning.all || 1} />}
              {meaning.state === 'off' || meaning.state === 'failed'
                ? <button className="solid" disabled={!docs?.length} onClick={() => { setMeaning({ state: 'loading', share: 0 }); void readAll(docs!) }}>{meaning.state === 'off' ? t.turnOn : t.retry}</button>
                : meaning.state === 'ready' && <button className="link" onClick={() => setMeaning({ state: 'off' })}>{t.turnOff}</button>}
            </div>
            <Synonyms t={t} value={synonymText} onSave={(value) => { setSynonymText(value); memory.set('synonyms', value) }} />
          <footer><p>{t.limits}</p><a href="https://github.com/huvimal/VietKnowledge-Workspace">{t.code}</a></footer>
          </section>
        {shown && <Reader key={shown.id} doc={shown} row={reader.row} t={t} mark={reader.row === null ? null : bestSentence(index, shown.passages[reader.row]!.text, expanded)} onClose={() => setReader(null)} onRemove={() => remove(shown)} />}
      </main>
      {dragging && <div className="drop"><p>{t.drop}<small>{t.kinds}</small></p></div>}
    </div>
  )
}

type T = (typeof texts)['vi']
const tone = (id: string) => parseInt(id.slice(0, 4), 16) % 4

function Marked({ text, range }: { text: string; range: [number, number] | null }) {
  return <p className="text" lang="vi">{range && range[1] > range[0] ? <>{text.slice(0, range[0])}<mark>{text.slice(...range)}</mark>{text.slice(range[1])}</> : text}</p>
}

function Copy({ text, label, done }: { text: string; label: string; done: string }) {
  const [copied, setCopied] = useState(false)
  useEffect(() => { if (!copied) return; const id = setTimeout(() => setCopied(false), 2000); return () => clearTimeout(id) }, [copied])
  return <button className="link" onClick={() => void navigator.clipboard.writeText(text).then(() => setCopied(true), () => undefined)}>{copied ? done : label}</button>
}

function Synonyms({ t, value, onSave }: { t: T; value: string; onSave: (value: string) => void }) {
  const [draft, setDraft] = useState(value)
  useEffect(() => setDraft(value), [value])
  return (
    <details><summary>{t.synonyms}</summary><label htmlFor="synonyms">{t.synonymsHint}</label>
      <textarea id="synonyms" lang="vi" rows={8} value={draft} onChange={(e) => setDraft(e.target.value)} />
      <button className="solid" disabled={draft === value} onClick={() => onSave(draft)}>{draft === value ? t.saved : t.save}</button></details>
  )
}

function Reader({ doc, row, mark, t, onClose, onRemove }: { doc: Doc; row: number | null; mark: [number, number] | null; t: T; onClose: () => void; onRemove: () => void }) {
  const target = useRef<HTMLElement>(null), box = useRef<HTMLElement>(null)
  useEffect(() => {
    if (!target.current) { box.current!.focus(); return }
    target.current.scrollIntoView({ block: 'center' })
    target.current.focus({ preventScroll: true })
  }, [row])
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [onClose])
  return (
    <aside ref={box} tabIndex={-1} aria-label={doc.name} className="reader">
      <div className="top"><div><h2>{doc.name}</h2><p>{t.passages(doc.passages.length)}</p></div><button className="link" onClick={onRemove}>{t.remove}</button><button className="solid" onClick={onClose}>{t.close}</button></div>
      <div className="paper">
        {doc.passages.map((p, i) => {
          const before = doc.passages[i - 1]
          return (
            <div key={i}>
              {p.page && p.page !== before?.page && <p className="folio">{t.page(p.page)}</p>}
              {p.heading && p.heading !== before?.heading && <h3 lang="vi">{p.heading}</h3>}
              <section ref={i === row ? target : null} tabIndex={i === row ? -1 : undefined} className={i === row ? 'target' : ''}><Marked text={p.text} range={i === row ? mark : null} /></section>
            </div>
          )
        })}
      </div>
    </aside>
  )
}
