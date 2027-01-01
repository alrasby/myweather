"""Bind and render the actual signed widget in an Android AppWidgetHost."""
import json
import re
import subprocess
import sys
import time
import xml.etree.ElementTree as ET
from pathlib import Path


def adb(*args):
    return subprocess.check_output(['adb', *args], text=True, timeout=25).strip()


def inspect():
    adb('shell', 'rm', '-f', '/sdcard/widget-audit.xml')
    adb('shell', 'uiautomator', 'dump', '/sdcard/widget-audit.xml')
    xml = adb('shell', 'cat', '/sdcard/widget-audit.xml')
    (out / 'window.xml').write_text(xml)
    return list(ET.fromstring(xml).iter('node'))


def wait_for(predicate, label, scroll=False):
    for attempt in range(16):
        try:
            for node in inspect():
                if node.get('text') == "Couldn't add widget.":
                    raise AssertionError('Android AppWidgetHostView rejected the widget RemoteViews')
                if predicate(node):
                    return node
        except (ET.ParseError, subprocess.CalledProcessError):
            pass
        if scroll:
            # Short drags keep newly revealed controls from being skipped by
            # a swipe larger than the viewport portion occupied by settings.
            start, end = (.69, .51) if attempt < 8 else (.51, .69)
            adb('shell', 'input', 'swipe', str(width // 2), str(int(height * start)),
                str(width // 2), str(int(height * end)), '450')
        time.sleep(.5)
    raise AssertionError(f'Widget audit could not find {label}')


def tap(label, scroll=False, resource_id=None):
    def visible_label(node):
        bounds = list(map(int, re.findall(r'\d+', node.get('bounds', ''))))
        matches = (node.get('resource-id') == resource_id if resource_id
                   else node.get('text', '').casefold() == label.casefold())
        return node.get('clickable') == 'true' and matches and len(bounds) == 4 and bounds[3] - bounds[1] >= 24

    node = wait_for(visible_label, label, scroll)
    x1, y1, x2, y2 = map(int, re.findall(r'\d+', node.get('bounds', '')))
    adb('shell', 'input', 'tap', str((x1 + x2) // 2), str((y1 + y2) // 2))


def screenshot(name):
    (out / f'{name}.png').write_bytes(
        subprocess.check_output(['adb', 'exec-out', 'screencap', '-p'], timeout=15))


app = 'net.nabdhserv.myweather'
host = 'net.nabdhserv.widgetaudit'
sdk = adb('shell', 'getprop', 'ro.build.version.sdk')
out = Path(f'release-device-audit/widget-api-{sdk}')
out.mkdir(parents=True, exist_ok=True)
width, height = map(int, re.findall(r'(\d+)x(\d+)', adb('shell', 'wm', 'size'))[-1])
try:
    if len(sys.argv) == 2:
        adb('root')
        adb('wait-for-device')
        assert adb('shell', 'id', '-u') == '0'
    adb('logcat', '-c')
    adb('shell', 'settings', 'put', 'system', 'system_locales', 'en-US')
    adb('shell', 'am', 'start', '-W', '-n', f'{app}/.MainActivity')
    wait_for(lambda n: n.get('content-desc') == 'Settings' or n.get('text') == 'Settings', 'app navigation')
    screenshot('app-portrait')
    adb('shell', 'settings', 'put', 'system', 'accelerometer_rotation', '0')
    adb('shell', 'settings', 'put', 'system', 'user_rotation', '1')
    time.sleep(2)
    wait_for(lambda n: n.get('content-desc') == 'Settings' or n.get('text') == 'Settings', 'landscape navigation')
    screenshot('app-landscape')
    adb('shell', 'settings', 'put', 'system', 'user_rotation', '0')
    adb('install', '-r', '/tmp/myweather-widget-audit/host.apk')
    binding_grant = adb('shell', 'appwidget', 'grantbind', '--package', host, '--user', '0')
    assert not binding_grant, f'Could not grant widget fixture binding: {binding_grant}'
    adb('shell', 'am', 'start', '-W', '-n', f'{host}/.WidgetHostActivity')
    tap('Configure widget')
    tap('Weather and clock', scroll=True)
    tap('12 hours', scroll=True)
    screenshot('widget-settings')
    tap('Save widget', resource_id=f'{app}:id/studioSave')
    wait_for(lambda n: n.get('resource-id') == f'{app}:id/city' and n.get('text'), 'widget city')
    wait_for(lambda n: n.get('resource-id') == f'{app}:id/temp' and re.search(r'\d+°', n.get('text', '')), 'widget temperature')
    wait_for(lambda n: n.get('resource-id') == f'{app}:id/clock' and re.search(r'\b(?:AM|PM)\b', n.get('text', ''), re.I), 'widget 12-hour clock')
    screenshot('widget-12-hour')
    tap('Configure widget')
    tap('24 hours', scroll=True)
    tap('Save widget', resource_id=f'{app}:id/studioSave')
    wait_for(lambda n: n.get('resource-id') == f'{app}:id/clock' and re.fullmatch(r'\d{2}:\d{2}', n.get('text', '')), 'widget 24-hour clock')
    screenshot('widget-24-hour')
    tap('Configure widget')
    tap('Forecast', scroll=True)
    wait_for(lambda n: n.get('resource-id') == f'{app}:id/forecast_high'
             and re.search(r'\d+°', n.get('text', '')), 'forecast settings preview', scroll=True)
    screenshot('widget-forecast-settings')
    tap('Save widget', resource_id=f'{app}:id/studioSave')
    for label, expected_id in [('strip', 'forecast_temp'), ('compact', 'forecast_low'),
                               ('detail', 'forecast_conditions')]:
        tap('Resize fixture')
        wait_for(lambda n: n.get('resource-id') == f'{app}:id/{expected_id}' and n.get('text'),
                 f'{label} forecast content')
        wait_for(lambda n: n.get('resource-id') == f'{app}:id/forecast_high'
                 and re.search(r'\d+°', n.get('text', '')), f'{label} high temperature')
        screenshot(f'widget-forecast-{label}')
    if len(sys.argv) == 2:
        def bound_widgets():
            dump = adb('shell', 'dumpsys', 'appwidget')
            return set(re.findall(
                rf'^  \[\d+\] id=(\d+)\n    host=HostId\{{[^\n]*, pkg:{re.escape(host)}\}}$',
                dump, flags=re.MULTILINE))

        before = bound_widgets()
        assert len(before) == 1, f'Expected one fixture binding, found {before}'
        widget_id = next(iter(before))

        def saved_appearance():
            xml = adb('shell', 'cat', f'/data/user/0/{app}/shared_prefs/myweather_widget.xml')
            raw = ET.fromstring(xml).findtext(f"./string[@name='appearance.{widget_id}']")
            assert raw, f'Widget {widget_id} has no saved appearance'
            return json.loads(raw)

        appearance = saved_appearance()
        assert appearance.get('design') == 'forecast', appearance
        assert appearance.get('twelveHour') is False, appearance
        uid = adb('shell', 'pm', 'list', 'packages', '-U', app)
        assert re.search(r'uid:\d+', uid), uid
        adb('install', '-r', sys.argv[1])
        assert adb('shell', 'pm', 'list', 'packages', '-U', app) == uid
        assert bound_widgets() == before, 'Widget binding changed on upgrade'
        assert saved_appearance() == appearance, 'Saved widget appearance changed on upgrade'
        tap('Resize fixture')
        wait_for(lambda n: n.get('resource-id') == f'{app}:id/forecast_temp'
                 and n.get('text'), 'retained forecast after resize')
        assert bound_widgets() == before
        screenshot('widget-after-upgrade')
        print(f'PASS: widget ID {next(iter(before))}, 24-hour clock and forecast survived upgrade')
    (out / 'result.txt').write_text(f'PASS: signed app and bound widget on API {sdk}\n')
finally:
    screenshot('last-screen')
    (out / 'logcat.txt').write_text(adb('logcat', '-d', '-t', '1200'))
    (out / 'widget-render-logcat.txt').write_text(adb('logcat', '-d', '-s',
        'AppWidgetHostView:V', 'AppWidgetServiceImpl:V', 'RemoteViews:V', 'AndroidRuntime:E'))
