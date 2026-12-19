import type { Passage } from './engine/passages'

export interface Doc { id: string; name: string; added: number; passages: Passage[]; /** One row a passage, once meaning search has read the document. */ vectors?: Float32Array }

/** Documents live in this browser's own database. Nothing is uploaded. */
const open = () => new Promise<IDBDatabase>((resolve, reject) => {
  const request = indexedDB.open('vietknowledge', 1)
  request.onupgradeneeded = () => request.result.createObjectStore('docs', { keyPath: 'id' })
  request.onsuccess = () => resolve(request.result)
  request.onerror = () => reject(request.error)
})
let db: Promise<IDBDatabase> | undefined
async function run<T>(mode: IDBTransactionMode, act: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const transaction = (await (db ??= open())).transaction('docs', mode), request = act(transaction.objectStore('docs'))
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve(request.result)
    transaction.onerror = transaction.onabort = () => reject(transaction.error)
  })
}
export const allDocs = async () => ((await run('readonly', (s) => s.getAll())) as Doc[]).sort((a, b) => a.added - b.added)
export const saveDoc = (doc: Doc) => run('readwrite', (s) => s.put(doc))
export const deleteDoc = (id: string) => run('readwrite', (s) => s.delete(id))
