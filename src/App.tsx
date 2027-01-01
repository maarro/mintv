import { useFonts } from 'expo-font'
import { Figtree_400Regular } from '@expo-google-fonts/figtree/400Regular'
import { Figtree_600SemiBold } from '@expo-google-fonts/figtree/600SemiBold'
import { Figtree_700Bold } from '@expo-google-fonts/figtree/700Bold'
import { Figtree_800ExtraBold } from '@expo-google-fonts/figtree/800ExtraBold'
import { useEffect, useState } from 'react'
import { BackHandler, View } from 'react-native'
import { Login } from './Login'
import { Player } from './Player'
import { Channels, Guide, Home, Settings } from './screens'
import { load, useNow, useStore, useToast } from './store'
import { Btn, C, Group, hm, T, z } from './ui'
import type { Channel } from './xtream'

const TABS = [['hem', 'Hem'], ['kanaler', 'Kanaler'], ['tabla', 'Tablå'], ['val', 'Mina val']] as const

function Clock() {
  return <T s={18} w={600} style={{ marginLeft: 'auto' }}>{hm(useNow())}</T>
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

export default function App() {
  const [fonts, fontErr] = useFonts({ Figtree_400Regular, Figtree_600SemiBold, Figtree_700Bold, Figtree_800ExtraBold })
  const { ready, account } = useStore()
  const [tab, setTab] = useState<string>('hem')
  const [playing, setPlaying] = useState<{ c: Channel; from: Channel[] } | null>(null)
  const [edit, setEdit] = useState(false)
  useEffect(() => void load(), [])

  useEffect(() => {
    if (playing) return // spelaren sköter Tillbaka själv
    const s = BackHandler.addEventListener('hardwareBackPress', () => {
      if (edit) return setEdit(false), true
      if (account && tab !== 'hem') return setTab('hem'), true
      return false
    })
    return () => s.remove()
  }, [playing, edit, tab, account])

  const play = (c: Channel, from: Channel[]) => setPlaying({ c, from })
  let body = null
  if (!ready || !(fonts || fontErr)) body = null
  else if (!account || edit) body = <Login onDone={edit ? () => setEdit(false) : undefined} />
  else if (playing) body = <Player start={playing.c} from={playing.from} onClose={() => setPlaying(null)} />
  else
    body = (
      <>
        <Group style={{ flexDirection: 'row', alignItems: 'center', gap: z(6), paddingHorizontal: z(40), paddingTop: z(22), paddingBottom: z(12) }}>
          {TABS.map(([id, name]) => <Btn key={id} fid={`flik:${id}`} label={name} active={tab === id} onPress={() => setTab(id)} style={tab === id ? undefined : { backgroundColor: 'transparent' }} />)}
          <Clock />
        </Group>
        <View style={{ flex: 1 }}>
          {tab === 'hem' ? <Home play={play} goto={setTab} /> : tab === 'kanaler' ? <Channels play={play} /> : tab === 'tabla' ? <Guide play={play} goto={setTab} /> : <Settings edit={() => setEdit(true)} />}
        </View>
      </>
    )
  return <View style={{ flex: 1, backgroundColor: C.bg }}>{body}<Toast /></View>
}
