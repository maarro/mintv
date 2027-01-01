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
def hold(): sh('input keyevent --longpress 23'); time.sleep(1)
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
keys('D'); shot('rad'); keys('RRR'); shot('fyra-steg', 2.5)
keys('D'); shot('nasta-rad', 2.5); keys('D'); shot('rad-tre', 2.5); keys('UUU', .8); shot('upp-igen')
keys('U'); shot('flikar'); keys('D'); keys('D'); keys('R'); keys('O'); shot('serie', 4)
keys('DD'); keys('RR'); shot('avsnitt'); keys('O'); shot('spelar', 9); shot('meny-dold', 7)
keys('R'); shot('spolat', 1); shot('dold-igen', 7); time.sleep(6); keys('B', 2); shot('tillbaka'); keys('B', 2); shot('tillbaka-hem', 2)
if 'flik' not in (focus() or ''): keys('UUUU', .7)
shot('flik'); keys('B'); keys('RRR'); shot('live-flik'); keys('O'); shot('live', 4)
keys('R'); keys('R'); shot('kanal'); hold(); shot('gillad', .5); keys('D'); hold(); keys('D'); hold(); shot('tre-gillade', .5)
keys('O'); shot('kanal-spelar', 9); shot('kanal-helskarm', 7); keys('U'); shot('zappat', 5); keys('BB', 1.5); shot('fran-kanal', 2)
launch(); keys('B', 2); shot('bakat', 3)
sh('am force-stop se.mintv.app'); time.sleep(1); launch(); shot('omstart', 14); keys('D'); shot('fortsatt', 2)
say(subprocess.run(['adb', 'logcat', '-d', '-s', 'AndroidRuntime:E', 'ReactNativeJS:V', 'ReactNative:E', 'ExoPlayerImplInternal:E'], capture_output=True, text=True).stdout[-6000:])
