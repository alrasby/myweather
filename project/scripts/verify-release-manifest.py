"""Inspect aapt's merged production APK manifest, including dependency entries."""
import re,sys
text=open(sys.argv[1]).read()
permissions=set(re.findall(r'android:name[^\n]*?="([^"]+)"', '\n'.join(
    b.split('E: ',1)[0] for b in text.split('E: uses-permission')[1:])))
allowed={'android.permission.INTERNET','android.permission.ACCESS_NETWORK_STATE',
         'android.permission.ACCESS_COARSE_LOCATION','android.permission.ACCESS_FINE_LOCATION',
         'android.permission.FOREGROUND_SERVICE','android.permission.FOREGROUND_SERVICE_LOCATION',
         'android.permission.POST_NOTIFICATIONS',
         'net.nabdhserv.myweather.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION'}
assert permissions and permissions<=allowed,permissions-allowed
assert 'android:usesCleartextTraffic' in text
# aapt booleans encode false as 0x0, true as 0xffffffff.
for flag in ['allowBackup','usesCleartextTraffic']:
    assert re.search('android:'+flag+r'[^\n]*0x0\b',text),flag
components = re.findall(r"E: (receiver|service)[^\n]*\n((?:[^\n]*A: [^\n]*\n)*)", text)
for name, kind in [('WeatherWidget', 'receiver'), ('QiblaWidget', 'receiver'),
                   ('QiblaLiveService', 'service')]:
    matches = [block for component, block in components if component == kind and
               re.search(r'android:name[^\n]*="[^"]*\.' + name + r'"', block)]
    assert len(matches) == 1 and re.search(r'android:exported[^\n]*0x0\b', matches[0]), name
    if name == 'QiblaLiveService':
        assert re.search(r'android:foregroundServiceType[^\n]*0x8\b', matches[0]), name
print('Merged release permissions/cleartext/backup/widget export PASS:',sorted(permissions))
