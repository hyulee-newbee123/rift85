#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
python3 prepare.py
plutil -lint Info.plist
xcodebuild -version
xcodebuild -project Rift85.xcodeproj -scheme Rift85 -configuration Release \
    -destination 'generic/platform=iOS' -sdk iphoneos -derivedDataPath "$PWD/out/device" \
    CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO ARCHS=arm64 build
app="$PWD/out/device/Build/Products/Release-iphoneos/Rift85.app"
version=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleShortVersionString' "$app/Info.plist")
ipa="$PWD/out/Rift85-v$version-ios-unsigned.ipa"
test -x "$app/Rift85"
test ! -e "$app/embedded.mobileprovision"
test ! -e "$app/_CodeSignature"
test -s "$app/Assets.car"
xcrun lipo "$app/Rift85" -verify_arch arm64
xcrun vtool -show-build "$app/Rift85" | tee out/device-platform.txt
grep -Eiq 'platform[[:space:]]+(IOS|2)[[:space:]]*$' out/device-platform.txt
diff -qr Game "$app/Game"
stage=$(mktemp -d "$PWD/out/ipa.XXXXXXXX")
mkdir "$stage/Payload"
ditto --norsrc --noextattr "$app" "$stage/Payload/Rift85.app"
(cd "$stage" && /usr/bin/zip -qry -X package.zip Payload)
mv "$stage/package.zip" "$ipa"
unzip -tq "$ipa"
(cd out && shasum -a 256 "$(basename "$ipa")" | tee "$(basename "$ipa").sha256")
