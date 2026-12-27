#!/bin/bash
# diag/run.sh "<параметры адреса>" <секунд>
mkdir -p out; node diag/server.js & SRV=$!
UDID=$(xcrun simctl list devices available -j | python3 -c "
import json,sys
d=json.load(sys.stdin)['devices']; c=[(k,x) for k,v in d.items() if 'iOS' in k for x in v if x['name'].startswith('iPhone')]
c.sort(key=lambda t:t[0]); k,x=c[-1]; sys.stderr.write(k+' '+x['name']+'\n'); print(x['udid'])")
xcrun simctl boot $UDID; xcrun simctl bootstatus $UDID -b >/dev/null; sleep 20
xcrun simctl openurl $UDID "http://localhost:8099/game?$1"
for n in $(seq 1 $(($2/15))); do
  sleep 15
  # процессы страницы внутри симулятора: номер процесса и занятая память
  ps axo pid,rss,%cpu,command | grep -E 'WebKit\.(WebContent|GPU)' | grep -v grep | while read p r c cmd; do
    fp=$(footprint -p $p 2>/dev/null | grep -m1 -oE 'Footprint: [0-9.]+ [KMG]B'); echo "$((n*15))s pid=$p rss=$((r/1024))MB cpu=$c $fp $(basename "${cmd%% *}")"; done >> out/mem.log
  [ $n = 6 ] && xcrun simctl io $UDID screenshot out/shot1.png >/dev/null 2>&1
done
xcrun simctl io $UDID screenshot out/shot2.png >/dev/null 2>&1
kill $SRV; cp -R ~/Library/Logs/DiagnosticReports out/crash 2>/dev/null
echo "== загрузки страницы и ошибки"; grep -vE '"ev":"tick"' out/page.log
echo "== ход"; grep '"ev":"tick"' out/page.log | awk 'NR%4==1'
echo "== память"; awk 'NR%6<3' out/mem.log
echo "== отчёты о падениях"; ls -la out/crash 2>/dev/null
for f in $(ls out/crash/*WebKit* 2>/dev/null | head -2); do head -c 6000 "$f"; done
exit 0
