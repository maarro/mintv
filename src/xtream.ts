// Allt som pratar med Xtream-servern. Inga andra filer känner till API:et.

export type Account = { base: string; user: string; pass: string }
export type Info = { status: string; expires: number | null; maxConnections: number | null; active: number | null }
export type Category = { id: string; name: string }
export type Channel = { id: number; name: string; logo: string | null }
export type Program = { title: string; desc: string; start: number; end: number }
export type Format = 'ts' | 'm3u8'

/** Fel med en text som går att visa direkt för den som sitter i soffan. */
export class XtreamError extends Error {
  constructor(message: string, readonly kind: 'input' | 'network' | 'auth' | 'server') {
    super(message)
  }
}

const safeDecode = (s: string) => {
  try {
    return decodeURIComponent(s.replace(/\+/g, '%20'))
  } catch {
    return s
  }
}

/**
 * Tolkar det som skrivits in. Klarar ren adress, adress utan http, och en hel länk från
 * leverantören (…/get.php?username=…&password=…) inklistrad i serverfältet.
 */
export function parseLogin(server: string, user: string, pass: string) {
  let s = server.replace(/\s/g, '')
  const q = (k: string) => {
    const m = s.match(new RegExp(`[?&]${k}=([^&#]*)`, 'i'))
    return m ? safeDecode(m[1]) : ''
  }
  const u = q('username') || user.trim()
  const p = q('password') || pass.trim()
  const scheme = s.match(/^(https?):\/*/i)?.[1]?.toLowerCase() ?? null
  s = s.replace(/^[a-z]+:\/+/i, '').split(/[/?#]/)[0].toLowerCase()
  if (!s) throw new XtreamError('Fyll i serveradressen.', 'input')
  if (!/^[a-z0-9åäö.-]+(:\d{1,5})?$/.test(s) || (!s.includes('.') && !s.startsWith('localhost')))
    throw new XtreamError('Serveradressen ser inte rätt ut. Den brukar se ut som exempel.com:8080.', 'input')
  if (!u) throw new XtreamError('Fyll i användarnamnet.', 'input')
  if (!p) throw new XtreamError('Fyll i lösenordet.', 'input')
  // Har man själv skrivit https går vi aldrig ner till okrypterat.
  const bases = scheme ? [`${scheme}://${s}`] : [`https://${s}`, `http://${s}`]
  return { bases, user: u, pass: p }
}

async function getJson(url: string, timeout: number): Promise<any> {
  const c = new AbortController()
  const t = setTimeout(() => c.abort(), timeout)
  try {
    let r: Response
    try {
      r = await fetch(url, { signal: c.signal })
    } catch {
      throw new XtreamError(
        c.signal.aborted
          ? 'Servern svarar inte. Kontrollera adressen och porten.'
          : 'Hittar inte servern. Kontrollera adressen, porten och att TV:n har internet.',
        'network',
      )
    }
    if (r.status === 401 || r.status === 403)
      throw new XtreamError('Servern nekar inloggningen. Kontrollera användarnamn och lösenord.', 'auth')
    if (r.status === 404) throw new XtreamError('Hittar ingen Xtream-server på adressen. Kontrollera adressen och porten.', 'server')
    if (!r.ok) throw new XtreamError(`Servern svarade med fel ${r.status}. Prova igen om en stund.`, 'server')
    let text = ''
    try {
      text = await r.text()
    } catch {
      throw new XtreamError('Anslutningen bröts. Prova igen.', 'network')
    }
    try {
      return JSON.parse(text)
    } catch {
      throw new XtreamError('Adressen svarar, men det verkar inte vara en Xtream-server.', 'server')
    }
  } finally {
    clearTimeout(t)
  }
}

const api = (a: Account, extra = '') =>
  `${a.base}/player_api.php?username=${encodeURIComponent(a.user)}&password=${encodeURIComponent(a.pass)}${extra}`

const num = (v: unknown) => (v == null || v === '' || Number.isNaN(Number(v)) ? null : Number(v))
const list = (v: unknown): any[] => (Array.isArray(v) ? v : v && typeof v === 'object' ? Object.values(v) : [])

export async function info(a: Account, timeout = 15000): Promise<Info> {
  const j = await getJson(api(a), timeout)
  const u = j?.user_info
  if (!u) throw new XtreamError('Adressen svarar, men det verkar inte vara en Xtream-server.', 'server')
  if (Number(u.auth) !== 1)
    throw new XtreamError('Fel användarnamn eller lösenord. Stora och små bokstäver spelar roll.', 'auth')
  const i = { status: String(u.status ?? 'Active'), expires: num(u.exp_date), maxConnections: num(u.max_connections), active: num(u.active_cons) }
  if (i.status === 'Expired' || (i.expires && i.expires * 1000 < Date.now())) throw new XtreamError('Abonnemanget har gått ut.', 'auth')
  if (i.status === 'Banned' || i.status === 'Disabled') throw new XtreamError('Kontot är avstängt hos leverantören.', 'auth')
  return i
}

export async function login(server: string, user: string, pass: string): Promise<{ account: Account; info: Info }> {
  const p = parseLogin(server, user, pass)
  let err: unknown
  for (const base of p.bases) {
    const account = { base, user: p.user, pass: p.pass }
    try {
      return { account, info: await info(account, p.bases.length > 1 && base.startsWith('https') ? 6000 : 15000) }
    } catch (e) {
      err = e
      if (e instanceof XtreamError && e.kind === 'auth') throw e
    }
  }
  throw err
}

export async function categories(a: Account): Promise<Category[]> {
  return list(await getJson(api(a, '&action=get_live_categories'), 30000)).map((c) => ({
    id: String(c.category_id),
    name: String(c.category_name ?? 'Utan namn').trim(),
  }))
}

/** Kanalerna i en kategori, eller alla om ingen kategori anges. */
export async function channels(a: Account, category?: string): Promise<Channel[]> {
  const j = await getJson(api(a, `&action=get_live_streams${category ? `&category_id=${encodeURIComponent(category)}` : ''}`), 60000)
  return list(j)
    .filter((c) => num(c.stream_id) != null)
    .map((c) => ({
      id: Number(c.stream_id),
      name: String(c.name ?? 'Namnlös kanal').trim(),
      logo: /^https?:\/\//.test(c.stream_icon ?? '') ? c.stream_icon : null,
    }))
}

/** EPG-texter är base64 med UTF-8 inuti. */
export function decode(v: unknown): string {
  const s = String(v ?? '').trim()
  if (!s) return ''
  if (s.length % 4 || !/^[A-Za-z0-9+/]+=*$/.test(s)) return s
  try {
    const bin = atob(s)
    let hex = ''
    for (let i = 0; i < bin.length; i++) hex += '%' + bin.charCodeAt(i).toString(16).padStart(2, '0')
    return decodeURIComponent(hex).trim()
  } catch {
    return s
  }
}

export async function epg(a: Account, id: number): Promise<Program[]> {
  const j = await getJson(api(a, `&action=get_short_epg&stream_id=${id}&limit=16`), 15000)
  return list(j?.epg_listings)
    .map((e) => ({
      title: decode(e.title) || 'Okänt program',
      desc: decode(e.description),
      start: (num(e.start_timestamp) ?? 0) * 1000,
      end: (num(e.stop_timestamp) ?? num(e.end_timestamp) ?? 0) * 1000,
    }))
    .filter((p) => p.start > 0 && p.end > p.start)
    .sort((x, y) => x.start - y.start)
}

export const liveUrl = (a: Account, id: number, f: Format) =>
  `${a.base}/live/${encodeURIComponent(a.user)}/${encodeURIComponent(a.pass)}/${id}.${f}`
