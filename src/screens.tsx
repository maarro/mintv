import { useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, FlatList, ScrollView, TextInput, View } from 'react-native'
import { landName, landOf, landOrder } from './land'
import { isHidden, landHidden, moveLiked, setFormat, setLands, shownOnly, toggleHide, togglePin, signOut, toast, toggleLike, useEpg, useNow, useStore } from './store'
import { Bar, Btn, C, Group, Heart, hm, Item, lastFocus, Logo, nowIn, T, z } from './ui'
import * as X from './xtream'
import type { Category, Channel, Info, Program } from './xtream'

export type Play = (c: Channel, from: Channel[]) => void
const Center = ({ children }: { children: React.ReactNode }) => (
  <View style={{ flex: 1, alignItems: 'flex-start', justifyContent: 'center', gap: z(14), maxWidth: z(520) }}>{children}</View>
)
const text = (e: unknown) => (e instanceof X.XtreamError ? e.message : 'Något gick fel. Prova igen.')

// ---------- Hem ----------
export function Card({ c, row, first, list, play }: { c: Channel; row: string; first?: boolean; list: Channel[]; play: Play }) {
  const now = useNow()
  const l = useEpg(c.id)
  const p = nowIn(l, now)
  return (
    <Item fid={`${row}:${c.id}`} first={first} onPress={() => play(c, list)} onLongPress={() => toggleLike(c)} style={{ width: z(204) }}>
      {(f) => (
        <>
          <View style={{ borderRadius: z(12), borderWidth: z(3), borderColor: f ? C.ink : 'transparent', overflow: 'hidden' }}>
            <Logo c={c} size={22} style={{ height: z(112), borderRadius: z(9) }} />
            <View style={{ position: 'absolute', top: z(7), right: z(9) }}><Heart id={c.id} s={17} c="#fff" /></View>
            <Bar p={p} now={now} style={{ position: 'absolute', left: z(10), right: z(10), bottom: z(8) }} />
          </View>
          <T s={15} w={600} numberOfLines={1} style={{ marginTop: z(6), marginLeft: z(3) }}>{p?.title ?? c.name}</T>
          <T s={13} c={C.dim} numberOfLines={1} style={{ marginLeft: z(3) }}>{p ? `Till ${hm(p.end)}` : l ? 'Ingen programinformation' : ' '}</T>
        </>
      )}
    </Item>
  )
}

// ---------- Kanaler ----------
const ROW = 56
function ChannelRow({ c, onPress }: { c: Channel; onPress: () => void }) {
  const now = useNow()
  const p = nowIn(useEpg(c.id), now)
  return (
    <Item fid={`kan:${c.id}`} onPress={onPress} onLongPress={() => toggleLike(c)} on={{ backgroundColor: C.ink }}
      style={{ height: z(ROW - 4), marginBottom: z(4), borderRadius: z(10), flexDirection: 'row', alignItems: 'center', gap: z(14), paddingHorizontal: z(8) }}>
      {(f) => (
        <>
          <Logo c={c} size={13} style={{ width: z(64), height: z(38), borderRadius: z(6) }} />
          <View style={{ flex: 1 }}>
            <T s={16} w={600} c={f ? C.dark : C.ink} numberOfLines={1}>{c.name}</T>
            {p && <T s={13} c={f ? '#74505a' : C.dim} numberOfLines={1}>{hm(p.start)} {p.title}</T>}
          </View>
          <Heart id={c.id} s={18} c={f ? '#c23f2e' : C.hot} />
        </>
      )}
    </Item>
  )
}

// Ligger kvar mellan besök så att listan är framme direkt när man kommer tillbaka.
const mem: { acc: X.Account | null; cats: Category[] | null; byCat: Map<string, Channel[]>; all: Channel[] | null; cat: string; q: string } = {
  acc: null, cats: null, byCat: new Map(), all: null, cat: '', q: '',
}

