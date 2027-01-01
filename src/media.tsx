import { Image } from 'expo-image'
import { LinearGradient } from 'expo-linear-gradient'
import { memo, type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, FlatList, ScrollView, StyleSheet, TextInput, View } from 'react-native'
import { Card, type Play } from './screens'
import { continueList, forget, getState, isHidden, type Progress, shownOnly, toggleList, useStore } from './store'
import { Btn, C, Group, Item, T, tone, z } from './ui'
import * as X from './xtream'
import type { Category, Channel, Clip, Details, Kind, Title } from './xtream'

export type Nav = {
  live: Play
  open: (t: Title) => void
  grid: (k: Kind, c: Category) => void
  clip: (c: Clip, queue: Clip[], fromStart?: boolean) => void
  tab: (id: string) => void
}
const text = (e: unknown) => (e instanceof X.XtreamError ? e.message : 'Något gick fel. Prova igen.')

// ---------- minne: samma lista hämtas bara en gång per start ----------
let owner: X.Account | null = null
const jobs = new Map<string, Promise<any>>()
const done = new Map<string, any>()
function once<R>(key: string, f: (a: X.Account) => Promise<R>): Promise<R> {
  const a = getState().account!
  if (owner !== a) { owner = a; jobs.clear(); done.clear() }
  let j = jobs.get(key)
  if (!j) {
    j = f(a)
    jobs.set(key, j)
    j.then((v) => owner === a && done.set(key, v), () => jobs.delete(key))
  }
  return j
}
/** undefined = laddar */
function useOnce<R>(key: string | null, f: (a: X.Account) => Promise<R>, wait = 0) {
  const get = () => (key && owner === getState().account ? (done.get(key) as R | undefined) : undefined)
  const [, tick] = useState(0)
  const [err, setErr] = useState('')
  const [n, setN] = useState(0)
  useEffect(() => {
    setErr('')
    if (!key || get() !== undefined) return
    let on = true
    const t = setTimeout(() => once(key, f).then(() => on && tick((x) => x + 1), (e) => on && setErr(text(e))), wait)
    return () => { on = false; clearTimeout(t) }
  }, [key, n])
  return { data: get(), err, again: () => setN((x) => x + 1) }
}
const useCats = (k: Kind) => useOnce(`kat:${k}`, (a) => X.titleCategories(a, k))
function useTitles(k: Kind, cat?: string) {
  const s = useStore()
  const r = useOnce(cat ? `lista:${k}:${cat}` : null, (a) => X.titles(a, k, cat))
  const data = useMemo(() => r.data && shownOnly(s, k, r.data), [r.data, s.lands, s.hide, k])
  return { ...r, data }
}
const useDetails = (t: Title | null, wait = 0) => useOnce(t ? `info:${t.k}:${t.id}` : null, (a) => X.details(a, t!), wait)

// ---------- byggstenar ----------
// Bläddringen sköts av TV:ns fokusmotor: markerad sak hamnar alltid på samma plats.
const snapX = { snapToAlignment: 'item', scrollAnimationDuration: 220, scrollAnimationEasing: 'ease-out' } as object
const at = (n: number) => ({ scrollSnapOffset: z(n) }) as object
const GUT = 40
const PW = 118
const PH = 177
const WIDE = Math.round((PH * 16) / 9)

const meta = (t: Title, extra?: string) => [t.year, t.rating ? `★ ${t.rating.toFixed(1)}` : '', t.genre.split(/[,/]/)[0].trim(), extra].filter(Boolean).join('  ·  ')

function Pic({ src, name, id, s = 16 }: { src: string | null; name: string; id: number; s?: number }) {
  const [bad, setBad] = useState(false)
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: tone(id) }]}>
      {src && !bad ? (
        <Image source={src} onError={() => setBad(true)} contentFit="cover" recyclingKey={src} transition={120} style={StyleSheet.absoluteFill} />
      ) : (
        <View style={{ flex: 1, justifyContent: 'flex-end', padding: z(10) }}><T s={s} w={800} numberOfLines={4}>{name}</T></View>
      )}
    </View>
  )
}

