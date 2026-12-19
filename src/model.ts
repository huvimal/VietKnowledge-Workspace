import type { Passage } from './engine/passages'

/** Multilingual E5-small, 8-bit. About 118 MB, kept by the browser after the first download. */
export const MODEL = 'Xenova/multilingual-e5-small'
export const OPTIONS = { dtype: 'q8' as const, device: typeof window === 'undefined' && typeof self === 'undefined' ? ('cpu' as const) : ('wasm' as const) }
export const passageInput = (p: Pick<Passage, 'heading' | 'text'>) => `passage: ${p.heading} ${p.text}`
export const questionInput = (question: string) => `query: ${question}`
