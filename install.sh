#!/bin/sh
# MyLists For HA — manual installation/update only.
set -eu
config="${HA_CONFIG_DIR:-/config}"
[ -f "$config/configuration.yaml" ] || { echo "HA configuration not found: $config"; exit 1; }
for cmd in curl unzip mktemp; do
  command -v "$cmd" >/dev/null || { echo "Missing command: $cmd"; exit 1; }
done
parent="$config/custom_components"
target="$parent/mylists"
[ ! -L "$target" ] || { echo "Refusing symbolic link: $target"; exit 1; }
mkdir -p "$parent"
work="$(mktemp -d "$parent/.mylists-install.XXXXXX")"
cleanup() {
  if [ -d "$work/old" ] && [ ! -e "$target" ]; then
    mv "$work/old" "$target" || { echo "Recovery required: $work/old"; return; }
  fi
  rm -rf "$work"
}
trap cleanup EXIT
trap 'exit 1' HUP INT TERM
curl --fail --location --silent --show-error --output "$work/source.zip" https://github.com/ykrisw/MyLists-For-HA/archive/refs/heads/main.zip
unzip -q "$work/source.zip" -d "$work"
src="$work/MyLists-For-HA-main/custom_components/mylists"
for f in manifest.json __init__.py config_flow.py frontend/panel.js; do
  [ -s "$src/$f" ] || { echo "Missing package file: $f"; exit 1; }
done
if [ -e "$target" ]; then
  [ -d "$target" ] && [ -f "$target/manifest.json" ] && grep -Eq '"domain"[[:space:]]*:[[:space:]]*"mylists"' "$target/manifest.json" || { echo "Unexpected existing target; refusing overwrite"; exit 1; }
  mv "$target" "$work/old"
fi
mv "$src" "$target"
echo "MyLists files installed. Existing list data was not changed."
echo "Restart Home Assistant manually when ready."
echo "Do not use this script for Marketplace-managed installations."