/** Affischen växer till en bred bild med fakta när den markeras. */
const Poster = memo(function Poster({ t, row, first, nav, onFocus }: { t: Title; row: string; first?: boolean; nav: Nav; onFocus?: () => void }) {
  const [f, setF] = useState(false)
  const info = useDetails(f ? t : null, 600).data
  const full = info?.title ?? t
  useStore() // hjärtat/listan uppdateras direkt
  return (
    <View {...at(GUT)}>
      <Item fid={`${row}:${t.k}${t.id}`} first={first} onFocus={() => { setF(true); onFocus?.() }} onBlur={() => setF(false)} onPress={() => nav.open(t)} onLongPress={() => toggleList(full)}
        accessibilityLabel={t.name}
        style={{ width: z(f ? WIDE : PW), height: z(PH), borderRadius: z(8), overflow: 'hidden', borderWidth: z(3), borderColor: f ? C.ink : 'transparent' }}>
        <Pic src={f ? (full.back ?? t.img) : t.img} name={f ? '' : t.name} id={t.id} />
        {f && (
          <LinearGradient colors={['#0e0c0e00', '#0e0c0ef2']} locations={[0.25, 0.92]} style={[StyleSheet.absoluteFill, { justifyContent: 'flex-end', padding: z(14) }]}>
            <T s={20} w={800} numberOfLines={2}>{t.name}</T>
            <T s={13} w={600} c="#e6dfe1" numberOfLines={1} style={{ marginTop: z(2) }}>{meta(full)}</T>
          </LinearGradient>
        )}
      </Item>
    </View>
  )
})

const Row = ({ title, h, children }: { title: string; h: number; children: ReactNode }) => (
  <View {...at(8)} style={{ height: z(h) }}>
    <T s={18} w={700} numberOfLines={1} style={{ marginLeft: z(GUT), marginBottom: z(8) }}>{title}</T>
    <Group>{children}</Group>
  </View>
)
/** Med `step` växer den markerade saken. När grannen krymper flyttas allt, så läget räknas om från platsen i raden. */
function Strip<I>({ data, id, render, gap = 10, step }: { data: I[]; id: (i: I) => string; render: (i: I, n: number, onFocus?: () => void) => React.ReactElement; gap?: number; step?: number }) {
  const list = useRef<FlatList<I>>(null)
  const go = (n: number) => step ? () => requestAnimationFrame(() => list.current?.scrollToOffset({ offset: n * (z(step) + z(gap)), animated: true })) : undefined
  return (
    <FlatList ref={list} horizontal data={data} keyExtractor={id} renderItem={({ item, index }) => render(item, index, go(index))} showsHorizontalScrollIndicator={false} {...snapX}
      initialNumToRender={9} windowSize={5} maxToRenderPerBatch={8} contentContainerStyle={{ paddingLeft: z(GUT), paddingRight: z(600), gap: z(gap) }} />
  )
}
const ROW_H = PH + 56

type More = { more: Category }
function CatRow({ k, c, nav, first }: { k: Kind; c: Category; nav: Nav; first?: boolean }) {
  const { data, err, again } = useTitles(k, c.id)
  const items = useMemo<(Title | More)[]>(() => (data ? [...data.slice(0, 40), ...(data.length > 40 ? [{ more: c }] : [])] : []), [data, c])
  const row = `${k}${c.id}`
  return (
    <Row title={c.name} h={ROW_H}>
      {data ? (
        data.length ? (
          <Strip step={PW} data={items} id={(i) => ('more' in i ? 'mer' : String(i.id))}
            render={(i, n, go) => 'more' in i ? (
              <View {...at(GUT)}>
                <Item fid={`${row}:mer`} onFocus={go} onPress={() => nav.grid(k, c)} on={{ backgroundColor: C.ink }} style={{ width: z(PW), height: z(PH), borderRadius: z(8), backgroundColor: C.up, justifyContent: 'center', padding: z(14) }}>
                  {(f) => <T s={17} w={700} c={f ? C.dark : C.ink}>Visa alla {data.length}</T>}
                </Item>
              </View>
            ) : <Poster t={i} row={row} first={first && n === 0} nav={nav} onFocus={go} />} />
        ) : <T c={C.dim} style={{ marginLeft: z(GUT) }}>Kategorin är tom</T>
      ) : err ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: z(14), marginLeft: z(GUT) }}><T c={C.dim}>{err}</T><Btn fid={`${row}:igen`} label="Försök igen" onPress={again} /></View>
      ) : (
        <View style={{ flexDirection: 'row', gap: z(10), marginLeft: z(GUT) }}>{[0, 1, 2, 3, 4, 5, 6].map((i) => <View key={i} style={{ width: z(PW), height: z(PH), borderRadius: z(8), backgroundColor: '#1a181a' }} />)}</View>
      )}
    </Row>
  )
}

