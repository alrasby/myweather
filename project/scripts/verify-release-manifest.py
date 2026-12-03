"""Inspect aapt's merged production APK manifest, including dependency entries."""
import re,sys
text=open(sys.argv[1]).read()
permissions=set(re.findall(r'android:name[^\n]*?="([^"]+)"', '\n'.join(
    b.split('E: ',1)[0] for b in text.split('E: uses-permission')[1:])))
allowed={'android.permission.INTERNET','android.permission.ACCESS_NETWORK_STATE',
         'android.permission.ACCESS_COARSE_LOCATION','android.permission.ACCESS_FINE_LOCATION',
         'net.nabdhserv.myweather.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION'}
assert permissions and permissions<=allowed,permissions-allowed
assert 'android:usesCleartextTraffic' in text
# aapt booleans encode false as 0x0, true as 0xffffffff.
for flag in ['allowBackup','usesCleartextTraffic']:
    assert re.search('android:'+flag+r'[^\n]*0x0\b',text),flag
widget=text.split('E: receiver',1)[1].split('E: ',1)[0]
assert '.WeatherWidget' in widget and re.search(r'android:exported[^\n]*0x0\b',widget)
print('Merged release permissions/cleartext/backup/widget export PASS:',sorted(permissions))
