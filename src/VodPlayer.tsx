import { useEvent, useEventListener } from 'expo'
import { LinearGradient } from 'expo-linear-gradient'
import { useVideoPlayer, VideoView } from 'expo-video'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, BackHandler, Pressable, StyleSheet, View } from 'react-native'
import { useKeys } from './Player'
import { getState, saveProgress } from './store'
import { Btn, C, Group, T, z } from './ui'
import { type Clip, clipUrl } from './xtream'

const clock = (s: number) => {
  const t = Math.max(0, Math.floor(s))
  const p = (n: number) => String(n).padStart(2, '0')
  return t >= 3600 ? `${Math.floor(t / 3600)}:${p(Math.floor(t / 60) % 60)}:${p(t % 60)}` : `${Math.floor(t / 60)}:${p(t % 60)}`
}

/** Film och avsnitt. Fortsätter där man var och går vidare till nästa avsnitt. */
export function VodPlayer({ start, queue, fromStart, onClose }: { start: Clip; queue: Clip[]; fromStart?: boolean; onClose: () => void }) {
  const [clip, setClip] = useState(start)
  const [menu, setMenu] = useState(true)
  const [pos, setPos] = useState(0)
  const [failed, setFailed] = useState(false)
  const [poke, setPoke] = useState(0)
  const i = queue.findIndex((c) => c.key === clip.key)
  const next = i >= 0 ? queue[i + 1] : undefined
  const resume = useRef(0)
  const ready = useRef(false)
  const now = useRef({ clip, next, pos: 0, dur: 0 })
  now.current.clip = clip
  now.current.next = next

  const where = (c: Clip, zero = false) => {
    const p = getState().progress[c.key]
    return zero || !p || p.done ? 0 : Math.max(0, p.pos - 5)
  }
  const src = (c: Clip) => ({ uri: clipUrl(getState().account!, c), metadata: { title: c.of.name } })
  const player = useVideoPlayer(src(start), (v) => {
    resume.current = where(start, fromStart)
    v.timeUpdateEventInterval = 1
    v.play()
  })
  const { status } = useEvent(player, 'statusChange', { status: player.status })
  const { isPlaying } = useEvent(player, 'playingChange', { isPlaying: player.playing })

  const save = useCallback(() => {
    const n = now.current
    saveProgress(n.clip, n.pos, n.dur, n.next)
  }, [])
  const load = (c: Clip, zero = false) => {
    resume.current = where(c, zero)
    ready.current = false
    now.current.pos = 0
    setFailed(false)
    setPos(0)
    setClip(c)
    player.replaceAsync(src(c)).then(() => player.play(), () => {})
  }

  useEffect(() => {
    if (status === 'readyToPlay' && !ready.current) {
      ready.current = true
      if (resume.current > 5) player.currentTime = resume.current
    }
    if (status === 'error') { setFailed(true); setMenu(true) }
  }, [status])
  useEventListener(player, 'timeUpdate', ({ currentTime }) => {
    if (!ready.current) return
    setPos(currentTime)
    now.current.pos = currentTime
    now.current.dur = player.duration
    if (Math.floor(currentTime) % 15 === 0) save()
  })
  useEventListener(player, 'playToEnd', () => {
    const n = now.current
    n.pos = n.dur
    save()
    if (n.next) load(n.next)
    else onClose()
  })
  useEffect(() => () => save(), [])

  useEffect(() => {
    if (!menu || !isPlaying) return
    const t = setTimeout(() => setMenu(false), 5000)
    return () => clearTimeout(t)
  }, [menu, isPlaying, poke])

  const seek = (d: number) => {
    player.seekBy(d)
    setPos((p) => Math.max(0, Math.min(player.duration || p, p + d)))
    setPoke((x) => x + 1)
  }
  const toggle = () => {
    if (player.playing) { player.pause(); setMenu(true); save() } else player.play()
  }
  useKeys((k) => {
    setPoke((x) => x + 1)
    if (k === 'playPause' || k === 'play' || k === 'pause') toggle()
    else if (k === 'rewind') seek(-30)
    else if (k === 'fastForward') seek(30)
    else if (!menu && k === 'left') { seek(-10); setMenu(true) }
    else if (!menu && k === 'right') { seek(10); setMenu(true) }
    else if (!menu && (k === 'up' || k === 'down')) setMenu(true)
  })
  useEffect(() => {
    const s = BackHandler.addEventListener('hardwareBackPress', () => {
      if (menu && isPlaying && !failed) setMenu(false)
      else onClose()
      return true
    })
    return () => s.remove()
  }, [menu, isPlaying, failed, onClose])

  // Ett tryck går vidare till nästa spår, sist till "av".
  const subs = menu ? player.availableSubtitleTracks : []
  const auds = menu ? player.availableAudioTracks : []
  const nextSub = () => {
    const n = subs.findIndex((t) => t.id === player.subtitleTrack?.id) + 1
    player.subtitleTrack = subs[n] ?? null
    setPoke((x) => x + 1)
  }
  const nextAud = () => {
    player.audioTrack = auds[(auds.findIndex((t) => t.id === player.audioTrack?.id) + 1) % auds.length]
    setPoke((x) => x + 1)
  }
  const dur = player.duration || 0
  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="contain" nativeControls={false} />
      {!menu && <Pressable testID="bild" {...{ hasTVPreferredFocus: true }} style={StyleSheet.absoluteFill} onPress={toggle} accessibilityLabel="Pausa" />}
      {status === 'loading' && !failed && <View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}><ActivityIndicator size="large" color={C.ink} /></View>}
      {menu && (
        <LinearGradient colors={['#00000000', '#000000e6']} locations={[0, 0.55]} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: z(40), paddingBottom: z(28), paddingTop: z(90) }}>
          <T s={30} w={800} numberOfLines={1}>{failed ? 'Det går inte att spela just nu' : clip.num ? clip.of.name : clip.title}</T>
          <T s={15} w={600} c="#e6dfe1" numberOfLines={1}>{failed ? 'Filen kan saknas hos leverantören, eller så är kontot redan igång på en annan skärm.' : clip.num ? `S${clip.season} A${clip.num} · ${clip.title}` : clip.sub}</T>
          {!failed && (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: z(14), marginTop: z(12) }}>
              <T s={14} w={600}>{clock(pos)}</T>
              <View style={{ flex: 1, height: z(6), borderRadius: z(6), backgroundColor: '#ffffff50', overflow: 'hidden' }}><View style={{ width: `${dur ? Math.min(100, (pos / dur) * 100) : 0}%`, height: '100%', backgroundColor: C.hot }} /></View>
              <T s={14} w={600}>{dur ? `-${clock(dur - pos)}` : ''}</T>
            </View>
          )}
          <Group style={{ flexDirection: 'row', gap: z(9), marginTop: z(14), flexWrap: 'wrap' }}>
            {failed ? <Btn first fid="p:igen" label="Försök igen" onPress={() => load(clip)} /> : <Btn first fid="p:paus" label={isPlaying ? 'Pausa' : 'Spela'} onPress={toggle} style={{ minWidth: z(96) }} />}
            {!failed && <Btn fid="p:bak" label="−10 s" onPress={() => seek(-10)} />}
            {!failed && <Btn fid="p:fram" label="+30 s" onPress={() => seek(30)} />}
            {next && <Btn fid="p:nasta" label="Nästa avsnitt" onPress={() => { save(); load(next) }} />}
            {subs.length > 0 && <Btn fid="p:text" label={`Text: ${player.subtitleTrack ? player.subtitleTrack.label || player.subtitleTrack.language : 'av'}`} onPress={nextSub} />}
            {auds.length > 1 && <Btn fid="p:ljud" label={`Ljud: ${player.audioTrack?.label || player.audioTrack?.language || '1'}`} onPress={nextAud} />}
            <Btn fid="p:tillbaka" label="Tillbaka" onPress={onClose} />
          </Group>
        </LinearGradient>
      )}
    </View>
  )
}