/** Fortsätt titta: bred bild med hur långt man har kommit. */
function Resume({ p, nav, first }: { p: Progress; nav: Nav; first?: boolean }) {
  const { clip } = p
  return (
    <View {...at(GUT)}>
      <Item fid={`forts:${clip.key}`} first={first} style={{ width: z(216) }} accessibilityLabel={clip.of.name}
        onPress={async () => {
          // Avsnittslistan behövs för att nästa avsnitt ska kunna starta av sig självt.
          const d = clip.of.k === 's' ? await once(`info:s:${clip.of.id}`, (a) => X.details(a, clip.of)).catch(() => null) : null
          nav.clip(clip, d?.seasons.flatMap((s) => s.eps) ?? [clip])
        }}
        onLongPress={() => forget(clip)}>
        {(f) => (
          <>
            <View style={{ height: z(122), borderRadius: z(8), overflow: 'hidden', borderWidth: z(3), borderColor: f ? C.ink : 'transparent' }}>
              <Pic src={clip.img} name={clip.of.name} id={clip.of.id} />
              <View style={{ position: 'absolute', left: z(10), right: z(10), bottom: z(9), height: z(4), borderRadius: z(4), backgroundColor: '#ffffff60', overflow: 'hidden' }}>
                <View style={{ width: `${Math.min(100, (p.pos / p.dur) * 100)}%`, height: '100%', backgroundColor: C.hot }} />
              </View>
            </View>
            <T s={14} w={600} numberOfLines={1} style={{ marginTop: z(5), marginLeft: z(3) }}>{clip.of.name}</T>
            <T s={13} c={C.dim} numberOfLines={1} style={{ marginLeft: z(3) }}>
              {clip.num ? `S${clip.season} A${clip.num} · ` : ''}{p.pos ? `${Math.max(1, Math.round((p.dur - p.pos) / 60))} min kvar` : 'Nästa avsnitt'}
            </T>
          </>
        )}
      </Item>
    </View>
  )
}

/** Den stora bilden överst. */
function Billboard({ t, nav }: { t: Title; nav: Nav }) {
  const info = useDetails(t).data
  const full = info?.title ?? t
  useStore()
  const play = () => {
    if (!info) return nav.open(t)
    const eps = info.seasons.flatMap((s) => s.eps)
    if (t.k === 'm') nav.clip(X.movieClip(full), [])
    else if (eps.length) nav.clip(resumeIn(eps), eps)
    else nav.open(t)
  }
  return (
    <View {...at(0)} style={{ height: z(336), paddingHorizontal: z(GUT), paddingBottom: z(20) }}>
      <View style={{ flex: 1, borderRadius: z(14), overflow: 'hidden', backgroundColor: C.up }}>
        <View style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: full.back ? '78%' : z(212) }}><Pic src={full.back ?? t.img} name="" id={t.id} /></View>
        <LinearGradient start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} colors={['#171417', '#171417', '#17141700']} locations={full.back ? [0, 0.22, 0.72] : [0, 0.75, 0.8]} style={StyleSheet.absoluteFill} />
        <View style={{ flex: 1, justifyContent: 'flex-end', padding: z(26), width: z(480) }}>
          <T s={36} w={800} numberOfLines={2}>{t.name}</T>
          <T s={14} w={600} c="#e6dfe1" numberOfLines={1} style={{ marginTop: z(6) }}>{meta(full)}</T>
          <T s={15} c="#ddd6d8" numberOfLines={3} style={{ marginTop: z(6) }}>{full.plot}</T>
          <Group style={{ flexDirection: 'row', gap: z(10), marginTop: z(14) }}>
            <Btn first fid="stor:spela" label="Spela" onPress={play} />
            <Btn fid="stor:info" label="Mer info" onPress={() => nav.open(t)} />
          </Group>
        </View>
      </View>
    </View>
  )
}

