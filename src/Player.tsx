import { useEvent } from 'expo'
import { useVideoPlayer, VideoView, type VideoSource } from 'expo-video'
import { useCallback, useEffect, useRef, useState } from 'react'
import * as RN from 'react-native'
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native'
import { getState, toggleLike, useEpg, useNow, useStore, watched } from './store'
import { Bar, Btn, C, Heart, hm, nextIn, nowIn, T, z } from './ui'
import { type Channel, type Format, liveUrl } from './xtream'

type Key = { eventType: string; eventKeyAction?: number }
const useRaw: (f: (e: Key) => void) => void = RN.Platform.OS === 'web' ? () => {} : (RN as any).useTVEventHandler
/** Ett anrop per knapptryck. Vissa enheter skickar både ner och upp för samma tryck. */
export function useKeys(f: (k: string) => void) {
  const down = useRef<Record<string, number>>({})
  useRaw((e) => {
    if (e.eventKeyAction === 0) down.current[e.eventType] = Date.now()
    else if (e.eventKeyAction === 1 && Date.now() - (down.current[e.eventType] ?? 0) < 1500) return
    f(e.eventType)
  })
}

const source = (c: Channel, f: Format): VideoSource => ({
  uri: liveUrl(getState().account!, c.id, f),
  contentType: f === 'm3u8' ? 'hls' : 'progressive',
  metadata: { title: c.name },
})

export function Player({ start, from, onClose }: { start: Channel; from: Channel[]; onClose: () => void }) {
  const { liked, format } = useStore()
  const [c, setC] = useState(start)
  const [fmt, setFmt] = useState<Format>(format)
  const [menu, setMenu] = useState(true)
  const [failed, setFailed] = useState(false)
  const [poke, setPoke] = useState(0)
  const now = useNow()
  const list = useEpg(c.id)
  const p = nowIn(list, now)
  const n = nextIn(list, now)

  const player = useVideoPlayer(source(start, format), (v) => {
    v.bufferOptions = { preferredForwardBufferDuration: 15, minBufferForPlayback: 1.5 }
    v.play()
  })
  const { status } = useEvent(player, 'statusChange', { status: player.status })

  const first = useRef(true)
  const load = useCallback((ch: Channel, f: Format) => {
    setFailed(false)
    setFmt(f)
    player.replaceAsync(source(ch, f)).then(() => player.play(), () => {})
  }, [player])

  useEffect(() => {
    if (first.current) first.current = false
    else load(c, format)
    const t = setTimeout(() => watched(c), 5000)
    return () => clearTimeout(t)
  }, [c])

  // Går kanalen inte att spela provas det andra formatet en gång innan felet visas.
  useEffect(() => {
    if (status !== 'error') return
    if (fmt === format) load(c, format === 'ts' ? 'm3u8' : 'ts')
    else { setFailed(true); setMenu(true) }
  }, [status])

  // Menyn göms efter en stund när bilden är igång.
  useEffect(() => {
    if (!menu || status !== 'readyToPlay') return
    const t = setTimeout(() => setMenu(false), 6000)
    return () => clearTimeout(t)
  }, [menu, status, poke, c])

  const ring = liked.length ? liked : from
  const zap = (d: 1 | -1) => {
    if (ring.length < 2 && ring[0]?.id === c.id) return
    const i = ring.findIndex((x) => x.id === c.id)
    setC(ring[i < 0 ? (d > 0 ? 0 : ring.length - 1) : (i + d + ring.length) % ring.length])
    setPoke((x) => x + 1)
  }

  useKeys((k) => {
    setPoke((x) => x + 1)
    if (k === 'channelUp') zap(1)
    else if (k === 'channelDown') zap(-1)
    else if (!menu && k === 'up') { zap(1); setMenu(true) }
    else if (!menu && k === 'down') { zap(-1); setMenu(true) }
    else if (!menu && (k === 'left' || k === 'right')) setMenu(true)
  })

  useEffect(() => {
    const s = RN.BackHandler.addEventListener('hardwareBackPress', () => {
      if (menu && !failed && status === 'readyToPlay') setMenu(false)
      else onClose()
      return true
    })
    return () => s.remove()
  }, [menu, failed, status, onClose])

  const isLiked = liked.some((x) => x.id === c.id)
  const like = () => toggleLike(c)
  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="contain" nativeControls={false} />
      {!menu && <Pressable testID="bild" {...{ hasTVPreferredFocus: true }} style={StyleSheet.absoluteFill} onPress={() => setMenu(true)} onLongPress={like} delayLongPress={500} accessibilityLabel="Visa meny" />}
      {status === 'loading' && !failed && <View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}><ActivityIndicator size="large" color={C.ink} /></View>}
      {menu && (
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: z(40), paddingBottom: z(28), paddingTop: z(24), backgroundColor: '#0e0c0ee8' }}>
          <View style={{ flexDirection: 'row', gap: z(8) }}><T s={16} w={600}>{c.name}</T><Heart id={c.id} s={16} /></View>
          <T s={30} w={800} numberOfLines={1}>{failed ? 'Kanalen går inte att spela just nu' : (p?.title ?? 'Direkt')}</T>
          {failed ? (
            <T s={15} c="#ddd6d8" style={{ marginTop: z(4) }}>Den kan ligga nere, eller så är kontot redan igång på en annan skärm.</T>
          ) : (
            <>
              <Bar p={p} now={now} style={{ marginTop: z(8), height: z(5) }} />
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: z(30), marginTop: z(5) }}>
                <T s={14}>{p ? `${hm(p.start)}–${hm(p.end)}` : ''}</T>
                <T s={14} numberOfLines={1} style={{ flexShrink: 1 }}>{n ? `Härnäst ${hm(n.start)}: ${n.title}` : ''}</T>
              </View>
            </>
          )}
          <View style={{ flexDirection: 'row', gap: z(10), marginTop: z(14) }}>
            {failed && <Btn first fid="p:igen" label="Försök igen" onPress={() => load(c, format)} />}
            <Btn first={!failed} fid="p:nasta" label="Nästa kanal" onPress={() => zap(1)} onLongPress={like} />
            <Btn fid="p:forra" label="Föregående kanal" onPress={() => zap(-1)} onLongPress={like} />
            <Btn fid="p:gilla" label={isLiked ? 'Sluta gilla' : 'Gilla'} onPress={like} />
            <Btn fid="p:tillbaka" label="Tillbaka" onPress={onClose} />
          </View>
        </View>
      )}
    </View>
  )
}
