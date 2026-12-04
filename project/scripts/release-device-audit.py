"""Exercise the exact signed release APK, not an instrumented/debug variant.
Host-side adb is CI tooling; users never need adb. Measurements are emulator
samples, not a physical battery benchmark or proof that no leak exists.
"""
import json,os,re,subprocess,sys,time,xml.etree.ElementTree as ET
from pathlib import Path
baseline,release=sys.argv[1:3]
out=Path('release-device-audit');out.mkdir(exist_ok=True)
pkg='net.nabdhserv.myweather'
def adb(*args,timeout=45):
    return subprocess.check_output(['adb',*args],text=True,timeout=timeout).strip()
def save(name,data): (out/name).write_text(data)
def failed_test_diagnostics(kind,error,trace):
    # Capture evidence before teardown; never turn a failed test into PASS.
    for name,args in [
        ('failure-logcat.txt',('logcat','-d','-t','1500')),
        ('failure-memory.txt',('shell','dumpsys','meminfo',pkg)),
        ('failure-window.txt',('shell','dumpsys','window','windows')),
        ('failure-lastanr.txt',('shell','dumpsys','activity','lastanr')),
    ]:
        try:save(name,adb(*args,timeout=12))
        except Exception as diagnostic_error:save(name,str(diagnostic_error))
    try:(out/'failure-screen.png').write_bytes(subprocess.check_output(['adb','exec-out','screencap','-p'],timeout=12))
    except Exception:pass
    sys.__excepthook__(kind,error,trace)
sys.excepthook=failed_test_diagnostics

def nodes():
    # UiAutomator may report a null accessibility root during the first
    # WebView frame. Never reuse an older dump; retry only within find's
    # existing deadline, and keep failing if the control never appears.
    adb('shell','rm','-f','/sdcard/audit-window.xml')
    try:
        adb('shell','uiautomator','dump','/sdcard/audit-window.xml',timeout=12)
        xml=adb('shell','cat','/sdcard/audit-window.xml')
        root=ET.fromstring(xml)
    except (subprocess.CalledProcessError,subprocess.TimeoutExpired,ET.ParseError) as exc:
        with (out/'uiautomator-transient-errors.txt').open('a') as f:f.write(str(exc)+'\n')
        return iter(())
    save('latest-window.xml',xml)
    return root.iter('node')
def find(label,timeout=30):
    deadline=time.monotonic()+timeout
    while time.monotonic()<deadline:
        candidates=[]
        for n in nodes():
            values=(n.get('text',''),n.get('content-desc',''))
            bounds=list(map(int,re.findall(r'\d+',n.get('bounds',''))))
            if n.get('clickable')!='true' or len(bounds)!=4 or bounds[2]<=bounds[0] or bounds[3]<=bounds[1]:continue
            if label in values:return n
            if any(label in value for value in values):candidates.append(n)
        if candidates:return candidates[0]
        time.sleep(.5)
    raise AssertionError('Visible control not found: '+label)