// Hela sidan är en lodrät lista med rader, där raden man står på hamnar överst.
type Line = { key: string; el: React.ReactElement }
const Page = ({ lines }: { lines: Line[] }) => (
  <FlatList data={lines} keyExtractor={(l) => l.key} renderItem={({ item }) => item.el} showsVerticalScrollIndicator={false} {...snapX} initialNumToRender={3} windowSize={5} maxToRenderPerBatch={2}
    contentContainerStyle={{ paddingBottom: z(240), paddingTop: z(4) }} />
)
const Loading = ({ label }: { label: string }) => (
  <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: z(14) }}><ActivityIndicator size="large" color={C.hot} /><T c={C.dim}>{label}</T></View>
)
const Fail = ({ err, again }: { err: string; again: () => void }) => (
  <View style={{ flex: 1, justifyContent: 'center', paddingHorizontal: z(GUT), gap: z(16), alignItems: 'flex-start' }}><T s={20} w={700}>{err}</T><Btn first fid="igen" label="Försök igen" onPress={again} /></View>
)

/** Första titeln som har både bild och handling får den stora platsen. */
const pick = (l?: Title[]) => l?.slice(0, 40).find((t) => t.back && t.plot) ?? l?.find((t) => t.img)

export function Home({ nav }: { nav: Nav }) {
  const s = useStore()
  const m = useCats('m')
  const r = useCats('s')
  const pins = useMemo(() => {
    const all = [...(r.data ?? []).map((c) => ({ k: 's' as Kind, c })), ...(m.data ?? []).map((c) => ({ k: 'm' as Kind, c }))].filter(({ k, c }) => !isHidden(s, `${k}:${c.id}`, c.name))
    const mine = s.pins.map((p) => all.find(({ k, c }) => `${k}:${c.id}` === p)).filter((x) => !!x)
    // Innan man valt själv visas några av varje.
    return mine.length ? mine : [0, 1, 2].flatMap((i) => [all.filter((x) => x.k === 's')[i], all.filter((x) => x.k === 'm')[i]]).filter((x) => !!x)
  }, [m.data, r.data, s.pins, s.hide, s.lands])
  const top = useTitles(pins[0]?.k ?? 'm', pins[0]?.c.id)
  const big = pick(top.data)
  const going = continueList(s)
  if (!(m.data || m.err) || !(r.data || r.err) || (pins[0] && !top.data && !top.err)) return <Loading label="Hämtar film och serier" />
  if (!pins.length && !s.liked.length && !s.recent.length && !going.length)
    return m.err ? <Fail err={m.err} again={() => { m.again(); r.again() }} /> : (
      <View style={{ flex: 1, justifyContent: 'center', paddingHorizontal: z(GUT), gap: z(14), alignItems: 'flex-start' }}>
        <T s={32} w={800}>Välj dina kanaler</T>
        <T s={17} c="#ddd6d8" style={{ maxWidth: z(520) }}>Öppna Live, leta upp det du brukar titta på och håll inne OK för att gilla, eller välj Gilla medan du tittar. Det du gillar hamnar här.</T>
        <Btn first fid="tolive" label="Öppna Live" onPress={() => nav.tab('live')} />
      </View>
    )
  const ch = (title: string, id: string, l: Channel[]) => ({
    key: id,
    el: <Row title={title} h={218}><Strip data={l} id={(c) => String(c.id)} gap={12} render={(c, n) => <View {...at(GUT)}><Card c={c} row={id} first={!big && !going.length && n === 0} list={l} play={nav.live} /></View>} /></Row>,
  })
  const lines: Line[] = []
  if (big) lines.push({ key: 'stor', el: <Billboard t={big} nav={nav} /> })
  if (going.length) lines.push({ key: 'forts', el: <Row title="Fortsätt titta" h={212}><Strip data={going} gap={12} id={(p) => p.clip.key} render={(p, n) => <Resume p={p} nav={nav} first={!big && n === 0} />} /></Row> })
  if (s.liked.length) lines.push(ch('Mina kanaler', 'mina', s.liked))
  if (s.mylist.length) lines.push({ key: 'lista', el: <Row title="Min lista" h={ROW_H}><Strip step={PW} data={s.mylist} id={(t) => t.k + t.id} render={(t, _, go) => <Poster t={t} row="lista" nav={nav} onFocus={go} />} /></Row> })
  for (const { k, c } of pins) lines.push({ key: `${k}:${c.id}`, el: <CatRow k={k} c={c} nav={nav} /> })
  if (s.recent.length) lines.push(ch('Senast sedda kanaler', 'senast', s.recent))
  return <Page lines={lines} />
}

