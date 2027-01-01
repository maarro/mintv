import AsyncStorage from '@react-native-async-storage/async-storage'
import * as SecureStore from 'expo-secure-store'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { Platform } from 'react-native'
import { landOf } from './land'
import { type Account, type Channel, type Format, type Clip, type Program, type Title, epg } from './xtream'

type State = { ready: boolean; account: Account | null; liked: Channel[]; recent: Channel[]; format: Format
  /** Titlar i Min lista */ mylist: Title[]
  /** Hur långt man har kommit, per film eller avsnitt */ progress: Record<string, Progress>
  /** Kategorier som visas på Hem / är dolda. Nyckel: 'm:12', 's:4' eller 'l:7' */ pins: string[]
  hide: Record<string, boolean>
  /** Länder man har valt att dölja (true) eller visa (false) */ lands: Record<string, boolean>
}
export type Progress = { clip: Clip; pos: number; dur: number; at: number; done?: boolean }

let state: State = { ready: false, account: null, liked: [], recent: [], format: 'ts', mylist: [], progress: {}, pins: [], hide: {}, lands: {} }
const subs = new Set<() => void>()
const sub = (f: () => void) => (subs.add(f), () => void subs.delete(f))
const set = (p: Partial<State>) => {
  state = { ...state, ...p }
  subs.forEach((f) => f())
}
export const useStore = () => useSyncExternalStore(sub, () => state, () => state)
export const getState = () => state

// Inloggningen ligger krypterad på enheten (Android Keystore / Keychain). Webbläget är bara för utveckling.
const web = Platform.OS === 'web'
const ACC = 'mintv.account'
const secret = {
  get: () => (web ? AsyncStorage.getItem(ACC) : SecureStore.getItemAsync(ACC)),
  set: (v: string) => (web ? AsyncStorage.setItem(ACC, v) : SecureStore.setItemAsync(ACC, v)),
  del: () => (web ? AsyncStorage.removeItem(ACC) : SecureStore.deleteItemAsync(ACC)),
}

const PREFS = 'mintv.prefs'
const savePrefs = () => {
  const { liked, recent, format, mylist, progress, pins, hide, lands } = state
  AsyncStorage.setItem(PREFS, JSON.stringify({ liked, recent, format, mylist, progress, pins, hide, lands })).catch(() => {})
}

export async function load() {
  const [a, p] = await Promise.all([secret.get().catch(() => null), AsyncStorage.getItem(PREFS).catch(() => null)])
  const next: Partial<State> = { ready: true }
  try {
    if (a) next.account = JSON.parse(a)
    if (p) {
      const j = JSON.parse(p)
      if (Array.isArray(j.liked)) next.liked = j.liked
      if (Array.isArray(j.recent)) next.recent = j.recent
      if (Array.isArray(j.mylist)) next.mylist = j.mylist
      if (Array.isArray(j.pins)) next.pins = j.pins
      if (j.progress && typeof j.progress === 'object') next.progress = j.progress
      if (j.hide && typeof j.hide === 'object') next.hide = j.hide
      if (j.lands && typeof j.lands === 'object') next.lands = j.lands
      if (j.format === 'm3u8') next.format = 'm3u8'
    }
  } catch {}
  set(next)
}

const empty = { liked: [], recent: [], mylist: [], progress: {}, pins: [], hide: {}, lands: {} }
export async function signIn(account: Account) {
  const old = state.account
  await secret.set(JSON.stringify(account))
  cache.clear()
  set({ account })
  // Kanalernas nummer gäller bara på samma server.
  if (old && old.base !== account.base) {
    set({ ...empty })
    savePrefs()
  }
}

export async function signOut() {
  await secret.del().catch(() => {})
  await AsyncStorage.removeItem(PREFS).catch(() => {})
  cache.clear()
  set({ account: null, ...empty })
}

export const isLiked = (id: number) => state.liked.some((c) => c.id === id)
export function toggleLike(c: Channel) {
  const on = !isLiked(c.id)
  set({ liked: on ? [...state.liked, c] : state.liked.filter((x) => x.id !== c.id) })
  savePrefs()
  toast(on ? `${c.name} ligger nu bland dina kanaler` : `${c.name} är inte längre gillad`)
}
export function moveLiked(id: number, d: -1 | 1) {
  const l = [...state.liked]
  const i = l.findIndex((c) => c.id === id)
  if (i < 0 || !l[i + d]) return
  ;[l[i], l[i + d]] = [l[i + d], l[i]]
  set({ liked: l })
  savePrefs()
}
export function watched(c: Channel) {
  set({ recent: [c, ...state.recent.filter((x) => x.id !== c.id)].slice(0, 12) })
  savePrefs()
}
export function setFormat(format: Format) {
  set({ format })
  savePrefs()
}

export const inList = (t: Title) => state.mylist.some((x) => x.k === t.k && x.id === t.id)
export function toggleList(t: Title) {
  const on = !inList(t)
  set({ mylist: on ? [t, ...state.mylist] : state.mylist.filter((x) => x.k !== t.k || x.id !== t.id) })
  savePrefs()
  toast(on ? `${t.name} ligger nu i Min lista` : `${t.name} är borttagen från Min lista`)
}