export function Channels({ play }: { play: Play }) {
  const s = useStore()
  const { account } = s
  if (mem.acc !== account) Object.assign(mem, { acc: account, cats: null, byCat: new Map(), all: null, cat: '', q: '' })
  const [raw, setCats] = useState(mem.cats)
  const cats = useMemo(() => raw?.filter((c) => !isHidden(s, `l:${c.id}`, c.name)) ?? null, [raw, s.hide, s.lands])
  const [want, setCat] = useState(mem.cat)
  const cat = cats?.some((c) => c.id === want) ? want : (cats?.[0]?.id ?? '')
  const [q, setQ] = useState(mem.q)
  const [list, setList] = useState<Channel[] | null>(null)
  const [err, setErr] = useState('')
  const [retry, setRetry] = useState(0)
  const [sf, setSf] = useState(false)
  const wait = useRef<ReturnType<typeof setTimeout>>(undefined)
  const searching = q.trim().length > 1

  useEffect(() => {
    if (raw || !account) return
    let on = true
    X.categories(account).then(
      (c) => {
        if (!on) return
        mem.cats = c
        setCats(c)
      },
      (e) => on && setErr(text(e)),
    )
    return () => void (on = false)
  }, [account, raw, retry])

  useEffect(() => {
    if (!account || (!searching && !cat)) return
    const have = searching ? mem.all : mem.byCat.get(cat)
    if (have) return setList(have)
    let on = true
    setList(null)
    setErr('')
    X.channels(account, searching ? undefined : cat).then(
      (l) => {
        if (searching) mem.all = l
        else mem.byCat.set(cat, l)
        if (on) setList(l)
      },
      (e) => on && setErr(text(e)),
    )
    return () => void (on = false)
  }, [account, cat, searching, retry])

  const shown = useMemo(() => {
    if (!list) return list
    const vis = shownOnly(s, 'l', list)
    if (!searching) return vis
    const w = q.trim().toLowerCase().split(/\s+/)
    const ok = new Set(cats?.map((c) => c.id))
    return vis.filter((c) => (!cats || !c.cat || ok.has(c.cat)) && w.every((x) => c.name.toLowerCase().includes(x))).slice(0, 300)
  }, [list, q, searching, cats, s.lands, s.hide])

  const pick = (id: string, now: boolean) => {
    clearTimeout(wait.current)
    wait.current = setTimeout(() => {
      mem.cat = id
      setCat(id)
      if (mem.q) setQ((mem.q = ''))
    }, now ? 0 : 400)
  }
  useEffect(() => () => clearTimeout(wait.current), [])

  const at = Number(lastFocus().match(/^kan:(\d+)$/)?.[1])
  const start = shown ? Math.max(0, shown.findIndex((c) => c.id === at)) : 0

  return (
    <View style={{ flex: 1, flexDirection: 'row', paddingLeft: z(40), gap: z(24) }}>
      <Group style={{ width: z(250) }}>
        <FlatList
          data={cats ?? []}
          keyExtractor={(c) => c.id}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: z(40) }}
          renderItem={({ item, index }) => (
            <Item fid={`kat:${item.id}`} first={index === 0 && !/^(kat|kan):/.test(lastFocus())} onFocus={() => pick(item.id, false)} onPress={() => pick(item.id, true)}
              on={{ backgroundColor: C.ink }} style={{ borderRadius: z(10), paddingHorizontal: z(14), paddingVertical: z(9), backgroundColor: !searching && item.id === cat ? C.up : 'transparent' }}>
              {(f) => <T s={15} w={600} c={f ? C.dark : C.ink} numberOfLines={1}>{item.name}</T>}
            </Item>
          )}
        />
      </Group>
      <Group style={{ flex: 1, paddingRight: z(40) }}>
        <TextInput
          value={q}
          onChangeText={(v) => setQ((mem.q = v))}
          onFocus={() => setSf(true)}
          onBlur={() => setSf(false)}
          placeholder="Sök bland alla kanaler"
          accessibilityLabel="Sök kanal"
          placeholderTextColor="#a98e95"
          autoCorrect={false}
          returnKeyType="search"
          style={{ height: z(40), flexShrink: 0, borderRadius: z(20), paddingHorizontal: z(18), paddingVertical: 0, marginBottom: z(10), fontFamily: 'Figtree_600SemiBold', fontSize: z(15), backgroundColor: sf ? C.ink : C.up, color: sf ? C.dark : C.ink, outlineWidth: 0 }}
        />
        {err ? (
          <Center>
            <T s={18} w={600}>{err}</T>
            <Btn fid="retry" label="Försök igen" onPress={() => { setErr(''); setRetry((n) => n + 1) }} />
          </Center>
        ) : !shown ? (
          <View style={{ padding: z(40), alignItems: 'flex-start', gap: z(12) }}>
            <ActivityIndicator color={C.hot} size="large" />
            <T c={C.dim}>{searching ? 'Hämtar alla kanaler, det kan ta en stund första gången' : 'Hämtar kanaler'}</T>
          </View>
        ) : !shown.length ? (
          <T s={17} c={C.dim} style={{ padding: z(20) }}>{searching ? `Ingen kanal matchar "${q.trim()}"` : 'Kategorin är tom'}</T>
        ) : (
          <FlatList
            key={searching ? 'sok' : cat}
            data={shown}
            keyExtractor={(c) => String(c.id)}
            getItemLayout={(_, i) => ({ length: z(ROW - 4) + z(4), offset: (z(ROW - 4) + z(4)) * i, index: i })}
            initialScrollIndex={start > 3 ? start - 3 : 0}
            initialNumToRender={10}
            windowSize={5}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingBottom: z(40) }}
            renderItem={({ item }) => <ChannelRow c={item} onPress={() => play(item, shown)} />}
          />
        )}
      </Group>
    </View>
  )
}