export function Browse({ k, nav }: { k: Kind; nav: Nav }) {
  const s = useStore()
  const cats = useCats(k)
  const shown = useMemo(() => cats.data?.filter((c) => !isHidden(s, `${k}:${c.id}`, c.name)) ?? [], [cats.data, s.hide, s.lands, k])
  const top = useTitles(k, shown[0]?.id)
  const big = pick(top.data)
  if (cats.err) return <Fail err={cats.err} again={cats.again} />
  if (!cats.data || (shown[0] && !top.data && !top.err)) return <Loading label={k === 'm' ? 'Hämtar filmer' : 'Hämtar serier'} />
  if (!shown.length) return <View style={{ flex: 1, justifyContent: 'center', paddingHorizontal: z(GUT) }}><T s={20} w={700}>{k === 'm' ? 'Abonnemanget har inga filmer' : 'Abonnemanget har inga serier'}</T></View>
  return <Page lines={[...(big ? [{ key: 'stor', el: <Billboard t={big} nav={nav} /> }] : []), ...shown.map((c, n) => ({ key: c.id, el: <CatRow k={k} c={c} nav={nav} first={!big && n === 0} /> }))]} />
}

/** Alla titlar i en kategori. */
export function Grid({ k, c, nav }: { k: Kind; c: Category; nav: Nav }) {
  const { data, err, again } = useTitles(k, c.id)
  if (err) return <Fail err={err} again={again} />
  if (!data) return <Loading label="Hämtar" />
  return (
    <View style={{ flex: 1, paddingHorizontal: z(GUT) - z(6), paddingTop: z(28) }}>
      <T s={28} w={800} style={{ marginBottom: z(12), marginLeft: z(6) }}>{c.name}</T>
      <FlatList data={data} numColumns={7} keyExtractor={(t) => String(t.id)} showsVerticalScrollIndicator={false} initialNumToRender={21} windowSize={5} contentContainerStyle={{ paddingBottom: z(40) }}
        renderItem={({ item: t, index }) => (
          <Item fid={`alla:${t.k}${t.id}`} first={index === 0} onPress={() => nav.open(t)} onLongPress={() => toggleList(t)} accessibilityLabel={t.name}
            on={{ borderColor: C.ink }} style={{ width: z(114), height: z(171), margin: z(5), borderRadius: z(8), overflow: 'hidden', borderWidth: z(3), borderColor: 'transparent' }}>
            <Pic src={t.img} name={t.name} id={t.id} />
          </Item>
        )} />
    </View>
  )
}

// ---------- detaljsida ----------
const resumeIn = (eps: Clip[]) => {
  const pr = getState().progress
  const last = eps.filter((e) => pr[e.key]).sort((a, b) => pr[b.key].at - pr[a.key].at)[0]
  if (!last) return eps[0]
  return pr[last.key].done ? (eps[eps.indexOf(last) + 1] ?? eps[0]) : last
}
const mins = (s?: number | null) => (s ? (s >= 3600 ? `${Math.floor(s / 3600)} tim ${Math.round((s % 3600) / 60)} min` : `${Math.round(s / 60)} min`) : '')

