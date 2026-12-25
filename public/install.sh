#!/bin/sh
# Sets up AnimationFarm on a Mac or on Linux with one command:
#
#   curl -fsSL https://imagine-art.github.io/AnimationFarm/install.sh | sh
#
# It downloads the app and its own copy of Node.js into one folder and checks both. Then local/setup.mjs in the app puts
# a shortcut on the desktop, pins it, starts the app, opens it and downloads the free writer. It needs no password.
# To take everything away again, add this at the end of the command:  -s -- --remove
set -eu

NODE=v22.24.0
RELEASE=${ANIMATIONFARM_FROM:-https://github.com/imagine-art/AnimationFarm/releases/latest/download}
APP=AnimationFarm-local.tar.gz

say() { printf '  %s\n' "$1"; }
stop() {
  printf '\n  %s\n' "$1" >&2
  exit 1
}
sum() {
  if command -v shasum >/dev/null 2>&1; then shasum -a 256 "$1"; else sha256sum "$1"; fi | cut -d ' ' -f 1
}
get() { curl -fL --retry 3 --progress-bar "$1" -o "$2" || stop "Could not download $1. Check your connection and run the command again."; }

main() {
  case "$(uname -s)" in
    Darwin) home="$HOME/Library/Application Support/AnimationFarm" system=darwin ;;
    Linux) home="${XDG_DATA_HOME:-$HOME/.local/share}/animationfarm" system=linux ;;
    *) stop 'This command is for Mac and Linux. On Windows, use the one for PowerShell.' ;;
  esac
  # Stage an upgrade in the previous installation so we can keep its node and 3.4 GB writer.
  previous="${home%/*}/creativefarmpedia"
  if [ "$system" = darwin ]; then previous="${home%/*}/CreativeFarmPedia"; fi
  destination=
  if [ -z "${ANIMATIONFARM_HOME:-}" ] && [ ! -e "$home" ] && [ ! -L "$previous" ] &&
     [ -x "$previous/node/$NODE/node" ] && [ -f "$previous/app/local/setup.mjs" ] &&
     grep -q '"name": "animationreelfarm"' "$previous/app/source/package.json" 2>/dev/null; then
    destination=$home
    home=$previous
  fi
  home=${ANIMATIONFARM_HOME:-$home}
  case "$(uname -m)" in
    arm64 | aarch64) system=$system-arm64 ;;
    x86_64 | amd64) system=$system-x64 ;;
    *) stop "This computer has a processor that the app does not run on: $(uname -m)" ;;
  esac
  # A terminal under Rosetta says x86_64 on a Mac with an Apple chip.
  if [ "$system" = darwin-x64 ] && [ "$(sysctl -n hw.optional.arm64 2>/dev/null || true)" = 1 ]; then system=darwin-arm64; fi

  node="$home/node/$NODE/node"
  if [ "${1:-}" = --remove ]; then
    [ -x "$node" ] || stop 'AnimationFarm is not on this computer.'
    exec "$node" "$home/app/local/setup.mjs" --remove
  fi

  case "$system" in
    darwin-arm64) want=3c50870c74752340f1413be9b5005f1b1d71dbbe8e1a890a9425568614a75b5b ;;
    darwin-x64) want=c31d8e8e0312aa534472f9bbc08745cc00df11ec32038a29a52c34a486478741 ;;
    linux-arm64) want=c43161714546e5d65752727747aa2cec49248b03429bc26d406a8c1b097cee85 ;;
    linux-x64) want=041b90ba23e6cdf953295aa9eb437e4eba1e161eb492d52b63c1860ae428a463 ;;
  esac

  printf '\n  AnimationFarm\n\n'
  mkdir -p "$home"
  new="$home/app.new"
  rm -rf "$new"
  mkdir -p "$new"
  trap 'rm -rf "$new"' EXIT

  if [ ! -x "$node" ]; then
    say 'Getting Node.js, which runs the app'
    name="node-$NODE-$system"
    get "https://nodejs.org/dist/$NODE/$name.tar.gz" "$new/node.tar.gz"
    [ "$(sum "$new/node.tar.gz")" = "$want" ] || stop 'The download of Node.js was damaged. Run the command again.'
    tar -xzf "$new/node.tar.gz" -C "$new" "$name/bin/node"
    mkdir -p "$home/node/$NODE"
    mv "$new/$name/bin/node" "$node"
  fi

  say 'Getting the app'
  get "$RELEASE/SHA256SUMS" "$new/SHA256SUMS"
  get "$RELEASE/$APP" "$new/$APP"
  want=$(grep " \*\{0,1\}$APP\$" "$new/SHA256SUMS" | cut -d ' ' -f 1)
  [ -n "$want" ] && [ "$(sum "$new/$APP")" = "$want" ] || stop 'The download of the app was damaged. Run the command again.'
  tar -xzf "$new/$APP" -C "$new"
  [ -f "$new/AnimationFarm/local/setup.mjs" ] || stop 'The app is incomplete. Run the command again.'

  # An older version can still be running.
  if [ -f "$home/app/local/open.mjs" ]; then "$node" "$home/app/local/open.mjs" --stop || true; fi
  if [ -n "$destination" ]; then
    [ ! -e "$destination" ] || stop 'The destination now exists. Run the command again.'
    mv "$home" "$destination"
    home=$destination
    node="$home/node/$NODE/node"
    new="$home/app.new"
    set -- "$@" --upgraded
  fi
  rm -rf "$home/app"
  mv "$new/AnimationFarm" "$home/app"
  rm -rf "$new"
  trap - EXIT
  "$node" "$home/app/local/setup.mjs" "$@" </dev/null
}

# The last line, so that nothing runs when only a part of this file arrived.
main "$@"
