import { type ComponentRef, type RefObject, useRef, useState } from 'react'

import { ScrollView, TextInput, type TextInputProps, View } from 'react-native'
import { getState, signIn } from './store'
import { Btn, C, T, z } from './ui'
import { login, XtreamError } from './xtream'

type Input = ComponentRef<typeof TextInput>

function Field({ label, inputRef, ...p }: TextInputProps & { label: string; inputRef?: RefObject<Input | null> }) {
  const [f, setF] = useState(false)
  return (
    <View style={{ marginBottom: z(11) }}>
      <T s={14} w={600} c={C.dim} style={{ marginBottom: z(4) }}>{label}</T>
      <TextInput
        {...p}
        ref={inputRef}
        accessibilityLabel={label}
        onFocus={() => setF(true)}
        onBlur={() => setF(false)}
        autoCapitalize="none"
        autoCorrect={false}
        spellCheck={false}
        placeholderTextColor={f ? '#8a6d75' : '#a98e95'}
        cursorColor={C.hot}
        style={{
          fontFamily: 'Figtree_600SemiBold', fontSize: z(17), height: z(44), borderRadius: z(10), paddingHorizontal: z(14), paddingVertical: 0,
          backgroundColor: f ? C.ink : C.up, color: f ? C.dark : C.ink, outlineWidth: 0, borderWidth: z(2), borderColor: f ? C.hot : C.up,
        }}
      />
    </View>
  )
}

export function Login({ onDone }: { onDone?: () => void }) {
  const old = getState().account
  const [server, setServer] = useState(old?.base ?? '')
  const [user, setUser] = useState(old?.user ?? '')
  const [pass, setPass] = useState(old?.pass ?? '')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const u = useRef<Input>(null)
  const p = useRef<Input>(null)

  // En hel länk i serverfältet fyller i alla tre fälten.
  const onServer = (v: string) => {
    setErr('')
    const g = (k: string) => v.match(new RegExp(`[?&]${k}=([^&#\\s]+)`, 'i'))?.[1]
    const a = g('username')
    const b = g('password')
    if (a && b) {
      const d = (s: string) => { try { return decodeURIComponent(s) } catch { return s } }
      setUser(d(a))
      setPass(d(b))
      setServer(v.trim().replace(/^(\w+:\/\/[^/?#]+|[^/?#]+).*$/s, '$1'))
    } else setServer(v)
  }

  const go = async () => {
    if (busy) return
    setBusy(true)
    setErr('')
    try {
      const r = await login(server, user, pass)
      await signIn(r.account)
      onDone?.()
    } catch (e) {
      setErr(e instanceof XtreamError ? e.message : 'Något gick fel. Prova igen.')
      setBusy(false)
    }
  }

  return (
    <ScrollView contentContainerStyle={{ flexGrow: 1, flexDirection: 'row', paddingHorizontal: z(56), paddingTop: z(44), gap: z(56) }} keyboardShouldPersistTaps="handled">
      <View style={{ flex: 1, paddingTop: z(22) }}>
        <T s={38} w={800}>Anslut din IPTV</T>
        <T s={17} c="#ecd6d2" style={{ marginTop: z(10) }}>Skriv in Xtream-uppgifterna från din leverantör.</T>
        <View style={{ marginTop: z(26), backgroundColor: C.up, borderRadius: z(14), padding: z(18), gap: z(12) }}>
          <T s={15} w={700}>Slipp skriva med fjärrkontrollen</T>
          <T s={15} c="#ecd6d2">Öppna fjärrkontrollen i Google TV-appen på mobilen. Markera ett fält här så kan du skriva eller klistra in från mobilen.</T>
          <T s={15} c="#ecd6d2">Har du en lång länk med username och password i? Klistra in hela i Server, så fylls resten i.</T>
        </View>
      </View>
      <View style={{ width: z(400) }}>
        <Field label="Server" value={server} onChangeText={onServer} placeholder="exempel.com:8080" keyboardType="url" returnKeyType="next" submitBehavior="submit" onSubmitEditing={() => u.current?.focus()} autoFocus={false} />
        <Field label="Användarnamn" inputRef={u} value={user} onChangeText={(v) => { setErr(''); setUser(v) }} returnKeyType="next" submitBehavior="submit" onSubmitEditing={() => p.current?.focus()} />
        <Field label="Lösenord" inputRef={p} value={pass} onChangeText={(v) => { setErr(''); setPass(v) }} secureTextEntry={!show} returnKeyType="go" onSubmitEditing={go} />
        <View style={{ flexDirection: 'row', gap: z(10), marginTop: z(4) }}>
          <Btn fid="login" label={busy ? 'Ansluter …' : 'Anslut'} onPress={go} style={{ backgroundColor: '#8b3d4b', minWidth: z(130) }} />
          <Btn fid="show" label={show ? 'Dölj lösenord' : 'Visa lösenord'} onPress={() => setShow(!show)} />
          {onDone && <Btn fid="cancel" label="Avbryt" onPress={onDone} />}
        </View>
        {!!err && <T s={16} w={600} c="#ffb3a6" accessibilityRole="alert" style={{ marginTop: z(14) }}>{err}</T>}
      </View>
    </ScrollView>
  )
}