export function Detail({ t, nav, close }: { t: Title; nav: Nav; close: () => void }) {
  const s = useStore()
  const { data, err, again } = useDetails(t)
  const d: Details = data ?? { title: t, cast: '', director: '', secs: null, seasons: [] }
  const full = d.title
  const eps = useMemo(() => d.seasons.flatMap((x) => x.eps), [data])
  const next = t.k === 'm' ? X.movieClip(full) : eps.length ? resumeIn(eps) : null
  const pr = next ? s.progress[next.key] : undefined
  const going = pr && !pr.done && pr.pos > 0
  const [sel, setSel] = useState<number | null>(null)
  const season = d.seasons.find((x) => x.n === (sel ?? next?.season)) ?? d.seasons[0]
  const mine = s.mylist.some((x) => x.k === t.k && x.id === t.id)
  const play = (fresh = false) => next && nav.clip(next, eps, fresh)
  return (
    <View style={{ flex: 1 }}>
      <View style={{ position: 'absolute', right: 0, top: 0, width: full.back ? '76%' : z(360), height: z(full.back ? 411 : 540) }}><Pic src={full.back ?? t.img} name="" id={t.id} /></View>
      <LinearGradient start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} colors={[C.bg, C.bg, '#0e0c0e00']} locations={full.back ? [0, 0.24, 0.8] : [0, 0.625, 0.8]} style={StyleSheet.absoluteFill} />
      <LinearGradient colors={['#0e0c0e00', C.bg]} locations={[0.3, 0.76]} style={StyleSheet.absoluteFill} />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: z(t.k === 's' ? 52 : 120), paddingBottom: z(40) }}>
        <View style={{ paddingHorizontal: z(GUT), width: z(600) }}>
          <T s={42} w={800} numberOfLines={2}>{t.name}</T>
          <T s={15} w={600} c="#e6dfe1" style={{ marginTop: z(8) }}>{meta(full, t.k === 'm' ? mins(d.secs) : d.seasons.length ? `${d.seasons.length} ${d.seasons.length > 1 ? 'säsonger' : 'säsong'}` : '')}</T>
          <T s={16} c="#ddd6d8" numberOfLines={4} style={{ marginTop: z(8) }}>{full.plot}</T>
          {!!d.cast && <T s={14} c={C.dim} numberOfLines={1} style={{ marginTop: z(8) }}>Med {d.cast}</T>}
          {!!err && <T s={15} w={600} c="#ffb3a6" style={{ marginTop: z(8) }}>{err}</T>}
        </View>
        <Group style={{ flexDirection: 'row', gap: z(10), marginTop: z(16), paddingHorizontal: z(GUT) }}>
          {err ? <Btn first fid="d:igen" label="Försök igen" onPress={again} /> : (
            <Btn first fid="d:spela" onPress={() => play()} label={!next ? (data ? 'Inga avsnitt' : 'Hämtar …') : `${going ? 'Fortsätt' : 'Spela'}${next.num ? ` S${next.season} A${next.num}` : ''}`} />
          )}
          {going && <Btn fid="d:om" label="Från början" onPress={() => play(true)} />}
          <Btn fid="d:lista" label={mine ? 'Ta bort från Min lista' : 'Min lista'} onPress={() => toggleList(full)} />
          <Btn fid="d:bak" label="Tillbaka" onPress={close} />
        </Group>
        {t.k === 's' && season && (
          <View style={{ marginTop: z(20) }}>
            {d.seasons.length > 1 && (
              <Group style={{ marginBottom: z(10) }}>
                <FlatList horizontal data={d.seasons} keyExtractor={(x) => String(x.n)} showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: z(GUT), gap: z(8) }}
                  renderItem={({ item }) => <Btn fid={`sas:${item.n}`} active={item === season} label={`Säsong ${item.n}`} onPress={() => setSel(item.n)} />} />
              </Group>
            )}
            <Group key={season.n}>
              <Strip data={season.eps} id={(e) => e.key} gap={12} render={(e) => {
                const p = s.progress[e.key]
                return (
                  <View {...at(GUT)}>
                    <Item fid={`avs:${e.key}`} style={{ width: z(204) }} onPress={() => nav.clip(e, eps)}>
                      {(f) => (
                        <>
                          <View style={{ height: z(115), borderRadius: z(8), overflow: 'hidden', borderWidth: z(3), borderColor: f ? C.ink : 'transparent' }}>
                            <Pic src={e.img} name="" id={t.id} />
                            {p && <View style={{ position: 'absolute', left: z(8), right: z(8), bottom: z(8), height: z(4), borderRadius: z(4), backgroundColor: '#ffffff60' }}><View style={{ width: p.done ? '100%' : `${(p.pos / p.dur) * 100}%`, height: '100%', borderRadius: z(4), backgroundColor: C.hot }} /></View>}
                          </View>
                          <T s={14} w={600} numberOfLines={1} style={{ marginTop: z(5), marginLeft: z(3) }}>{e.num}. {e.title}</T>
                          <T s={13} c={C.dim} numberOfLines={1} style={{ marginLeft: z(3) }}>{mins(e.secs) || ' '}</T>
                        </>
                      )}
                    </Item>
                  </View>
                )
              }} />
            </Group>
          </View>
        )}
      </ScrollView>
    </View>
  )
}

