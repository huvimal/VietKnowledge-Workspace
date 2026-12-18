type Reply = { loading: number } | { id: number; vectors?: Float32Array; error?: string }

/** Turns text into vectors in a worker. One object lives as long as the page. */
export class Embedder {
  private worker = new Worker(new URL('./embed.worker.ts', import.meta.url), { type: 'module' })
  private waiting = new Map<number, { resolve: (v: Float32Array) => void; reject: (e: Error) => void }>()
  private next = 0

  constructor(onLoading: (share: number) => void) {
    this.worker.onmessage = ({ data }: MessageEvent<Reply>) => {
      if ('loading' in data) return onLoading(data.loading)
      const call = this.waiting.get(data.id)
      this.waiting.delete(data.id)
      if (data.vectors) call?.resolve(data.vectors)
      else call?.reject(new Error(data.error))
    }
    this.worker.onerror = (event) => { for (const call of this.waiting.values()) call.reject(new Error(event.message)); this.waiting.clear() }
  }

  embed(texts: string[]): Promise<Float32Array> {
    const id = this.next++
    return new Promise((resolve, reject) => { this.waiting.set(id, { resolve, reject }); this.worker.postMessage({ id, texts }) })
  }
}
