#!/bin/sh
# Packs what a release of Ruka holds into `dist/` at the top of the repository:
#
#     ruka-<version>-aarch64-macos.tar.gz          the toolchain: bin/ruka, std/, runtime/
#     ruka-<version>-aarch64-macos.tar.gz.sha256   its SHA-256, as `shasum` writes one
#     rukaup-aarch64-macos                         the toolchain manager
#
# The version is the one in `src/version.ruka`. The `ruka` that is packed is the
# one in `bin/`, so build it first with `scripts/build.sh`.
#
# Usage: scripts/package.sh
#
# Author: Devon James Webb <clake.dw@gmail.com>
# Created: 2026-12-08

set -eu

repository=$(cd "$(dirname "$0")/.." && pwd)
platform="aarch64-macos"
version=$(sed -n 's/^const number = "\(.*\)"$/\1/p' "$repository/src/version.ruka")

if [ -z "$version" ]; then
    echo "no version was found in src/version.ruka" >&2

    exit 1
fi

if [ ! -x "$repository/bin/ruka" ]; then
    echo "there is no bin/ruka to pack: build it with scripts/build.sh" >&2

    exit 1
fi

built=$("$repository/bin/ruka" version)

if [ "$built" != "ruka $version" ]; then
    echo "bin/ruka says it is $built, and src/version.ruka says $version:" >&2
    echo "build it again with scripts/build.sh" >&2

    exit 1
fi

work=$(mktemp -d "${TMPDIR:-/tmp}/ruka-package-XXXXXX")
trap 'rm -rf "$work"' EXIT

distribution="$repository/dist"
archive="ruka-$version-$platform.tar.gz"

rm -rf "$distribution"
mkdir -p "$distribution" "$work/toolchain/bin"

# The toolchain is the three folders at the top of the archive, with nothing above
# them, so it unpacks straight into the folder a version is kept in.
cp "$repository/bin/ruka" "$work/toolchain/bin/ruka"
cp -R "$repository/std" "$work/toolchain/std"
cp -R "$repository/runtime" "$work/toolchain/runtime"
tar -czf "$distribution/$archive" -C "$work/toolchain" bin std runtime

(cd "$distribution" && shasum -a 256 "$archive" > "$archive.sha256")

# `ruka build` leaves the program under the folder it is run from.
mkdir -p "$work/manager"
(cd "$work/manager" && "$repository/bin/ruka" build "$repository/rukaup/main.ruka")
cp "$work/manager/.ruka/build/main" "$distribution/rukaup-$platform"

echo "packed ruka $version for $platform into $distribution:"
ls "$distribution"