/** Sparar var man är. Är det bara eftertexter kvar räknas den som sedd, och nästa avsnitt står på tur. */
export function saveProgress(clip: Clip, pos: number, dur: number, next?: Clip) {
  if (!(dur > 0) || pos < 15) return
  const done = pos / dur > 0.95
  const progress = { ...state.progress, [clip.key]: { clip, pos, dur, at: Date.now(), done } }
  if (done && next && !progress[next.key]) progress[next.key] = { clip: next, pos: 0, dur: next.secs || 1, at: Date.now() + 1 }
  const keys = Object.keys(progress)
  if (keys.length > 400) keys.sort((a, b) => progress[a].at - progress[b].at).slice(0, 50).forEach((k) => delete progress[k])
  set({ progress })
  savePrefs()
}
export function forget(clip: Clip) {
  set({ progress: Object.fromEntries(Object.entries(state.progress).filter(([, p]) => p.clip.of.k !== clip.of.k || p.clip.of.id !== clip.of.id)) })
  savePrefs()
  toast(`${clip.of.name} är borttagen från Fortsätt titta`)
}
/** Det senaste man såg i varje film eller serie, om det inte är klart. */
export function continueList(s: State): Progress[] {
  const seen = new Set<string>()
  return Object.values(s.progress)
    .sort((a, b) => b.at - a.at)
    .filter((p) => {
      const k = p.clip.of.k + p.clip.of.id
      if (seen.has(k)) return false
      seen.add(k)
      return !p.done
    })
    .slice(0, 20)
}

// Vuxenkategorier är dolda från början. Allt går att ändra i Mina val.
const ADULT = /xxx|adult|vuxen|porn|18\s*\+|\+\s*18|erotic|erotik/i
// Arabiska är dolt tills man väljer något annat.
export const landHidden = (s: State, land: string | null | undefined) => !!land && (s.lands[land] ?? land === 'ar')
/** Eget val för kategorin går först, sedan land och vuxeninnehåll. */
export const isHidden = (s: State, key: string, name: string) => s.hide[key] ?? (ADULT.test(name) || landHidden(s, landOf(name)))
/** Tar bort enskilda titlar och kanaler från dolda länder, utom i kategorier man uttryckligen visar. */
export const shownOnly = <I extends { land?: string | null; cat?: string }>(s: State, k: string, l: I[]) =>
  l.filter((i) => !landHidden(s, i.land) || s.hide[`${k}:${i.cat}`] === false)
/** Döljer eller visar länder. Tidigare val för ländernas kategorier nollas, så att valet slår igenom överallt. */
export function setLands(ids: string[], hidden: boolean, keys: string[]) {
  const drop = new Set(keys)
  set({
    lands: { ...state.lands, ...Object.fromEntries(ids.map((i) => [i, hidden])) },
    hide: Object.fromEntries(Object.entries(state.hide).filter(([k]) => !drop.has(k))),
    pins: hidden ? state.pins.filter((p) => !drop.has(p)) : state.pins,
  })
  savePrefs()
}
export function toggleHide(key: string, name: string) {
  const h = !isHidden(state, key, name)
  set({ hide: { ...state.hide, [key]: h }, pins: h ? state.pins.filter((p) => p !== key) : state.pins })
  savePrefs()
}
export function togglePin(key: string) {
  set({ pins: state.pins.includes(key) ? state.pins.filter((p) => p !== key) : [...state.pins, key], hide: { ...state.hide, [key]: false } })
  savePrefs()
}

// ---------- meddelanden ----------
let msg = ''
let timer: ReturnType<typeof setTimeout>
const msgSubs = new Set<() => void>()
export function toast(m: string) {
  msg = m
  msgSubs.forEach((f) => f())
  clearTimeout(timer)
  timer = setTimeout(() => {
    msg = ''
    msgSubs.forEach((f) => f())
  }, 2600)
}
export const useToast = () =>
  useSyncExternalStore((f) => (msgSubs.add(f), () => void msgSubs.delete(f)), () => msg, () => msg)

// ---------- EPG: hämtas för kanaler som syns, högst tre åt gången ----------
const cache = new Map<number, { list: Program[]; until: number }>()
let running = 0
const queue: (() => void)[] = []
const slot = async <R,>(f: () => Promise<R>) => {
  if (running >= 3) await new Promise<void>((r) => queue.push(r))
  running++
  try {
    return await f()
  } finally {
    running--
    queue.shift()?.()
  }
}

/** undefined = laddar, tom lista = ingen programinformation. */
export function useEpg(id: number | undefined): Program[] | undefined {
  const [, tick] = useState(0)
  useEffect(() => {
    if (id == null) return
    let alive = true
    const run = async () => {
      const a = state.account
      const c = cache.get(id)
      if (!a || (c && c.until > Date.now())) return
      await slot(async () => {
        if (!alive) return
        let list: Program[] = []
        let ttl = 10 * 60e3
        try {
          list = await epg(a, id)
          ttl = 30 * 60e3
        } catch {
          ttl = 2 * 60e3
        }
        if (state.account === a) cache.set(id, { list: list.length ? list : (cache.get(id)?.list ?? []), until: Date.now() + ttl })
      })
      if (alive) tick((n) => n + 1)
    }
    // Väntar lite så att snabb bläddring inte hämtar allt som rusar förbi.
    const t = setTimeout(run, 250)
    const i = setInterval(run, 60e3)
    return () => {
      alive = false
      clearTimeout(t)
      clearInterval(i)
    }
  }, [id])
  return id == null ? undefined : cache.get(id)?.list
}

/** Klockan just nu, uppdateras var 20:e sekund. */
export function useNow() {
  const [n, setN] = useState(Date.now())
  useEffect(() => {
    const t = setInterval(() => setN(Date.now()), 20e3)
    return () => clearInterval(t)
  }, [])
  return n
}
