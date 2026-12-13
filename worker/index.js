// Shared night state for every screen. One Durable Object holds the engine JSON
// with a version number; writers must send the version they started from, so the
// same ingredients can never be sold twice.
import { DurableObject } from 'cloudflare:workers'

const MAX_BYTES = 900_000
const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  })

export class Night extends DurableObject {
  async fetch(request) {
    const version = (await this.ctx.storage.get('version')) ?? 0
    if (request.method === 'GET') {
      const state = (await this.ctx.storage.get('state')) ?? null
      return json({ version, state: state ? JSON.parse(state) : null })
    }
    if (request.method !== 'PUT') return json({ error: 'method' }, 405)
    const text = await request.text()
    if (text.length > MAX_BYTES) return json({ error: 'too large' }, 413)
    let body
    try {
      body = JSON.parse(text)
    } catch {
      return json({ error: 'bad json' }, 400)
    }
    const state = body?.state
    if (!state || typeof state !== 'object' || !Array.isArray(state.lots) || !Array.isArray(state.orders) || typeof state.clock !== 'string') {
      return json({ error: 'bad state' }, 400)
    }
    if (body.baseVersion !== version) {
      const current = (await this.ctx.storage.get('state')) ?? null
      return json({ version, state: current ? JSON.parse(current) : null }, 409)
    }
    const next = version + 1
    await this.ctx.storage.put({ version: next, state: JSON.stringify(state) })
    return json({ version: next })
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    if (url.pathname === '/api/state') {
      const stub = env.NIGHT.get(env.NIGHT.idFromName('demo-night'))
      return stub.fetch(request)
    }
    return env.ASSETS.fetch(request)
  },
}