def tap(label):
    node=find(label);v=list(map(int,re.findall(r'\d+',node.get('bounds',''))));assert len(v)==4
    adb('shell','input','tap',str((v[0]+v[2])//2),str((v[1]+v[3])//2));time.sleep(.4)
def start():
    output=adb('shell','am','start','-W','-n',pkg+'/.MainActivity')
    assert 'Error' not in output,output
    assert adb('shell','pidof',pkg)
    return output
def settings():tap('Settings')
def fahrenheit_selected():
    node=find('Fahrenheit')
    return node.get('checked')=='true' or node.get('selected')=='true'
def snapshot(label):
    save(label+'-meminfo.txt',adb('shell','dumpsys','meminfo',pkg))
    # dumpsys cpuinfo may return an old system-wide sampling window.
    # Capture a fresh two-frame sample of the actual app process as well.
    save(label+'-cpu.txt',adb('shell','dumpsys','cpuinfo'))
    pid=adb('shell','pidof',pkg).split()[0]
    save(label+'-top.txt',adb('shell','top','-b','-n','2','-d','1','-p',pid))
    save(label+'-battery.txt',adb('shell','dumpsys','batterystats',pkg))
def exercise(label):
    for cycle in range(6):
        tap('Home')
        if cycle==0:(out/(label+'-home.png')).write_bytes(subprocess.check_output(['adb','exec-out','screencap','-p'],timeout=12))
        tap('Map');time.sleep(1)
        if cycle==0:
            # A one-second image proves navigation only. Allow the normal
            # bounded forecast/tile requests to settle before visual review.
            time.sleep(30)
            (out/(label+'-map.png')).write_bytes(subprocess.check_output(['adb','exec-out','screencap','-p'],timeout=12))
            save(label+'-map-logcat.txt',adb('logcat','-d','-t','2000'))
        settings()
        adb('shell','input','keyevent','KEYCODE_HOME');time.sleep(1);start();settings()
        save(label+'-cycle-'+str(cycle)+'-meminfo.txt',adb('shell','dumpsys','meminfo',pkg))
# Deterministic language; app follows device language at first launch.
adb('shell','settings','put','system','system_locales','en-US')
adb('logcat','-c')
adb('install',baseline)
save('baseline-launch.txt',start());time.sleep(3)
settings();tap('Fahrenheit');assert fahrenheit_selected(),'baseline preference was not selected'
snapshot('baseline-before')
exercise('baseline')
snapshot('baseline-after')
uid_before=adb('shell','pm','list','packages','-U',pkg)
assert re.search(r'uid:\d+',uid_before),uid_before
adb('shell','am','force-stop',pkg)
save('upgrade-install.txt',adb('install','-r',release))
assert adb('shell','pm','list','packages','-U',pkg)==uid_before, 'app UID changed during update'
save('release-launch.txt',start());time.sleep(3)
settings();assert fahrenheit_selected(),'temperature preference lost during release update'
snapshot('foreground-before')
# The delivered APK must actually render the live astronomical provider,
# rather than merely compiling an unused URL or validating a host-side request.
tap('Home');time.sleep(18)
found_tide=False
width,height=map(int,re.findall(r'(\d+)x(\d+)',adb('shell','wm','size'))[-1])
for step in range(14):
    visible_source=False
    for n in nodes():
        bounds=list(map(int,re.findall(r'\d+',n.get('bounds',''))))
        if ('Astronomical tide · PyFES / EOT20' in (n.get('text',''),n.get('content-desc','')) and
            len(bounds)==4 and bounds[2]>bounds[0] and bounds[3]>bounds[1]):visible_source=True
    if visible_source:
        found_tide=True;break
    adb('shell','input','swipe',str(width//2),str(int(height*.78)),str(width//2),str(int(height*.22)),'450');time.sleep(.5)
assert found_tide,'Live EOT20 source label did not appear in the exact signed APK'
(out/'live-eot20.png').write_bytes(subprocess.check_output(['adb','exec-out','screencap','-p'],timeout=15))
save('live-eot20-window.xml',adb('shell','cat','/sdcard/audit-window.xml'))
settings()
exercise('release')
# Exercise the new numeric AI comparison in the exact signed APK against the
# live provider. It must stay opt-in and cannot be an unused bundled component.
tap('Map');time.sleep(2)
adb('shell','input','tap',str(width//2),str(int(height*.42)))
tap('Compare models · AIFS AI / IFS')
find('AIFS · AI',timeout=35)
(out/'live-aifs-comparison.png').write_bytes(subprocess.check_output(['adb','exec-out','screencap','-p'],timeout=15))
save('live-aifs-window.xml',adb('shell','cat','/sdcard/audit-window.xml'))
settings()
# Permission acceptance and revocation must not crash unrelated screens.
for permission in ['ACCESS_COARSE_LOCATION','ACCESS_FINE_LOCATION']:
    adb('shell','pm','grant',pkg,'android.permission.'+permission)
start();time.sleep(1)
for permission in ['ACCESS_FINE_LOCATION','ACCESS_COARSE_LOCATION']:
    adb('shell','pm','revoke',pkg,'android.permission.'+permission)
start();settings()
# Denial/revocation can kill a process by Android design; relaunch verifies recovery.
adb('shell','svc','wifi','disable');adb('shell','svc','data','disable')
try:
    tap('Home');tap('Map');time.sleep(3);settings()
    adb('shell','am','force-stop',pkg);start();settings()
finally:
    adb('shell','svc','wifi','enable');adb('shell','svc','data','enable')
adb('shell','settings','put','system','accelerometer_rotation','0')
for rotation in ['1','0']:
    adb('shell','settings','put','system','user_rotation',rotation);time.sleep(1)
assert adb('shell','pidof',pkg)
snapshot('foreground-after')
adb('shell','input','keyevent','KEYCODE_HOME');time.sleep(30);snapshot('background-30s')
start();settings();assert fahrenheit_selected(),'preference lost after process/restart cycles'
save('logcat.txt',adb('logcat','-d','-s','AndroidRuntime:E','ActivityManager:E'))
assert 'FATAL EXCEPTION' not in (out/'logcat.txt').read_text()
save('device.txt',adb('shell','getprop','ro.product.model')+'\n'+adb('shell','getprop','ro.build.version.release'))
save('result.json',json.dumps({'status':'PASS','package':pkg,'upgrade':'96 to 97','dataPreserved':'Fahrenheit preference','cycles':6,'liveEot20Visible':True,'liveAifsComparisonVisible':True,'physicalBatteryBenchmark':False,'heapDumpLeakProof':False},indent=2))
print('Exact signed release install/update/lifecycle/offline/permission smoke PASS')