// ---------- Tablå ----------
const HOUR = 3600e3
const SPAN = 3 * HOUR
const NAME = 168
function GuideRow({ c, from, now, play, list, first, show }: { c: Channel; from: number; now: number; play: Play; list: Channel[]; first: boolean; show: (c: Channel, p?: Program) => void }) {
  const l = useEpg(c.id)
  const W = 960 - 40 - NAME - 20
  const vis = (l ?? []).filter((p) => p.end > from + 60e3 && p.start < from + SPAN - 60e3)
  const cell = (k: string, left: number, w: number, title: string, sub: string, isNow: boolean, p?: Program) => (
    <Item key={k} fid={`tab:${c.id}:${k}`} first={first && (isNow || !vis.some((x) => x.start <= now && x.end > now))}
      onFocus={() => show(c, p)}
      onPress={() => (isNow || !p ? play(c, list) : toast(p.start > now ? `Börjar ${hm(p.start)}` : 'Programmet har redan sänts'))}
      onLongPress={() => toggleLike(c)}
      on={{ backgroundColor: C.ink }}
      style={{ position: 'absolute', left: z(left), width: z(w - 4), height: z(50), borderRadius: z(8), backgroundColor: isNow ? C.hi : C.up, paddingHorizontal: z(10), justifyContent: 'center', overflow: 'hidden' }}>
      {(f) => (
        <>
          <T s={14} w={600} c={f ? C.dark : C.ink} numberOfLines={1}>{title}</T>
          {w > 50 && <T s={13} c={f ? '#74505a' : C.dim} numberOfLines={1}>{sub}</T>}
        </>
      )}
    </Item>
  )
  return (
    <View style={{ flexDirection: 'row', height: z(55) }}>
      <View style={{ width: z(NAME), height: z(50), flexDirection: 'row', alignItems: 'center', gap: z(9), paddingRight: z(8) }}>
        <Logo c={c} size={13} style={{ width: z(46), height: z(32), borderRadius: z(6) }} />
        <T s={14} w={600} numberOfLines={2} style={{ flex: 1 }}>{c.name}</T>
      </View>
      <View style={{ width: z(W) }}>
        {vis.length
          ? vis.map((p) => {
              const a = Math.max(p.start, from)
              const b = Math.min(p.end, from + SPAN)
              const nu = p.start <= now && p.end > now
              return cell(nu ? 'nu' : String(p.start), ((a - from) / SPAN) * W, ((b - a) / SPAN) * W, p.title, hm(p.start), nu, p)
            })
          : cell('nu', 0, W, l ? 'Ingen programinformation' : 'Hämtar', 'OK för att titta', false)}
      </View>
    </View>
  )
}