// ---------- sök ----------
export function Search({ nav }: { nav: Nav }) {
  const s = useStore()
  const [q, setQ] = useState('')
  const [term, setTerm] = useState('')
  const [f, setF] = useState(false)
  const on = term.length > 1
  useEffect(() => {
    const t = setTimeout(() => setTerm(q.trim().toLowerCase()), 400)
    return () => clearTimeout(t)
  }, [q])
  const kinds = { s: useCats('s').data, m: useCats('m').data, l: useOnce('kat:l', (a) => X.categories(a)).data }
  const ser = useOnce(on ? 'allt:s' : null, (a) => X.titles(a, 's'))
  const mov = useOnce(on ? 'allt:m' : null, (a) => X.titles(a, 'm'))
  const liv = useOnce(on ? 'allt:l' : null, (a) => X.channels(a))
  const hits = <I extends { name: string; cat?: string }>(l: I[] | undefined, k: 's' | 'm' | 'l') => {
    if (!l || !on) return []
    const no = new Set(kinds[k]?.filter((c) => isHidden(s, `${k}:${c.id}`, c.name)).map((c) => c.id))
    const w = term.split(/\s+/)
    return shownOnly(s, k, l).filter((x) => { const n = x.name.toLowerCase(); return w.every((p) => n.includes(p)) && !no.has(x.cat ?? '') })
      .sort((a, b) => Number(b.name.toLowerCase().startsWith(term)) - Number(a.name.toLowerCase().startsWith(term))).slice(0, 40)
  }
  const a = useMemo(() => hits(ser.data, 's'), [ser.data, term, s.hide, s.lands, kinds.s])
  const b = useMemo(() => hits(mov.data, 'm'), [mov.data, term, s.hide, s.lands, kinds.m])
  const c = useMemo(() => hits(liv.data, 'l'), [liv.data, term, s.hide, s.lands, kinds.l])
  const busy = on && [ser, mov, liv].some((x) => !x.data && !x.err)
  const lines: Line[] = []
  if (a.length) lines.push({ key: 's', el: <Row title="Serier" h={ROW_H}><Strip step={PW} key={term} data={a} id={(t) => String(t.id)} render={(t, _, go) => <Poster t={t} row="sok" nav={nav} onFocus={go} />} /></Row> })
  if (b.length) lines.push({ key: 'm', el: <Row title="Filmer" h={ROW_H}><Strip step={PW} key={term} data={b} id={(t) => String(t.id)} render={(t, _, go) => <Poster t={t} row="sok" nav={nav} onFocus={go} />} /></Row> })
  if (c.length) lines.push({ key: 'l', el: <Row title="Kanaler" h={218}><Strip key={term} data={c} gap={12} id={(x) => String(x.id)} render={(x) => <View {...at(GUT)}><Card c={x} row="sokl" list={c} play={nav.live} /></View>} /></Row> })
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: z(GUT), gap: z(16), paddingBottom: z(14) }}>
        <TextInput value={q} onChangeText={setQ} onFocus={() => setF(true)} onBlur={() => setF(false)} placeholder="Sök film, serie eller kanal" accessibilityLabel="Sök" placeholderTextColor={f ? '#7d7478' : '#a39a9e'} autoCorrect={false} returnKeyType="search"
          style={{ flex: 1, height: z(48), borderRadius: z(24), paddingHorizontal: z(22), paddingVertical: 0, fontFamily: 'Figtree_600SemiBold', fontSize: z(18), backgroundColor: f ? C.ink : C.up, color: f ? C.dark : C.ink, outlineWidth: 0 }} />
        {busy && <ActivityIndicator color={C.hot} />}
      </View>
      {lines.length ? <Page lines={lines} /> : (
        <T s={17} c={C.dim} style={{ paddingHorizontal: z(GUT + 6), paddingTop: z(12) }}>{busy ? 'Letar igenom hela utbudet. Första gången kan ta en stund.' : on ? `Inget matchar "${q.trim()}"` : 'Skriv minst två bokstäver. Det går att skriva från mobilen med Google TV-appen.'}</T>
      )}
    </View>
  )
}

// ---------- val av kategorier (används i Mina val) ----------
export const useAllCats = () => {
  const s = useCats('s')
  const m = useCats('m')
  const l = useOnce('kat:l', (a) => X.categories(a))
  return [{ k: 's', name: 'Serier', list: s.data ?? [] }, { k: 'm', name: 'Filmer', list: m.data ?? [] }, { k: 'l', name: 'Kanaler', list: l.data ?? [] }]
}
