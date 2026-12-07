#!/bin/bash
# Builds "Agent Office Companion.app" (release) into companion/mac/build/ and signs it ad hoc.
#   companion/mac/scripts/build-app.sh               this Mac's architecture
#   companion/mac/scripts/build-app.sh --universal   Apple silicon and Intel (needs Xcode, as in CI)
# The app lives in the menu bar only (LSUIElement). Its bundle id is dev.agentontheboard.companion.
set -euo pipefail
cd "$(dirname "$0")/.."
VERSION="0.1.0"
ARCHS=()
if [ "${1:-}" = "--universal" ]; then ARCHS=(--arch arm64 --arch x86_64); fi
swift build -c release --product AgentOfficeCompanion ${ARCHS[@]+"${ARCHS[@]}"}
BIN="$(swift build -c release --product AgentOfficeCompanion ${ARCHS[@]+"${ARCHS[@]}"} --show-bin-path)/AgentOfficeCompanion"
APP="build/Agent Office Companion.app"
rm -rf "$APP"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"
cp "$BIN" "$APP/Contents/MacOS/AgentOfficeCompanion"
cat > "$APP/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleIdentifier</key><string>dev.agentontheboard.companion</string>
  <key>CFBundleName</key><string>Agent Office Companion</string>
  <key>CFBundleDisplayName</key><string>Agent Office Companion</string>
  <key>CFBundleExecutable</key><string>AgentOfficeCompanion</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>${VERSION}</string>
  <key>CFBundleVersion</key><string>${VERSION}</string>
  <key>LSMinimumSystemVersion</key><string>13.0</string>
  <key>LSUIElement</key><true/>
  <key>LSApplicationCategoryType</key><string>public.app-category.productivity</string>
  <key>NSHumanReadableCopyright</key><string>Agent Office contributors. Apache License 2.0.</string>
</dict>
</plist>
PLIST
codesign --force --sign - --options runtime "$APP"
codesign --verify --strict "$APP"
echo "built: $(pwd)/$APP"
