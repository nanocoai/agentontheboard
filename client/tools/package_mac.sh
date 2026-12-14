#!/bin/bash
# Packs the exported macOS app into the disk image people download: client/build/macos/agent-office-macos.dmg, a
# volume named "Agent Office" that holds the app and a link to Applications, to drag the app onto.
#   client/tools/package_mac.sh [--app <path to Agent Office.app>] [--out <path to the .dmg>]
#
# Signing. The release workflow (.github/workflows/release-apps.yml) passes its repository secrets:
#   MACOS_CERTIFICATE_P12_BASE64  a "Developer ID Application" certificate with its private key (.p12), base64
#   MACOS_CERTIFICATE_PASSWORD    the .p12's password
#   APPLE_API_KEY_P8_BASE64       an App Store Connect API key (the .p8 file), base64, for notarization
#   APPLE_API_KEY_ID              that key's id
#   APPLE_API_ISSUER_ID           that key's issuer id
# All set: the app is signed (hardened runtime, secure timestamp), notarized and stapled, and so is the image. None
# set: nothing is signed beyond the export's own ad-hoc signature, and macOS asks people to allow the app the first
# time they open it (docs/install-apps.md). Some set but not all: it stops, so a release is never half signed.
# MACOS_NOTARIZE=0 signs without notarizing (the CI check with a test certificate; never for a release), and
# MACOS_SIGN_IDENTITY names the certificate to use (default: the first "Developer ID Application" one).
# The certificate goes into a keychain file of its own that is deleted at the end; the keychain search list is put
# back as it was.
set -euo pipefail
# --app and --out are read from where the script was started (the release runs it from the repository's root); the
# defaults are in client/, where the script works
here=$PWD
cd "$(dirname "$0")/.."

app="build/macos/Agent Office.app"
out="build/macos/agent-office-macos.dmg"
usage() { echo "usage: client/tools/package_mac.sh [--app <Agent Office.app>] [--out <file.dmg>]" >&2; exit 2; }
given_path() { case "$1" in /*) printf '%s\n' "$1" ;; *) printf '%s\n' "$here/$1" ;; esac; }
while [ $# -gt 0 ]; do
  case "$1" in
    --app) { [ $# -ge 2 ] && [ -n "$2" ]; } || usage; app=$(given_path "$2"); shift 2 ;;
    --out) { [ $# -ge 2 ] && [ -n "$2" ]; } || usage; out=$(given_path "$2"); shift 2 ;;
    *) usage ;;
  esac
done
[ -d "$app/Contents/MacOS" ] || { echo "package_mac: no app at $app (export it first)" >&2; exit 1; }
VOLUME="Agent Office"
APP_NAME="Agent Office.app"

say() { echo "package_mac: $*"; }
warn() { if [ -n "${GITHUB_ACTIONS:-}" ]; then echo "::warning::$*"; else echo "package_mac: $*" >&2; fi; }

work=$(mktemp -d "${TMPDIR:-/tmp}/agent-office-pack.XXXXXX")
kc=""
old_list=()
mnt=""
cleanup() {
  if [ -n "$mnt" ] && [ -d "$mnt" ]; then hdiutil detach "$mnt" -quiet -force >/dev/null 2>&1 || true; fi
  if [ -n "$kc" ]; then
    if [ ${#old_list[@]} -gt 0 ]; then security list-keychains -d user -s "${old_list[@]}" >/dev/null 2>&1 || true; fi
    security delete-keychain "$kc" >/dev/null 2>&1 || true
  fi
  rm -rf "$work"
}
trap cleanup EXIT

# --- what to do: sign and notarize, sign only (a check), or neither --------------------------------------------------
cert_vars=(MACOS_CERTIFICATE_P12_BASE64 MACOS_CERTIFICATE_PASSWORD)
api_vars=(APPLE_API_KEY_P8_BASE64 APPLE_API_KEY_ID APPLE_API_ISSUER_ID)
notarize=1
[ "${MACOS_NOTARIZE:-1}" = 0 ] && notarize=0
given=(); missing=()
for v in "${cert_vars[@]}" "${api_vars[@]}"; do
  if [ -n "${!v:-}" ]; then given+=("$v"); else missing+=("$v"); fi
done
sign=0
if [ ${#given[@]} -eq 0 ]; then
  warn "no signing secrets: the app and its disk image are not signed (people allow the app once: docs/install-apps.md)"
elif [ $notarize = 0 ]; then
  for v in "${cert_vars[@]}"; do [ -n "${!v:-}" ] || { echo "package_mac: $v is not set" >&2; exit 1; }; done
  sign=1
  warn "MACOS_NOTARIZE=0: signed but not notarized; never publish this build"
elif [ ${#missing[@]} -gt 0 ]; then
  echo "package_mac: some signing values are set but not these: ${missing[*]}. Set all five or none." >&2
  exit 1
else
  sign=1
fi

# --- signing -----------------------------------------------------------------------------------------------------------
identity=""
setup_keychain() {
  kc="$work/signing.keychain-db"
  local pw
  pw=$(openssl rand -hex 24)
  security create-keychain -p "$pw" "$kc"
  security set-keychain-settings -lut 7200 "$kc"
  security unlock-keychain -p "$pw" "$kc"
  printf '%s' "$MACOS_CERTIFICATE_P12_BASE64" | base64 --decode > "$work/cert.p12"
  security import "$work/cert.p12" -k "$kc" -f pkcs12 -P "$MACOS_CERTIFICATE_PASSWORD" -T /usr/bin/codesign >/dev/null
  rm -f "$work/cert.p12"
  security set-key-partition-list -S apple-tool:,apple:,codesign: -s -k "$pw" "$kc" >/dev/null
  # codesign looks for the certificate's chain in the search list: this keychain goes first, the others stay
  while IFS= read -r line; do
    line="${line#"${line%%[![:space:]]*}"}"; line="${line#\"}"; line="${line%\"}"
    [ -n "$line" ] && old_list+=("$line")
  done < <(security list-keychains -d user)
  security list-keychains -d user -s "$kc" ${old_list[@]+"${old_list[@]}"}
  local want="${MACOS_SIGN_IDENTITY:-Developer ID Application:}"
  # lines like:  1) 0123...ABCD "Developer ID Application: Name (TEAMID)"
  identity=$(security find-identity -p codesigning "$kc" | awk -v want="$want" '
    /^[[:space:]]*[0-9]+\)/ { name = $0; sub(/^[^"]*"/, "", name); sub(/".*$/, "", name);
      if (index(name, want) == 1) { print $2; exit } }')
  [ -n "$identity" ] || { echo "package_mac: the certificate has no signing identity named \"$want\"" >&2; exit 1; }
  say "signing with $(security find-identity -p codesigning "$kc" | grep -F "$identity" | head -1 | sed 's/^[^"]*"//; s/".*//')"
}

