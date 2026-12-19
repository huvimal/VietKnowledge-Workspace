import react from '@vitejs/plugin-react'
import { createHash } from 'node:crypto'
import { defineConfig, type Plugin } from 'vite'

/** Only Hugging Face may be contacted, and only to download the optional model. */
const POLICY = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; worker-src 'self'; connect-src 'self' https://huggingface.co https://*.huggingface.co https://*.hf.co; object-src 'none'; base-uri 'self'; form-action 'none'"
const policy: Plugin = {
  name: 'policy', apply: 'build',
  transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: POLICY }, injectTo: 'head-prepend' }],
}
/** Keeps the app itself on the device, so it opens without a connection. The model runtime is left to the browser's cache. */
const offline: Plugin = {
  name: 'offline', apply: 'build', enforce: 'post',
  generateBundle(_, bundle) {
    const files = ['./', 'icon.svg', 'labor-code.txt', 'labor-synonyms.txt', 'handbook.txt', 'expenses.txt', ...Object.keys(bundle).filter((f) => f !== 'index.html' && !/ort-wasm|embed\.worker|\.map$/.test(f))]
    const name = `vk-${createHash('sha256').update(JSON.stringify(files) + String(Date.now())).digest('hex').slice(0, 10)}`
    this.emitFile({ type: 'asset', fileName: 'sw.js', source: `const NAME = ${JSON.stringify(name)}, FILES = ${JSON.stringify(files)}
addEventListener('install', (e) => e.waitUntil(caches.open(NAME).then((c) => c.addAll(FILES)).then(() => skipWaiting())))
addEventListener('activate', (e) => e.waitUntil(caches.keys().then((all) => Promise.all(all.filter((n) => n.startsWith('vk-') && n !== NAME).map((n) => caches.delete(n)))).then(() => clients.claim())))
addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return
  if (e.request.mode === 'navigate') e.respondWith(fetch(e.request).catch(() => caches.match('./', { ignoreVary: true })))
  else e.respondWith(caches.match(e.request, { ignoreVary: true }).then((hit) => hit ?? fetch(e.request)))
})
` })
  },
}

export default defineConfig({ plugins: [react(), policy, offline], base: './', worker: { format: 'es' }, build: { target: 'es2022', chunkSizeWarningLimit: 1500 } })