export function Guide({ play, goto }: { play: Play; goto: (t: string) => void }) {
  const { liked } = useStore()
  const now = useNow()
  const [page, setPage] = useState(0)
  const [sel, setSel] = useState<{ c: Channel; p?: Program } | null>(null)
  const half = Math.floor(now / (HOUR / 2)) * (HOUR / 2)
  const from = half + page * 2 * HOUR
  const W = 960 - 40 - NAME - 20
  const fresh = !lastFocus().startsWith('tab:')
  const selId = sel?.c.id ?? liked[0]?.id
  const selEpg = useEpg(selId)
  if (!liked.length)
    return (
      <View style={{ flex: 1, paddingHorizontal: z(40) }}>
        <Center>
          <T s={30} w={800}>Tablån visar dina gillade kanaler</T>
          <T s={17} c="#ddd6d8">Gilla en kanal genom att hålla inne OK på den, eller välj Gilla i menyn medan du tittar.</T>
          <Btn first fid="tokan" label="Öppna Kanaler" onPress={() => goto('kanaler')} />
        </Center>
      </View>
    )
  const sc = sel?.c ?? liked[0]
  const s = { c: sc, p: sel?.p ?? nowIn(selEpg, now) }
  return (
    <View style={{ flex: 1, paddingLeft: z(40) }}>
      <View style={{ height: z(104), flexDirection: 'row', paddingRight: z(40), gap: z(20) }}>
        <View style={{ flex: 1 }}>
          <T s={25} w={800} numberOfLines={1}>{s.p?.title ?? s.c.name}</T>
          <T s={14} c={C.dim} numberOfLines={1}>{s.p ? `${s.c.name} · ${hm(s.p.start)}–${hm(s.p.end)}` : 'Direkt'}</T>
          <T s={15} c="#ddd6d8" numberOfLines={2} style={{ marginTop: z(4) }}>{s.p?.desc ?? ''}</T>
        </View>
        <View style={{ flexDirection: 'row', gap: z(8), alignItems: 'flex-start' }}>
          {page > 0 && <Btn fid="nu" label="Nu" onPress={() => setPage(0)} />}
          <Btn fid="senare" label="Senare" onPress={() => setPage(Math.min(5, page + 1))} />
        </View>
      </View>
      <View style={{ height: z(24), marginLeft: z(NAME) }}>
        {[0, 1, 2, 3, 4, 5].map((i) => <T key={i} s={13} c={C.dim} style={{ position: 'absolute', left: z((i / 6) * W) }}>{hm(from + (i * HOUR) / 2)}</T>)}
      </View>
      <ScrollView showsVerticalScrollIndicator={false}>
        {liked.map((c, i) => <GuideRow key={c.id} c={c} from={from} now={now} play={play} list={liked} first={fresh && i === 0} show={(ch, p) => setSel({ c: ch, p })} />)}
        {page === 0 && <View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, width: z(2), backgroundColor: C.hot, left: z(NAME + ((now - from) / SPAN) * W) }} />}
      </ScrollView>
    </View>
  )
}

// ---------- Live ----------
export function Live({ play }: { play: Play }) {
  const { liked } = useStore()
  const [v, setV] = useState(liked.length ? 'tabla' : 'kanaler')
  return (
    <View style={{ flex: 1 }}>
      <Group style={{ flexDirection: 'row', gap: z(8), paddingHorizontal: z(40), paddingBottom: z(12) }}>
        <Btn fid="live:tabla" label="Min tablå" active={v === 'tabla'} onPress={() => setV('tabla')} />
        <Btn fid="live:kanaler" label="Alla kanaler" active={v === 'kanaler'} onPress={() => setV('kanaler')} />
      </Group>
      {v === 'tabla' ? <Guide play={play} goto={setV} /> : <Channels play={play} />}
    </View>
  )
}

