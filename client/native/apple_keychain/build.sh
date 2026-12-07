#!/bin/bash
# Builds AppleKeychain (apple_keychain.c: the iOS Keychain for the sign-in) for iOS and puts it where the iOS export
# presets find it: client/addons/apple_keychain/ (a .gdextension file and an xcframework). Needs Xcode. That folder
# is not in git: run this before an iOS export (the phone builds workflow does). Godot links the library into the
# app (a static library: no framework to embed or sign), and the app's keychain.gd uses it on iOS.
#   GODOT=/path/to/Godot client/native/apple_keychain/build.sh
# GODOT writes the gdextension_interface.h that the build uses, so the extension always matches the engine.
#
# Other platforms carry no AppleKeychain (Godot reports an extension without a library for the platform as an
# error), so an editor or a desktop export on a Mac where this ran shows "No GDExtension library found" for it
# until the folder is removed.
set -euo pipefail
: "${GODOT:?set GODOT to the Godot binary}"
here=$(cd "$(dirname "$0")" && pwd)
client=$(cd "$here/../.." && pwd)
out="$client/addons/apple_keychain"
min_ios=$(sed -n 's/^application\/min_ios_version="\(.*\)"$/\1/p' "$client/export_presets.cfg" | head -1)
min_ios=${min_ios:-17.0}
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

(cd "$work" && "$GODOT" --headless --dump-gdextension-interface > /dev/null 2>&1) || true
test -f "$work/gdextension_interface.h" || { echo "FAIL $GODOT wrote no gdextension_interface.h"; exit 1; }

# one static library per platform: the phone (arm64), the Simulator (arm64 and x86_64 in one file).
# -fmodules: the object asks the linker for the Security and CoreFoundation frameworks itself (autolinking), so
# the app's Xcode project needs no change.
build() {
  local sdk=$1 name=$2
  shift 2
  local libs=()
  for target in "$@"; do
    xcrun --sdk "$sdk" clang -std=c11 -O2 -Wall -Wextra -Werror -fmodules -fvisibility=hidden \
      -target "$target" -isysroot "$(xcrun --sdk "$sdk" --show-sdk-path)" -I"$work" \
      -c "$here/apple_keychain.c" -o "$work/$name-$target.o"
    libtool -static -o "$work/$name-$target.a" "$work/$name-$target.o"
    libs+=("$work/$name-$target.a")
  done
  mkdir -p "$work/$name"
  lipo -create "${libs[@]}" -output "$work/$name/libapple_keychain.a"
}
build iphoneos device "arm64-apple-ios$min_ios"
build iphonesimulator simulator "arm64-apple-ios$min_ios-simulator" "x86_64-apple-ios$min_ios-simulator"

rm -rf "$out"
mkdir -p "$out"
xcodebuild -create-xcframework -library "$work/device/libapple_keychain.a" \
  -library "$work/simulator/libapple_keychain.a" -output "$out/apple_keychain.xcframework" > /dev/null
cat > "$out/apple_keychain.gdextension" <<'EOF'
; Made by client/native/apple_keychain/build.sh (not kept in git). The iOS Keychain for the sign-in.
[configuration]
entry_symbol = "apple_keychain_init"
compatibility_minimum = "4.7"

[libraries]
ios.debug = "res://addons/apple_keychain/apple_keychain.xcframework"
ios.release = "res://addons/apple_keychain/apple_keychain.xcframework"
EOF
echo "apple_keychain: $out (iOS $min_ios and later)"
