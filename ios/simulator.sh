#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p out/check
mode=${1:-all}
if [[ "$mode" == all || "$mode" == build ]]; then
    python3 prepare.py
    # 先完成编译，再启动模拟器，避免同时争用构建机内存。
    xcodebuild -project Rift85.xcodeproj -scheme Rift85 -configuration Debug \
        -sdk iphonesimulator -destination 'generic/platform=iOS Simulator' \
        -derivedDataPath "$PWD/out/sim" -jobs 2 ARCHS="$(uname -m)" ONLY_ACTIVE_ARCH=YES build
    if [[ "$mode" == build ]]; then exit 0; fi
fi
app="$PWD/out/sim/Build/Products/Debug-iphonesimulator/Rift85.app"
bundle=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$app/Info.plist")
sdk=$(xcrun --sdk iphonesimulator --show-sdk-version)
runtime=$(xcrun simctl list runtimes available -j | python3 -c '
import json, sys
r=[v for v in json.load(sys.stdin)["runtimes"] if v["isAvailable"] and v["name"].startswith("iOS ")]
matching=[v for v in r if v["version"].split(".")[:2]==sys.argv[1].split(".")[:2]]
print(max(matching or r,key=lambda v:tuple(map(int,v["version"].split("."))))["identifier"])' "$sdk")
case "$mode" in
  all|iphone) model=com.apple.CoreSimulator.SimDeviceType.iPhone-16-Pro; prefix= ;;
  ipad)
    model=$(xcrun simctl list devices available -j | python3 -c '
import json, sys
devices=json.load(sys.stdin)["devices"][sys.argv[1]]
print(next(d["deviceTypeIdentifier"] for d in devices if d["name"].startswith("iPad")))' "$runtime")
    prefix=ipad- ;;
  *) echo "Unknown simulator mode $mode"; exit 1 ;;
esac
echo "Simulator $model with runtime $runtime and SDK $sdk"
# 使用全新数据容器，绝不覆盖原有个人模拟器的游戏进度。
device=$(xcrun simctl create "Rift85 check" "$model" "$runtime")
cleanup() {
    local status=$?
    trap - EXIT
    xcrun simctl shutdown "$device" >/dev/null 2>&1 || true
    xcrun simctl delete "$device" || true
    exit "$status"
}
trap cleanup EXIT
echo "Booting $device"
xcrun simctl bootstatus "$device" -b
echo "Installing $bundle"
xcrun simctl install "$device" "$app"
for phase in catalog battle; do
    echo "Checking $phase"
    xcrun simctl launch --terminate-running-process "$device" "$bundle" "--check-$phase"
    result="$(xcrun simctl get_app_container "$device" "$bundle" data)/Documents/$phase.txt"
    for n in {1..90}; do
        if test -s "$result"; then break; fi
        sleep 1
    done
    xcrun simctl io "$device" screenshot "out/check/$prefix$phase.png"
    if ! test -s "$result"; then
        echo "No result from $phase"
        xcrun simctl spawn "$device" log show --last 3m --style compact \
            --predicate 'process == "Rift85" OR (process == "SpringBoard" AND eventMessage CONTAINS "com.embercourt.rift85")' \
            | tail -50 || true
        exit 1
    fi
    cp "$result" "out/check/$prefix$phase.txt"
    cat "$result"
    echo
    grep -q "^PASS $phase " "$result"
done