// ---------- Mina val ----------
type Groups = { k: string; name: string; list: Category[] }[]
/** Ett land i taget: kanaler, film och serier på en gång. */
function LandPicker({ groups }: { groups: Groups }) {
  const s = useStore()
  const rows = useMemo(() => {
    const m = new Map<string, { keys: string[]; n: Record<string, number> }>()
    for (const { k, list } of groups)
      for (const c of list) {
        const id = landOf(c.name)
        if (!id) continue
        const r = m.get(id) ?? { keys: [], n: {} }
        r.keys.push(`${k}:${c.id}`)
        r.n[k] = (r.n[k] ?? 0) + 1
        m.set(id, r)
      }
    // Arabiska visas alltid, eftersom det är dolt från början.
    if (!m.has('ar')) m.set('ar', { keys: [], n: {} })
    return landOrder.filter((id) => m.has(id)).map((id) => ({ id, ...m.get(id)! }))
  }, [groups.map((g) => g.list.length).join()])
  const all = (hidden: boolean) => setLands(rows.map((r) => r.id), hidden, rows.flatMap((r) => r.keys))
  const what = (n: Record<string, number>) => [n.l && `${n.l} med kanaler`, n.m && `${n.m} med film`, n.s && `${n.s} med serier`].filter(Boolean).join(', ')
  return (
    <Group style={{ flex: 1 }}>
      <View style={{ flexDirection: 'row', gap: z(8), marginBottom: z(8) }}>
        <Btn fid="land:ingen" label="Dölj alla" onPress={() => all(true)} />
        <Btn fid="land:alla" label="Visa alla" onPress={() => all(false)} />
      </View>
      <FlatList data={rows} keyExtractor={(r) => r.id} showsVerticalScrollIndicator={false} initialNumToRender={10} windowSize={5}
        ListFooterComponent={<T s={14} c={C.dim} style={{ paddingVertical: z(14) }}>Kategorier utan land i namnet väljer du under Kategorier.</T>}
        renderItem={({ item: r }) => {
          const off = landHidden(s, r.id)
          return (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: z(12), height: z(52), borderBottomWidth: 1, borderColor: '#ffffff1c' }}>
              <T s={16} w={600} c={off ? '#8b8286' : C.ink} numberOfLines={1}>{landName.get(r.id)}</T>
              <T s={13} c={C.dim} numberOfLines={1} style={{ flex: 1 }}>{what(r.n) && `Kategorier: ${what(r.n)}`}</T>
              <Btn fid={`land:${r.id}`} label={off ? 'Dold' : 'Visas'} active={!off} onPress={() => setLands([r.id], !off, r.keys)} style={{ minWidth: z(84) }} />
            </View>
          )
        }} />
    </Group>
  )
}
function CatPicker({ groups }: { groups: Groups }) {
  const s = useStore()
  const [g, setG] = useState(0)
  const { k, list } = groups[g]
  return (
    <Group style={{ flex: 1 }}>
      <View style={{ flexDirection: 'row', gap: z(8), marginBottom: z(8) }}>{groups.map((x, i) => <Btn key={x.k} fid={`kg:${x.k}`} active={i === g} label={x.name} onPress={() => setG(i)} />)}</View>
      <FlatList key={k} data={list} keyExtractor={(c) => c.id} showsVerticalScrollIndicator={false} initialNumToRender={10} windowSize={5} ListEmptyComponent={<T c={C.dim}>Hämtar kategorier</T>}
        renderItem={({ item: c }) => {
          const key = `${k}:${c.id}`
          const off = isHidden(s, key, c.name)
          return (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: z(8), height: z(50), borderBottomWidth: 1, borderColor: '#ffffff1c' }}>
              <T s={15} w={600} c={off ? '#8b8286' : C.ink} numberOfLines={1} style={{ flex: 1 }}>{c.name}</T>
              {k !== 'l' && <Btn fid={`pin:${key}`} active={s.pins.includes(key)} label={s.pins.includes(key) ? 'På Hem' : 'Lägg på Hem'} onPress={() => togglePin(key)} />}
              <Btn fid={`dolj:${key}`} label={off ? 'Dold' : 'Visas'} active={!off} onPress={() => toggleHide(key, c.name)} style={{ minWidth: z(84) }} />
            </View>
          )
        }} />
    </Group>
  )
}

