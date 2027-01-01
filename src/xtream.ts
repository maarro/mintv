// Allt som pratar med Xtream-servern. Inga andra filer känner till API:et.

import { landOf } from './land'

export type Account = { base: string; user: string; pass: string }
export type Info = { status: string; expires: number | null; maxConnections: number | null; active: number | null }
export type Category = { id: string; name: string }
export type Channel = { id: number; name: string; logo: string | null; cat?: string; land?: string | null }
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
      cat: String(c.category_id ?? ''),
      land: landOf(String(c.name ?? '').trim(), true),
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

// ---------- film och serier ----------
export type Kind = 'm' | 's'
export type Title = {
  k: Kind; id: number; name: string; year: string; img: string | null; back: string | null
  rating: number | null; plot: string; genre: string; added: number; ext: string; cat: string; land?: string | null
}
/** Något som går att spela: en film eller ett avsnitt. */
export type Clip = {
  key: string; id: number; ext: string; title: string; sub: string; img: string | null
  of: Title; season?: number; num?: number; plot?: string; secs?: number | null
}
export type Details = { title: Title; cast: string; director: string; secs: number | null; seasons: { n: number; eps: Clip[] }[] }

const url = (v: unknown) => {
  const s = Array.isArray(v) ? v.find((x) => /^https?:\/\//.test(String(x))) : v
  return typeof s === 'string' && /^https?:\/\//.test(s) ? s : null
}
const YEAR = /[([]\s*((?:19|20)\d\d)\s*[)\]]/
/** "SE| Filmens namn (2024) [4K]" blir "Filmens namn". */
export function neat(v: unknown) {
  const raw = String(v ?? '').trim()
  const s = raw
    .replace(/^[\s|┃[(]*[A-Z0-9]{2,5}(?:[-/ ][A-Z]{2,5})?[\])]*\s*(?:[|┃:]|\s[-–]\s)\s*/, '')
    .replace(YEAR, ' ')
    .replace(/[[(]\s*(?:4k|uhd|fhd|hd|hevc|multi[^\])]*|sub[^\])]*|[a-z]{2,3})\s*[\])]/gi, ' ')
    .replace(/\s+-\s*$/, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
  return s || raw || 'Utan titel'
}
const year = (...v: unknown[]) => {
  for (const x of v) {
    const m = String(x ?? '').match(/(?:19|20)\d\d/)
    if (m) return m[0]
  }
  return ''
}
const rate = (v: unknown) => {
  const n = num(v)
  return n && n > 0 && n <= 10 ? n : null
}

const toTitle = (k: Kind, j: any): Title => ({
  k,
  id: Number(k === 'm' ? j.stream_id : j.series_id),
  name: neat(j.name ?? j.title),
  year: year(j.year, j.releaseDate, j.release_date, String(j.name ?? '').match(YEAR)?.[1]),
  img: url(k === 'm' ? j.stream_icon : j.cover),
  back: url(j.backdrop_path),
  rating: rate(j.rating),
  plot: String(j.plot ?? '').trim(),
  genre: String(j.genre ?? '').trim(),
  added: num(k === 'm' ? j.added : j.last_modified) ?? 0,
  ext: String(j.container_extension || 'mp4'),
  cat: String(j.category_id ?? ''),
  land: landOf(String(j.name ?? j.title ?? '').trim(), true),
})

export async function titleCategories(a: Account, k: Kind): Promise<Category[]> {
  return list(await getJson(api(a, `&action=get_${k === 'm' ? 'vod' : 'series'}_categories`), 30000)).map((c) => ({
    id: String(c.category_id),
    name: String(c.category_name ?? 'Utan namn').trim(),
  }))
}

/** Filmer eller serier i en kategori, nyast först. Utan kategori hämtas alla. */
export async function titles(a: Account, k: Kind, category?: string): Promise<Title[]> {
  const q = category ? `&category_id=${encodeURIComponent(category)}` : ''
  const j = await getJson(api(a, `&action=${k === 'm' ? 'get_vod_streams' : 'get_series'}${q}`), 90000)
  return list(j).map((x) => toTitle(k, x)).filter((t) => Number.isFinite(t.id)).sort((x, y) => y.added - x.added)
}

export async function details(a: Account, t: Title): Promise<Details> {
  const j = await getJson(api(a, t.k === 'm' ? `&action=get_vod_info&vod_id=${t.id}` : `&action=get_series_info&series_id=${t.id}`), 30000)
  const i = (Array.isArray(j?.info) ? j.info[0] : j?.info) ?? {}
  const title: Title = {
    ...t,
    year: t.year || year(i.releasedate, i.releaseDate, i.release_date),
    back: url(i.backdrop_path) ?? t.back,
    img: t.img ?? url(i.movie_image) ?? url(i.cover_big) ?? url(i.cover),
    plot: String(i.plot || i.description || t.plot || '').trim(),
    genre: String(i.genre || t.genre || '').trim(),
    rating: t.rating ?? rate(i.rating),
    ext: String(j?.movie_data?.container_extension || t.ext),
  }
  const seasons = Object.entries<any>(j?.episodes ?? {})
    .map(([n, e]) => {
      const eps = list(e).map((x, idx): Clip => {
        const nr = num(x.episode_num) ?? idx + 1
        const s = num(x.season) ?? num(n) ?? 1
        // Titeln upprepar ofta serienamnet: "Serien - S01E02 - Namnet"
        const name = String(x.title ?? '').replace(/^.*?S\d+\s*E\d+\s*[-–:.]?\s*/i, '').trim()
        return {
          key: `e:${x.id}`, id: Number(x.id), ext: String(x.container_extension || 'mp4'), title: name || `Avsnitt ${nr}`,
          sub: `${title.name} · S${s} A${nr}`, img: url(x.info?.movie_image) ?? title.back, of: title, season: s, num: nr,
          plot: String(x.info?.plot ?? '').trim(), secs: num(x.info?.duration_secs),
        }
      })
      return { n: eps[0]?.season ?? (Number(n) || 1), eps: eps.sort((x, y) => x.num! - y.num!) }
    })
    .filter((s) => s.eps.length)
    .sort((x, y) => x.n - y.n)
  return { title, cast: String(i.cast || i.actors || '').trim(), director: String(i.director || '').trim(), secs: num(i.duration_secs), seasons }
}

export const movieClip = (t: Title): Clip => ({ key: `m:${t.id}`, id: t.id, ext: t.ext, title: t.name, sub: t.year, img: t.back ?? t.img, of: t })
export const clipUrl = (a: Account, c: Clip) =>
  `${a.base}/${c.key[0] === 'm' ? 'movie' : 'series'}/${encodeURIComponent(a.user)}/${encodeURIComponent(a.pass)}/${c.id}.${c.ext}`
