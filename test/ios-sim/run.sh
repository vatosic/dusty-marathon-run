#!/bin/bash
# test/ios-sim/run.sh путь1 путь2 … — открывает каждый адрес в Safari симулятора и ждёт, пока страница отчитается
tmo() { perl -e 'alarm shift; exec @ARGV' "$@"; }
mkdir -p out; node "$(dirname "$0")/server.js" & SRV=$!
UDID=$(xcrun simctl list devices available -j | python3 -c "
import json,sys
d=json.load(sys.stdin)['devices']; c=[(k,x) for k,v in d.items() if 'iOS' in k for x in v if x['name'].startswith('iPhone')]
c.sort(key=lambda t:t[0]); k,x=c[-1]; sys.stderr.write(k+' '+x['name']+'\n'); print(x['udid'])")
xcrun simctl boot $UDID; xcrun simctl bootstatus $UDID -b >/dev/null; sleep 15; N=0
for P in "$@"; do
  N=$((N+1)); B=$(wc -l < out/log.txt 2>/dev/null || echo 0); for t in 1 2 3; do tmo 60 xcrun simctl openurl $UDID "http://localhost:8099$P"; for i in $(seq 25); do [ "$(wc -l < out/log.txt 2>/dev/null || echo 0)" -gt "$B" ] && break 2; sleep 3; done; done # Safari с первого раза открывается не всегда
  for i in $(seq 80); do [ "$(grep -c '"ev":"done"' out/log.txt 2>/dev/null)" -ge $N ] && break; sleep 3; done
  PID=$(ps axo pid,rss,command | grep 'WebKit\.WebContent' | grep -v grep | sort -k2 -n | tail -1 | awk '{print $1}'); echo "$P память: $(tmo 40 footprint -p $PID 2>/dev/null | grep -m1 -oE 'Footprint: [0-9.]+ [KMG]B')" | tee -a out/log.txt
  tmo 40 xcrun simctl io $UDID screenshot --type=jpeg out/screen_$N.jpg >/dev/null 2>&1
done
kill $SRV; cat out/log.txt | cut -c1-1800; exit 0