# codesign with Apple's secure timestamp, which a release needs. Apple's service for it is away for a moment now and then
# (it turned a check red): then again a little later, five times in all. Any other error stops at once.
TIMESTAMP_WAIT=${TIMESTAMP_WAIT:-15}   # seconds before the second try; each further wait is longer by as much
sign_stamped() {
  local said n=1
  while ! said=$(codesign --force --timestamp --sign "$identity" --keychain "$kc" "$@" 2>&1); do
    printf '%s\n' "$said" >&2
    case "$said" in *"timestamp service is not available"*) ;; *) return 1 ;; esac
    [ $n -lt 5 ] || return 1
    say "Apple's timestamp service did not answer; again in $((n * TIMESTAMP_WAIT)) s"
    sleep $((n * TIMESTAMP_WAIT))
    n=$((n + 1))
  done
  [ -z "$said" ] || printf '%s\n' "$said"
}

sign_app() {
  # the code inside first (none today: Godot's export puts everything in the one executable), then the app
  if [ -d "$app/Contents/Frameworks" ]; then
    while IFS= read -r -d '' f; do
      sign_stamped --options runtime "$f"
    done < <(find "$app/Contents/Frameworks" -type f \( -name '*.dylib' -o -name '*.so' -o -perm -u+x \) -print0)
  fi
  sign_stamped --options runtime "$app"
  codesign --verify --strict --deep --verbose=2 "$app"
  codesign -dvv "$app" 2>&1 | grep -E "^(Identifier|Authority|TeamIdentifier|Timestamp|CodeDirectory)" || true
}

