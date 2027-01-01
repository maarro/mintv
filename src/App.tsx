import { useFonts } from 'expo-font'
import { Figtree_400Regular } from '@expo-google-fonts/figtree/400Regular'
import { Figtree_600SemiBold } from '@expo-google-fonts/figtree/600SemiBold'
import { Figtree_700Bold } from '@expo-google-fonts/figtree/700Bold'
import { Figtree_800ExtraBold } from '@expo-google-fonts/figtree/800ExtraBold'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { BackHandler, StyleSheet, View } from 'react-native'
import { Login } from './Login'
import { Browse, Detail, Grid, Home, type Nav, Search, useAllCats } from './media'
import { Player, useKeys } from './Player'
import { Live, Settings } from './screens'
import { load, useNow, useStore, useToast } from './store'
import { Btn, C, focusOn, Group, hm, lastFocus, longSelect, refOf, setLast, T, z } from './ui'
import { VodPlayer } from './VodPlayer'
import type { Category, Channel, Clip, Kind, Title } from './xtream'

const TABS = [['sok', 'Sök'], ['hem', 'Hem'], ['serier', 'Serier'], ['filmer', 'Filmer'], ['live', 'Live'], ['val', 'Mina val']] as const

// Det som ligger ovanpå flikarna. Lagren under finns kvar men göms, så att plats och fokus är orörda när man backar.
type Layer =
  | { v: 'titel'; t: Title }
  | { v: 'alla'; k: Kind; c: Category }
  | { v: 'live'; c: Channel; from: Channel[] }
  | { v: 'spela'; c: Clip; queue: Clip[]; fromStart?: boolean }
  | { v: 'konto' }

function Clock() {
  return <T s={17} w={600} style={{ position: 'absolute', right: z(40), top: z(22) }}>{hm(useNow())}</T>
}
function Toast() {
  const m = useToast()
  if (!m) return null
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: z(20), left: 0, right: 0, alignItems: 'center' }}>
      <View style={{ backgroundColor: C.ink, borderRadius: z(24), paddingHorizontal: z(22), paddingVertical: z(10) }}><T s={16} w={600} c={C.dark}>{m}</T></View>
    </View>
  )
}
function MyChoices({ edit }: { edit: () => void }) {
  return <Settings edit={edit} groups={useAllCats()} />
}

/** Flikraden. Pil upp hamnar alltid på fliken man är på. */
function TabBar({ tab, setTab }: { tab: string; setTab: (t: string) => void }) {
  const [to, setTo] = useState<any[]>([])
  useEffect(() => setTo([refOf(`flik:${tab}`)].filter(Boolean)), [tab])
  return (
    <Group {...({ destinations: to } as object)} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: z(4), paddingTop: z(14), paddingBottom: z(12) }}>
      {TABS.map(([id, name]) => <Btn key={id} fid={`flik:${id}`} label={name} active={tab === id} onPress={() => setTab(id)} style={tab === id ? undefined : { backgroundColor: 'transparent' }} />)}
    </Group>
  )
}

export default function App() {
  const [fonts, fontErr] = useFonts({ Figtree_400Regular, Figtree_600SemiBold, Figtree_700Bold, Figtree_800ExtraBold })
  const { ready, account } = useStore()
  const [tab, setTabRaw] = useState<string>('hem')
  const [stack, setStack] = useState<(Layer & { id: number; back: string })[]>([])
  const n = useRef(0)
  useEffect(() => void load(), [])
  useEffect(() => { if (!account) { setStack([]); setTabRaw('hem') } }, [account])

  useKeys(useCallback((k: string) => { if (k === 'longSelect') longSelect() }, []))

  const push = useCallback((l: Layer) => setStack((s) => [...s, { ...l, id: ++n.current, back: lastFocus() }]), [])
  const pop = useCallback(() => setStack((s) => {
    const top = s[s.length - 1]
    if (top) { setLast(top.back); setTimeout(() => focusOn(top.back), 60) }
    return s.slice(0, -1)
  }), [])
  const setTab = useCallback((t: string) => { setLast(''); setTabRaw(t) }, [])
  const nav = useMemo<Nav>(() => ({
    live: (c, from) => push({ v: 'live', c, from }),
    open: (t) => push({ v: 'titel', t }),
    grid: (k, c) => push({ v: 'alla', k, c }),
    clip: (c, queue, fromStart) => push({ v: 'spela', c, queue, fromStart }),
    tab: setTab,
  }), [push, setTab])

  const top = stack[stack.length - 1]
  const playing = top?.v === 'live' || top?.v === 'spela'
  useEffect(() => {
    if (playing) return // spelarna sköter Tillbaka själva
    const s = BackHandler.addEventListener('hardwareBackPress', () => {
      if (stack.length) return pop(), true
      if (account && tab !== 'hem') return setTab('hem'), setTimeout(() => focusOn('flik:hem'), 60), true
      return false
    })
    return () => s.remove()
  }, [playing, stack.length, tab, account, pop, setTab])

  const view = (l: Layer) =>
    l.v === 'titel' ? <Detail t={l.t} nav={nav} close={pop} />
    : l.v === 'alla' ? <Grid k={l.k} c={l.c} nav={nav} />
    : l.v === 'live' ? <Player start={l.c} from={l.from} onClose={pop} />
    : l.v === 'spela' ? <VodPlayer start={l.c} queue={l.queue} fromStart={l.fromStart} onClose={pop} />
    : <Login onDone={pop} />

  let body = null
  if (!ready || !(fonts || fontErr)) body = null
  else if (!account) body = <Login />
  else
    body = (
      <>
        <View style={[{ flex: 1 }, !!top && { display: 'none' }]}>
          <TabBar tab={tab} setTab={setTab} />
          <Clock />
          <View key={account.base + account.user} style={{ flex: 1, overflow: 'hidden' }}>
            {tab === 'sok' ? <Search nav={nav} /> : tab === 'hem' ? <Home nav={nav} /> : tab === 'serier' ? <Browse key="s" k="s" nav={nav} /> : tab === 'filmer' ? <Browse key="m" k="m" nav={nav} /> : tab === 'live' ? <Live play={nav.live} /> : <MyChoices edit={() => push({ v: 'konto' })} />}
          </View>
        </View>
        {stack.map((l) => <View key={l.id} style={[StyleSheet.absoluteFill, { backgroundColor: C.bg }, l !== top && { display: 'none' }]}>{view(l)}</View>)}
      </>
    )
  return <View style={{ flex: 1, backgroundColor: C.bg }}>{body}<Toast /></View>
}
