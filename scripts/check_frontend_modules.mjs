// Validate served imports with a parser, so quoted examples are not treated as imports.
import { createRequire } from 'node:module'

const require = createRequire(
  new URL('../frontend/package.json', import.meta.url),
)
const { init, parse } = require('es-module-lexer')
await init

const base = new URL(process.argv[2] || 'http://127.0.0.1:5173')
const pending = [new URL('/src/main.tsx', base).href]
const visited = new Set()

try {
  while (pending.length) {
    const url = pending.shift()
    if (visited.has(url)) continue
    visited.add(url)
    if (visited.size > 600)
      throw new Error('Module graph unexpectedly exceeded 600 URLs.')
    const response = await fetch(url, { signal: AbortSignal.timeout(20000) })
    if (!response.ok)
      throw new Error(
        `${new URL(url).pathname}: HTTP ${response.status} ${response.statusText}`,
      )
    if (
      !/javascript|ecmascript/.test(response.headers.get('content-type') || '')
    )
      continue
    const [imports] = parse(await response.text())
    const add = (specifier) => {
      if (!specifier.startsWith('/') && !specifier.startsWith('.')) return
      const target = new URL(specifier, url)
      if (target.origin === base.origin) pending.push(target.href)
    }
    for (const entry of imports) if (entry.n) add(entry.n)
  }
  console.log(`Served JavaScript/import URLs: ${visited.size} passed.`)
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