notarize_file() {
  local file="$1" result status id
  [ -f "$work/key.p8" ] || printf '%s' "$APPLE_API_KEY_P8_BASE64" | base64 --decode > "$work/key.p8"
  say "notarizing $(basename "$file") (this can take a few minutes)"
  result="$work/notary-$(basename "$file").json"
  xcrun notarytool submit "$file" --key "$work/key.p8" --key-id "$APPLE_API_KEY_ID" --issuer "$APPLE_API_ISSUER_ID" \
    --wait --timeout 1h --output-format json > "$result" || true
  status=$(plutil -extract status raw -o - "$result" 2>/dev/null || echo "none")
  id=$(plutil -extract id raw -o - "$result" 2>/dev/null || echo "")
  say "notarization of $(basename "$file"): $status ${id:+(submission $id)}"
  if [ "$status" != "Accepted" ]; then
    cat "$result" >&2 || true
    if [ -n "$id" ]; then
      xcrun notarytool log "$id" --key "$work/key.p8" --key-id "$APPLE_API_KEY_ID" --issuer "$APPLE_API_ISSUER_ID" >&2 || true
    fi
    echo "package_mac: Apple did not accept $(basename "$file") (above: why)" >&2
    exit 1
  fi
}

if [ $sign = 1 ]; then
  setup_keychain
  sign_app
  if [ $notarize = 1 ]; then
    ditto -c -k --keepParent "$app" "$work/app.zip"
    notarize_file "$work/app.zip"
    xcrun stapler staple "$app"
    xcrun stapler validate "$app"
  fi
fi

# --- the disk image ----------------------------------------------------------------------------------------------------
# hdiutil create fails now and then on a CI Mac, and -quiet closes its output, so the log never said why. It gets 3
# tries, 5 and then 10 s apart, without -quiet: what it writes to its error output is shown when a try fails (what it
# prints when it works is not).
make_image() {
  local try said err="$work/hdiutil-create.err"
  for try in 1 2 3; do
    rm -f "$out"
    if hdiutil create -volname "$VOLUME" -srcfolder "$stage" -fs HFS+ -format UDZO -imagekey zlib-level=9 -ov "$out" \
      >/dev/null 2>"$err"; then
      return 0
    fi
    said=$(tail -n 1 "$err")
    echo "package_mac: hdiutil create failed (try $try of 3), and said:" >&2
    if [ -s "$err" ]; then sed 's/^/  /' "$err" >&2; else echo "  (nothing)" >&2; fi
    [ "$try" -lt 3 ] || break
    warn "hdiutil create failed (try $try of 3: ${said:-it said nothing}); trying again in $((try * 5)) s"
    sleep $((try * 5))
  done
  echo "package_mac: no disk image after 3 tries of hdiutil create (above: what it said)" >&2
  exit 1
}

stage="$work/stage"
mkdir -p "$stage" "$(dirname "$out")"
ditto "$app" "$stage/$APP_NAME"
ln -s /Applications "$stage/Applications"
say "making $(basename "$out")"
make_image
if [ $sign = 1 ]; then
  sign_stamped "$out"
  codesign --verify --verbose=2 "$out"
  if [ $notarize = 1 ]; then
    notarize_file "$out"
    xcrun stapler staple "$out"
    xcrun stapler validate "$out"
  fi
fi

# --- check what people get: the image opens, with the app (its signature whole) and the link to Applications ----------
hdiutil verify "$out" -quiet
mnt="$work/mnt"
mkdir -p "$mnt"
hdiutil attach "$out" -readonly -nobrowse -noautoopen -mountpoint "$mnt" -quiet
[ -d "$mnt/$APP_NAME/Contents/MacOS" ] || { echo "package_mac: the image has no $APP_NAME" >&2; exit 1; }
[ "$(readlink "$mnt/Applications")" = /Applications ] || { echo "package_mac: the image has no link to Applications" >&2; exit 1; }
codesign --verify --strict --deep "$mnt/$APP_NAME"
if [ $sign = 1 ] && [ $notarize = 1 ]; then
  spctl --assess --type execute --verbose=2 "$mnt/$APP_NAME"
  spctl --assess --type open --context context:primary-signature --verbose=2 "$out"
fi
hdiutil detach "$mnt" -quiet
mnt=""

size=$(du -m "$out" | cut -f1)
say "$out: ${size} MB, $( [ $sign = 1 ] && { [ $notarize = 1 ] && echo "signed and notarized" || echo "signed, not notarized"; } || echo "not signed")"
shasum -a 256 "$out"
