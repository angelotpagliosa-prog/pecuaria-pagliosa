// PecuárIA — Service Worker (Fase 4, etapa 1+2)
// Guarda o "esqueleto" do app (página e arquivos) para o sistema ABRIR sem internet.
// NUNCA intercepta chamadas ao Supabase (outra origem): dados vão sempre pela rede;
// sem rede, as telas usam a última cópia salva no aparelho (cache do useTable).
const CACHE = 'pecuaria-shell-v8'
const CORE = ['/', '/index.html', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/icon-512.png', '/icons/apple-touch-icon.png', '/logo-cabanha.png', '/logo-angelo.png']

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE)
    await c.addAll(CORE)
    // Guarda TAMBEM o JS/CSS que o index.html referencia — sem eles a pagina
    // guardada nao abre offline (foi o que faltou no primeiro teste do Angelo).
    try {
      const html = await (await fetch('/index.html')).text()
      const assets = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map(m => m[1])
      if (assets.length) await c.addAll([...new Set(assets)])
    } catch (_) { /* sem rede na instalacao: o runtime cache cobre no proximo acesso */ }
    await self.skipWaiting()
  })())
})

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  )
})

self.addEventListener('fetch', e => {
  const req = e.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return // Supabase e fontes externas: só rede

  if (req.mode === 'navigate') {
    // Página: rede primeiro (pega versões novas); sem rede, usa a cópia guardada
    e.respondWith(
      fetch(req)
        .then(res => {
          const copy = res.clone()
          caches.open(CACHE).then(c => c.put('/index.html', copy))
          return res
        })
        .catch(() => caches.match('/index.html'))
    )
    return
  }

  // Arquivos do próprio app (JS/CSS/imagens com nome versionado): cache primeiro
  e.respondWith(
    caches.match(req).then(hit =>
      hit ||
      fetch(req).then(res => {
        if (res && res.status === 200) {
          const copy = res.clone()
          caches.open(CACHE).then(c => c.put(req, copy))
        }
        return res
      })
    )
  )
})
