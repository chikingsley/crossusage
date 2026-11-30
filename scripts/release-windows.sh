#!/usr/bin/env bash
# Publish a tested, signed Windows release to the GitHub Releases feed used by installed clients.
set -euo pipefail

repo="$(cd "$(dirname "$0")/.." && pwd)"
cd "$repo"

[ -z "$(git status --porcelain)" ] || {
  echo "Commit the release changes first."
  exit 1
}

verify_host=""
if (( $# > 0 )); then
  if [[ "$1" == "--verify-host" && $# -eq 2 && -n "$2" ]]; then
    verify_host="$2"
  else
    echo "Usage: $0 [--verify-host <ssh-host>]" >&2
    exit 2
  fi
fi

revision="$(git rev-parse HEAD)"
version="$(node -p 'require("./src-tauri/tauri.conf.json").version')"
export TAURI_SIGNING_PRIVATE_KEY="${TAURI_SIGNING_PRIVATE_KEY:-$HOME/.local/share/crossusage/updater.key}"
export TAURI_SIGNING_PRIVATE_KEY_PASSWORD="${TAURI_SIGNING_PRIVATE_KEY_PASSWORD:-}"
[ -f "$TAURI_SIGNING_PRIVATE_KEY" ] || {
  echo "Provide the established update signing key at $TAURI_SIGNING_PRIVATE_KEY."
  exit 1
}

npx tsc --noEmit --noUnusedLocals --noUnusedParameters
bun run test
cargo clippy --workspace --all-targets -- -D warnings
cargo test --workspace
./scripts/build-windows.sh

staging="$(mktemp -d)"
trap 'rm -rf "$staging"' EXIT

installer="$(ls -t "$repo"/target/x86_64-pc-windows-msvc/release/bundle/nsis/*_"${version}"_*-setup.exe | head -1)"
[ -f "$installer" ] || {
  echo "Expected setup exe not found for version $version"
  exit 1
}
[ -f "${installer}.sig" ] || {
  echo "Expected signature not found: ${installer}.sig"
  exit 1
}

cp "$installer" "$staging/CrossUsage-Setup.exe"
cp "${installer}.sig" "$staging/CrossUsage-Setup.exe.sig"
node scripts/update-manifest.mjs "$version" "$staging/CrossUsage-Setup.exe.sig" "$staging/latest.json"
(cd "$staging" && sha256sum CrossUsage-Setup.exe > SHA256SUMS)

if [[ -n "$verify_host" ]]; then
  ./scripts/install-windows.sh "$verify_host" "$installer"
  echo "Verify this installed build on $verify_host. Enter publish to release these exact installer bytes."
  read -r decision
  [[ "$decision" == publish ]] || exit 1
fi

[[ "$(git rev-parse HEAD)" == "$revision" && -z "$(git status --porcelain)" ]] || {
  echo "Source changed during release."
  exit 1
}

git push origin HEAD:main
gh release create "v$version" \
  --repo chikingsley/crossusage \
  --target "$(git rev-parse HEAD)" \
  --title "CrossUsage $version" \
  --notes-file RELEASE-NOTES.md \
  --draft
gh release upload "v$version" \
  --repo chikingsley/crossusage \
  "$staging/CrossUsage-Setup.exe" \
  "$staging/CrossUsage-Setup.exe.sig" \
  "$staging/latest.json" \
  "$staging/SHA256SUMS"
gh release edit "v$version" --repo chikingsley/crossusage --draft=false --latest