export function Settings({ edit, groups }: { edit: () => void; groups: Groups }) {
  const [v, setV] = useState<'land' | 'kat' | 'ord'>('land')
  const { liked, account, format } = useStore()
  const [info, setInfo] = useState<Info | null>(null)
  const [err, setErr] = useState('')
  const [sure, setSure] = useState(false)
  useEffect(() => {
    let on = true
    if (account) X.info(account).then((i) => on && setInfo(i), (e) => on && setErr(text(e)))
    return () => void (on = false)
  }, [account])
  const line = (k: string, v: string) => (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: z(12) }}><T c={C.dim}>{k}</T><T w={600} numberOfLines={1} style={{ flexShrink: 1 }}>{v}</T></View>
  )
  return (
    <View style={{ flex: 1, flexDirection: 'row', gap: z(36), paddingHorizontal: z(40) }}>
      <Group style={{ flex: 1.7 }}>
        <View style={{ flexDirection: 'row', gap: z(8), marginBottom: z(12) }}>
          <Btn first fid="v:land" active={v === 'land'} label="Länder" onPress={() => setV('land')} />
          <Btn fid="v:kat" active={v === 'kat'} label="Kategorier" onPress={() => setV('kat')} />
          <Btn fid="v:ord" active={v === 'ord'} label="Kanalordning" onPress={() => setV('ord')} />
        </View>
        {v === 'land' ? <LandPicker groups={groups} /> : v === 'kat' ? <CatPicker groups={groups} /> : (<>
        {!liked.length && <T c={C.dim}>Du har inte gillat någon kanal än.</T>}
        <ScrollView showsVerticalScrollIndicator={false}>
          {liked.map((c, i) => (
            <View key={c.id} style={{ flexDirection: 'row', alignItems: 'center', gap: z(8), height: z(50), borderBottomWidth: 1, borderColor: '#ffffff1c' }}>
              <T s={15} w={600} numberOfLines={1} style={{ flex: 1 }}>{c.name}</T>
              <Btn fid={`upp:${c.id}`} label="Upp" onPress={() => moveLiked(c.id, -1)} />
              <Btn fid={`ner:${c.id}`} label="Ner" onPress={() => moveLiked(c.id, 1)} />
              <Btn fid={`bort:${c.id}`} label="Ta bort" onPress={() => toggleLike(c)} />
            </View>
          ))}
        </ScrollView>
        </>)}
      </Group>
      <Group style={{ flex: 1, gap: z(10) }}>
        <T s={19} w={700}>Konto</T>
        {line('Server', account?.base.replace(/^https?:\/\//, '') ?? '')}
        {line('Status', err || (info ? (info.status === 'Active' ? 'Aktivt' : info.status) : 'Kontrollerar'))}
        {info && line('Gäller till', info.expires ? new Date(info.expires * 1000).toLocaleDateString('sv-SE') : 'Utan slutdatum')}
        {info?.maxConnections != null && line('Skärmar samtidigt', String(info.maxConnections))}
        <View style={{ flexDirection: 'row', gap: z(8), marginTop: z(6), flexWrap: 'wrap' }}>
          <Btn fid="byt" label="Ändra uppgifter" onPress={edit} />
          <Btn fid="ut" label={sure ? 'Tryck igen för att logga ut' : 'Logga ut'} onPress={() => (sure ? signOut() : setSure(true))} onBlur={() => setSure(false)} />
        </View>
        <T s={19} w={700} style={{ marginTop: z(14) }}>Uppspelning</T>
        <T c={C.dim}>Hackar bilden eller startar inte kanaler? Prova det andra formatet.</T>
        <View style={{ flexDirection: 'row', gap: z(8) }}>
          <Btn fid="ts" label="MPEG-TS" active={format === 'ts'} onPress={() => { setFormat('ts'); toast('MPEG-TS används') }} />
          <Btn fid="hls" label="HLS" active={format === 'm3u8'} onPress={() => { setFormat('m3u8'); toast('HLS används') }} />
        </View>
      </Group>
    </View>
  )
}
