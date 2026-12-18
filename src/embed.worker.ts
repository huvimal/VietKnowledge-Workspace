/** Runs the language model away from the page, so typing and scrolling stay smooth. */
import { env, pipeline, type FeatureExtractionPipeline } from '@huggingface/transformers'
import wasm from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url'
import mjs from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.mjs?url'
import { MODEL, OPTIONS } from './model'

env.backends.onnx.wasm!.wasmPaths = { wasm: new URL(wasm, self.location.href).href, mjs: new URL(mjs, self.location.href).href }

// The browser's HTTP cache already keeps these files. A second copy would need blob: scripts, which the page's security policy forbids.
env.useWasmCache = false

let model: Promise<FeatureExtractionPipeline> | undefined
const load = () => (model ??= pipeline('feature-extraction', MODEL, {
  ...OPTIONS,
  progress_callback: (p) => { if (p.status === 'progress_total') postMessage({ loading: p.progress / 100 }) },
}) as Promise<FeatureExtractionPipeline>)

onmessage = async ({ data: { id, texts } }: MessageEvent<{ id: number; texts: string[] }>) => {
  try {
    const out = await (await load())(texts, { pooling: 'mean', normalize: true })
    const vectors = Float32Array.from(out.data as Float32Array)
    postMessage({ id, vectors }, { transfer: [vectors.buffer] })
  } catch (error) {
    model = undefined
    postMessage({ id, error: String(error) })
  }
}
