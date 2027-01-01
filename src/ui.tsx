import { Image } from 'expo-image'
import * as React from 'react'
import { useRef, useState } from 'react'
import * as RN from 'react-native'
import { type PressableProps, type StyleProp, StyleSheet, Text, type TextProps, type ViewProps, type ViewStyle, View, Pressable } from 'react-native'
import { useStore } from './store'
import type { Channel, Program } from './xtream'

// Designen är ritad på 960 x 540. Google TV är 960 bred, Apple TV 1920.
const S = RN.Dimensions.get('window').width / 960
export const z = (n: number) => Math.round(n * S * 2) / 2
export const C = { bg: '#0e0c0e', up: '#262326', hi: '#4b2c34', ink: '#ffffff', dark: '#171417', dim: '#b9b0b4', hot: '#ff6f5b' }

const fam = { 400: 'Figtree_400Regular', 600: 'Figtree_600SemiBold', 700: 'Figtree_700Bold', 800: 'Figtree_800ExtraBold' }
export function T({ s = 15, w = 400, c = C.ink, style, ...p }: TextProps & { s?: number; w?: keyof typeof fam; c?: string }) {
  return <Text {...p} style={[{ fontFamily: fam[w], fontSize: z(s), lineHeight: z(s * (s > 24 ? 1.12 : 1.35)), color: c }, style]} />
}

/** Håller ihop en grupp så att fokus hittar tillbaka till senast valda sak. Finns bara på TV. */
const Guide: React.ComponentType<any> | undefined = RN.Platform.OS === 'web' ? undefined : (RN as any).TVFocusGuideView
export const Group = (p: ViewProps) => (Guide ? <Guide autoFocus {...p} /> : <View {...p} />)

// Kommer ihåg vad som var markerat så att det är markerat igen när man kommer tillbaka från en kanal.
let last = ''
export const lastFocus = () => last
export const setLast = (v: string) => void (last = v)
const refs = new Map<string, any>()
export const refOf = (id: string) => refs.get(id) ?? null
let current = ''
let holder: (() => void) | null = null
/** Anropas när TV:n säger att OK hålls nere. */
export const longSelect = () => holder?.()
/** Flyttar markeringen. En vy som precis visats igen hinner inte alltid med, så det provas några gånger. */
export const focusOn = (id: string, tries = 10) => {
  const r = refs.get(id)
  if (!id || current === id) return
  if (r) (r.requestTVFocus ?? r.focus)?.call(r)
  if (tries) setTimeout(() => focusOn(id, tries - 1), 80)
}

type ItemProps = Omit<PressableProps, 'style' | 'children'> & {
  fid?: string
  first?: boolean
  style?: StyleProp<ViewStyle>
  on?: StyleProp<ViewStyle>
  grow?: number
  children: React.ReactNode | ((f: boolean) => React.ReactNode)
}
export function Item({ fid, first, style, on, grow = 1, children, onFocus, onBlur, onPress, onLongPress, ...p }: ItemProps) {
  const held = useRef(0)
  // Knappen kan upprepas medan den hålls nere, och kommer ibland bara som TV-händelse. Räkna allt som en gång.
  const long = (e?: any) => {
    const t = Date.now()
    if (t - held.current > 1200) onLongPress?.(e)
    held.current = t
  }
  const longNow = useRef(long)
  longNow.current = long
  const [f, setF] = useState(false)
  const [prefer] = useState(first || (!!fid && fid === last)) // bara när den dyker upp, annars hoppar fokus
  const mine = useRef<any>(null)
  return (
    <Pressable
      {...p}
      ref={(r: any) => {
        if (!fid) return
        if (r) refs.set(fid, (mine.current = r))
        else if (refs.get(fid) === mine.current) refs.delete(fid)
      }}
      {...(prefer ? { hasTVPreferredFocus: true } : null)}
      testID={fid}
      delayLongPress={500}
      onPress={(e) => {
        if (onLongPress && Date.now() - held.current < 1200) return // släppet efter ett långtryck
        onPress?.(e)
      }}
      onLongPress={onLongPress && long}
      onFocus={(e) => {
        if (fid && !/^(p|flik):/.test(fid)) last = fid
        if (fid) current = fid
        holder = onLongPress ? () => longNow.current() : null
        setF(true)
        onFocus?.(e)
      }}
      onBlur={(e) => {
        if (fid && current === fid) current = ''
        setF(false)
        onBlur?.(e)
      }}
      style={[{ outlineWidth: 0 } as ViewStyle, style, f && { transform: [{ scale: grow }] }, f && on]}>
      {typeof children === 'function' ? children(f) : children}
    </Pressable>
  )
}

export function Btn({ label, active, ...p }: Omit<ItemProps, 'children'> & { label: string; active?: boolean }) {
  return (
    <Item {...p} style={[st.btn, active && { backgroundColor: '#ffffff40' }, p.style]} on={{ backgroundColor: C.ink }}>
      {(f) => <T s={15} w={700} c={f ? C.dark : C.ink} numberOfLines={1}>{label}</T>}
    </Item>
  )
}

export const hm = (t: number) => {
  const d = new Date(t)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}
export const nowIn = (l: Program[] | undefined, t: number) => l?.find((p) => p.start <= t && p.end > t)
export const nextIn = (l: Program[] | undefined, t: number) => l?.find((p) => p.start > t)

export function Bar({ p, now, style }: { p?: Program; now: number; style?: StyleProp<ViewStyle> }) {
  if (!p) return null
  return (
    <View style={[st.bar, style]}>
      <View style={{ width: `${Math.min(100, ((now - p.start) / (p.end - p.start)) * 100)}%`, height: '100%', backgroundColor: C.hot }} />
    </View>
  )
}

const tones = ['#7d3a4c', '#3b6157', '#35606e', '#5d4579', '#7a5330', '#475a86']
export const tone = (id: number) => tones[id % tones.length]

export function Logo({ c, style, size = 20 }: { c: Channel; style?: StyleProp<ViewStyle>; size?: number }) {
  const [bad, setBad] = useState(false)
  return (
    <View style={[{ backgroundColor: tone(c.id), alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }, style]}>
      {c.logo && !bad ? (
        <Image source={c.logo} onError={() => setBad(true)} contentFit="contain" recyclingKey={String(c.id)} style={{ width: '72%', height: '66%' }} />
      ) : (
        <T s={size} w={800} numberOfLines={2} style={{ textAlign: 'center', paddingHorizontal: z(6) }}>{size < 16 ? c.name.slice(0, 2).toUpperCase() : c.name}</T>
      )}
    </View>
  )
}

export function Heart({ id, s = 15, c = C.hot }: { id: number; s?: number; c?: string }) {
  const { liked } = useStore()
  return liked.some((x) => x.id === id) ? <T s={s} c={c} accessibilityLabel="Gillad">♥</T> : null
}

const st = StyleSheet.create({
  btn: { backgroundColor: '#ffffff26', borderRadius: z(22), paddingVertical: z(8), paddingHorizontal: z(19), alignItems: 'center' },
  bar: { height: z(4), borderRadius: z(4), backgroundColor: '#ffffff50', overflow: 'hidden' },
})
