#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p out/check
python3 prepare.py
# 创建隔离的模拟器，避免修改开发者现有模拟器里的本地进度。
sdk=$(xcrun --sdk iphonesimulator --show-sdk-version)
runtime=$(xcrun simctl list runtimes available -j | python3 -c '
import json, sys
r=[v for v in json.load(sys.stdin)["runtimes"] if v["isAvailable"] and v["name"].startswith("iOS ")]
matching=[v for v in r if v["version"].split(".")[:2]==sys.argv[1].split(".")[:2]]
print(max(matching or r,key=lambda v:tuple(map(int,v["version"].split("."))))["identifier"])' "$sdk")
echo "Simulator runtime $runtime with SDK $sdk"
device=$(xcrun simctl create "Rift85 check" com.apple.CoreSimulator.SimDeviceType.iPhone-16-Pro "$runtime")
trap 'xcrun simctl shutdown "$device" >/dev/null 2>&1 || true; xcrun simctl delete "$device" || true' EXIT
xcrun simctl boot "$device"
xcodebuild -project Rift85.xcodeproj -scheme Rift85 -configuration Debug \
    -destination "platform=iOS Simulator,id=$device" -derivedDataPath "$PWD/out/sim" build
xcrun simctl bootstatus "$device" -b
app="$PWD/out/sim/Build/Products/Debug-iphonesimulator/Rift85.app"
bundle=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$app/Info.plist")
xcrun simctl install "$device" "$app"
for phase in catalog battle; do
    xcrun simctl launch --terminate-running-process "$device" "$bundle" "--check-$phase"
    result="$(xcrun simctl get_app_container "$device" "$bundle" data)/Documents/$phase.txt"
    for n in {1..90}; do
        if test -s "$result"; then break; fi
        sleep 1
    done
    xcrun simctl io "$device" screenshot "out/check/$phase.png"
    if ! test -f "$result"; then
        echo "No result from $phase"
        exit 1
    fi
    cp "$result" out/check/
    cat "$result"
    grep -q "^PASS $phase " "$result"
done
