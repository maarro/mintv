"""Kör appen med fjärrkontroll i en Android TV-emulator och tar skärmbilder."""
import os, re, subprocess, time
os.makedirs('test/ut', exist_ok=True)
LOG = open('test/ut/logg.txt', 'w')
def say(*a):
    print(*a, flush=True); print(*a, file=LOG, flush=True)
def sh(c):
    try: r = subprocess.run(['adb', 'shell', c], capture_output=True, text=True, timeout=40)
    except subprocess.TimeoutExpired: return ''
    if 'no devices' in r.stderr or 'offline' in r.stderr: say('EMULATORN DOG'); os._exit(1)
    return r.stdout
def focus():
    sh('uiautomator dump /sdcard/u.xml')
    x = sh('cat /sdcard/u.xml')
    for n in re.findall(r'<node [^>]*>', x):
        if 'focused="true"' in n:
            return re.search(r'resource-id="([^"]*)"', n)[1] or re.search(r'content-desc="([^"]*)"', n)[1] or re.search(r'text="([^"]*)"', n)[1] or '?'
    return None
K = dict(U=19, D=20, L=21, R=22, O=23, B=4)
def keys(s, w=.5):
    for c in s: sh(f'input keyevent {K[c]}'); time.sleep(w)
def enter(dev, t):
    return sh(f'sendevent {dev} 1 28 1; sendevent {dev} 0 0 0; sleep {t}; sendevent {dev} 1 28 0; sendevent {dev} 0 0 0; echo klar').strip()
def keyboard():  # hittar tangentbordet som verkligen når appen: ett kort tryck ska öppna kanalen
    subprocess.run(['adb', 'root'], capture_output=True); time.sleep(3); subprocess.run(['adb', 'wait-for-device'], timeout=30)
    dev, out = None, []
    for l in sh('getevent -pl').splitlines():
        if l.startswith('add device'): dev = l.split()[-1]
        if 'name:' in l: nm = l.split(':', 1)[1].strip()
        if 'KEY_ENTER' in l: out.append((dev, nm))
    say('  tangentbord:', out)
    for d, nm in out:
        enter(d, .05); time.sleep(5); f = focus(); say('  provar', d, nm, f)
        if 'kan:' not in (f or ''): keys('BB' if (f or '').startswith('p:') else 'B', 2); return d
KB = None
def hold(t=.9):
    say('  håll:', enter(KB, t)); time.sleep(.3)
n = 0
def shot(name, w=1.5):
    global n
    time.sleep(w); n += 1
    with open(f'test/ut/{n:02}-{name}.png', 'wb') as f: f.write(subprocess.run(['adb', 'exec-out', 'screencap', '-p'], capture_output=True).stdout)
    say(f'{n:02} {name:22} fokus={focus()} igång={bool(sh("pidof se.mintv.app").strip())}')
subprocess.run(['adb', 'install', '-r', 'test/app-x86.apk'], check=True)
sh('settings put secure show_ime_with_hard_keyboard 0'); sh('logcat -c')
def launch(): sh('monkey -p se.mintv.app -c android.intent.category.LEANBACK_LAUNCHER 1')
launch(); time.sleep(12); shot('inloggning')
if focus() in (None, '?'): keys('D')
sh("input text '10.0.2.2:8099'"); shot('server-skriven')
sh('input keyevent 66'); shot('efter-nasta')          # Nästa på tangentbordet
sh("input text 'test'"); time.sleep(1); keys('B'); shot('tangentbord-stangt')
keys('D'); shot('ner-med-pil')                        # pil ner när tangentbordet är stängt
sh("input text 'test1'"); time.sleep(1); shot('losenord-skrivet', .3)
sh('input keyevent 66'); shot('hem', 10)
if focus() in ('Server', 'Lösenord', 'Användarnamn'):
    say(open('test/mock.log').read()[-800:]); raise SystemExit('kom inte in')
if os.environ.get('KORT'):
    keys('U'); keys('RRR'); keys('O'); time.sleep(5); keys('R'); keys('D'); keys('D'); shot('kanal'); KB = keyboard(); shot('efter-prov')
    hold(); shot('gillad', .3); keys('D'); hold(); shot('tva', .3); keys('D'); hold(); shot('tre', .3)
    keys('O'); shot('spelar', 8); keys('BB', 2); shot('tillbaka')
    keys('UUUUUU', .6); keys('D'); shot('val'); keys('LL'); keys('O'); shot('tabla', 4); keys('DDR'); shot('tabla-rad', 1); raise SystemExit
keys('D'); shot('rad'); keys('RRR'); shot('tre-hoger', 2); keys('RRRRRR', .15); shot('snabbt-hoger', 2); keys('LL'); shot('tva-vanster', 2)
keys('D'); shot('nasta-rad', 2); keys('D'); shot('rad-tre', 2); keys('UUU', .8); keys('U'); shot('flik-hem')
keys('D'); keys('R'); keys('O'); shot('serie', 4); keys('RO'); shot('min-lista', .6)
keys('DDRR'); shot('avsnitt'); keys('O'); shot('spelar', 18); keys('R'); shot('spolat', .5)
keys('RRRR'); shot('undertext-knapp', .3); keys('O'); shot('undertext', 1); keys('B', 1); shot('tillbaka', 2)
if 'avs' not in (focus() or ''): keys('B', 1); shot('tillbaka2', 2)
keys('B', 1); shot('hem-igen', 2); keys('D'); shot('fortsatt'); keys('D'); shot('min-lista-rad', 2)
keys('UUU', .8); keys('RRR'); shot('live-flik'); keys('O'); shot('live', 5)
keys('D'); keys('R'); shot('kanal')
if 'kan:' not in (focus() or ''): keys('D'); shot('kanal2')
hold(); shot('gillad', .3); keys('D'); hold(); keys('D'); hold(); shot('tre-gillade', .3)
keys('O'); shot('kanal-spelar', 5); shot('kanal-helskarm', 9); keys('U'); shot('zappat', 4); keys('BB', 2); shot('fran-kanal', 2)
keys('UUUUU', .6); shot('live-topp'); keys('D'); keys('LLL'); keys('O'); shot('tabla', 3); keys('DD'); shot('tabla-rad', 1)
launch(); keys('B', 2); shot('bakat', 3)
sh('am force-stop se.mintv.app'); time.sleep(1); launch(); shot('omstart', 14); keys('D'); shot('fortsatt', 2)
say(subprocess.run(['adb', 'logcat', '-d', '-s', 'AndroidRuntime:E', 'ReactNativeJS:V', 'ReactNative:E', 'ExoPlayerImplInternal:E'], capture_output=True, text=True).stdout[-6000:])
