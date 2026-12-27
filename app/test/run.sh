#!/bin/bash
# сборка тестового приложения и проверка на симуляторе iPhone: меню, марафон, сохранение уровня после перезапуска
set -e
mkdir -p out App.app/DustyGames; cp dist/*.html App.app/DustyGames/
xcrun -sdk iphonesimulator swiftc -swift-version 6 -parse-as-library -target arm64-apple-ios17.0-simulator app/ios/DustyGamesView.swift app/test/TestApp.swift -o App.app/App
cat > App.app/Info.plist <<P
<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict><key>CFBundleIdentifier</key><string>test.dusty.games</string><key>CFBundleExecutable</key><string>App</string><key>CFBundleName</key><string>App</string><key>CFBundlePackageType</key><string>APPL</string><key>CFBundleVersion</key><string>1</string><key>CFBundleShortVersionString</key><string>1</string><key>UILaunchScreen</key><dict/><key>MinimumOSVersion</key><string>17.0</string></dict></plist>
P
codesign -s - -f App.app
U=$(xcrun simctl list devices available -j | python3 -c "
import json,sys
d=json.load(sys.stdin)['devices']; c=[(k,x) for k,v in d.items() if 'iOS' in k for x in v if x['name'].startswith('iPhone')]
c.sort(key=lambda t:t[0]); k,x=c[-1]; sys.stderr.write(k+' '+x['name']+'\n'); print(x['udid'])")
xcrun simctl boot $U; xcrun simctl bootstatus $U -b >/dev/null; xcrun simctl install $U App.app
go() { # имя, страница, js
  xcrun simctl terminate $U test.dusty.games 2>/dev/null || true
  D=$(xcrun simctl get_app_container $U test.dusty.games data); rm -f "$D/Documents/result.txt"
  SIMCTL_CHILD_PAGE="$2" SIMCTL_CHILD_JS="$3" xcrun simctl launch $U test.dusty.games >/dev/null
  for i in $(seq 40); do [ -f "$D/Documents/result.txt" ] && break; sleep 2; done
  sleep "${4:-4}"; echo "== $1: $(cat "$D/Documents/result.txt" 2>/dev/null || echo 'нет ответа')"; xcrun simctl io $U screenshot out/$1.png >/dev/null 2>&1; }
go warm games.html "document.title"
go menu games.html "document.title + ' | ссылок: ' + document.querySelectorAll('a').length"
go level-set index.html "localStorage.setItem('dusty_level','4'); 'записал 4'"
go level-read index.html "document.getElementById('introLevel').textContent + ' | 3D: ' + DUSTY.Render3D.supported()"
go from-menu games.html "document.querySelector('a[href*=index]').click(); 'открываю марафон из меню'" 12
go run index.html "document.getElementById('btnStart').click(); 'старт'" 9
go resumed index.html "document.body.className + ' | км: ' + (DUSTY._game() ? DUSTY.zToKm(DUSTY._game().pz).toFixed(2) : 'нет забега')"
go merge merge.html "document.title"
