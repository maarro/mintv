import AsyncStorage from '@react-native-async-storage/async-storage'
import * as SecureStore from 'expo-secure-store'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { Platform } from 'react-native'
import { type Account, type Channel, type Format, type Program, epg } from './xtream'

type State = { ready: boolean; account: Account | null; liked: Channel[]; recent: Channel[]; format: Format }

let state: State = { ready: false, account: null, liked: [], recent: [], format: 'ts' }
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
  const { liked, recent, format } = state
  AsyncStorage.setItem(PREFS, JSON.stringify({ liked, recent, format })).catch(() => {})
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
      if (j.format === 'm3u8') next.format = 'm3u8'
    }
  } catch {}
  set(next)
}

export async function signIn(account: Account) {
  const old = state.account
  await secret.set(JSON.stringify(account))
  cache.clear()
  set({ account })
  // Kanalernas nummer gäller bara på samma server.
  if (old && old.base !== account.base) {
    set({ liked: [], recent: [] })
    savePrefs()
  }
}

export async function signOut() {
  await secret.del().catch(() => {})
  await AsyncStorage.removeItem(PREFS).catch(() => {})
  cache.clear()
  set({ account: null, liked: [], recent: [] })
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
