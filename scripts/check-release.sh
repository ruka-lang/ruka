#!/bin/sh
# Checks that what `scripts/package.sh` packed for this machine can be installed
# and used: `rukaup` installs the toolchain from `dist/` into a folder of its own,
# as it would from a published release, and the `ruka` it installed builds and runs
# a program. On Linux, run it on each of the two machines, or in Docker with
# `scripts/linux.sh`, where `curl` must be installed first.
#
# Nothing outside a temporary folder is touched, and nothing is fetched from the
# network: `rukaup` is pointed at `dist/` in place of the published releases.
#
# Usage: scripts/check-release.sh
#
# Author: Devon James Webb <clake.dw@gmail.com>
# Created: 2026-12-08

set -eu

repository=$(cd "$(dirname "$0")/.." && pwd)

case "$(uname -sm)" in
    "Darwin arm64") platform=aarch64-macos ;;
    "Linux aarch64") platform=aarch64-linux ;;
    "Linux x86_64") platform=x86_64-linux ;;
    *)
        echo "there are no releases for $(uname -s) on $(uname -m)" >&2

        exit 1
        ;;
esac

version=$(sed -n 's/^const number = "\(.*\)"$/\1/p' "$repository/src/version.ruka")
manager="$repository/dist/rukaup-$platform"

if [ ! -x "$manager" ]; then
    echo "there is no rukaup for $platform in dist/: pack it with scripts/package.sh" >&2

    exit 1
fi

work=$(mktemp -d "${TMPDIR:-/tmp}/ruka-release-XXXXXX")
trap 'rm -rf "$work"' EXIT

# The releases as they are published: each under its tag, and a description of
# the newest that names its tag.
mkdir -p "$work/releases/v$version" "$work/program"
cp "$repository/dist/ruka-$version-$platform.tar.gz" "$work/releases/v$version/"
cp "$repository/dist/ruka-$version-$platform.tar.gz.sha256" "$work/releases/v$version/"
echo "{\"tag_name\": \"v$version\"}" > "$work/releases/latest.json"

export RUKA_HOME="$work/home"
export RUKAUP_DOWNLOADS="file://$work/releases"
export RUKAUP_LATEST="file://$work/releases/latest.json"

"$manager" install > /dev/null

listed=$("$manager" list)

if [ "$listed" != "$version (in use)" ]; then
    echo "rukaup list gave \"$listed\" after installing $version" >&2

    exit 1
fi

installed="$RUKA_HOME/current/bin/ruka"
said=$("$installed" version)

if [ "$said" != "ruka $version" ]; then
    echo "the installed ruka says it is \"$said\", not ruka $version" >&2

    exit 1
fi

cat > "$work/program/hello.ruka" <<'PROGRAM'
const std = $import("std")

const main = () {
    std.console.out.println("built by an installed ruka")
}
PROGRAM

(cd "$work/program" && "$installed" build hello.ruka)

printed=$("$work/program/.ruka/build/hello")

if [ "$printed" != "built by an installed ruka" ]; then
    echo "the program the installed ruka built printed \"$printed\"" >&2

    exit 1
fi

"$manager" remove "$version" > /dev/null

if [ -e "$RUKA_HOME/toolchains/$version" ]; then
    echo "rukaup remove left $RUKA_HOME/toolchains/$version behind" >&2

    exit 1
fi

echo "ruka $version installs from dist/, builds a program that runs, and is removed again"
