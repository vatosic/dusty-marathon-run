#!/bin/bash
# diag/run.sh "<параметры адреса>" <секунд>
mkdir -p out; node diag/server.js & SRV=$!
UDID=$(xcrun simctl list devices available -j | python3 -c "
import json,sys
d=json.load(sys.stdin)['devices']; c=[(k,x) for k,v in d.items() if 'iOS' in k for x in v if x['name'].startswith('iPhone')]
c.sort(key=lambda t:t[0]); k,x=c[-1]; sys.stderr.write(k+' '+x['name']+'\n'); print(x['udid'])")
xcrun simctl boot $UDID; xcrun simctl bootstatus $UDID -b >/dev/null; sleep 20
xcrun simctl openurl $UDID "http://localhost:8099/game?$1"
for i in $(seq 60); do grep -q '"ev":"load"' out/page.log 2>/dev/null && break; sleep 5; done
sleep 20
wc() { ps axo pid,rss,command | grep 'WebKit\.WebContent' | grep -v grep | sort -k2 -n | tail -1 | awk '{print $1}'; }
T0=$(date +%s)
while [ $(($(date +%s)-T0)) -lt $2 ]; do
  P=$(wc); F=$(footprint -p $P 2>/dev/null | grep -m1 -oE 'Footprint: [0-9.]+ [KMG]B')
  echo "$(($(date +%s)-T0))s pid=$P $F | $(tail -1 out/page.log | cut -c1-110)"
  [ -z "$DONE" ] && { DONE=1; echo "--- разбивка в начале"; footprint -p $P 2>/dev/null | head -30; }
  sleep 25
done
echo "--- разбивка в конце"; footprint -p $(wc) 2>/dev/null | head -32
echo "--- объекты"; heap -s $(wc) 2>&1 | grep -vE "^$" | head -45 | cut -c1-170
echo "== загрузки страницы и ошибки"; grep -vE '"ev":"tick"' out/page.log | cut -c1-300
kill $SRV; exit 0
