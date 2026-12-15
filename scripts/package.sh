#!/bin/sh
# Packs what a release of Ruka holds into `dist/` at the top of the repository,
# for each target there are releases for:
#
#     ruka-<version>-<target>.tar.gz          the toolchain: bin/ruka, std/, runtime/
#     ruka-<version>-<target>.tar.gz.sha256   its SHA-256, as `shasum` writes one
#     rukaup-<target>                         the toolchain manager
#
# The targets are aarch64-macos, aarch64-linux and x86_64-linux. `bin/ruka` builds
# every one of them, on whatever machine this runs on, since the compiler gives the
# same bytes on any machine. The tool is built from `src/main.ruka` and `rukaup`
# from `rukaup/main.ruka`, written so: a path to the source is put in the program,
# so every machine names them the same way and builds the same bytes. The version
# is the one in `src/version.ruka`, so build `bin/ruka` first with
# `scripts/build.sh`.
#
# Usage: scripts/package.sh
#
# Author: Devon James Webb <clake.dw@gmail.com>
# Created: 2026-12-08

set -eu

repository=$(cd "$(dirname "$0")/.." && pwd)
targets="aarch64-macos aarch64-linux x86_64-linux"
version=$(sed -n 's/^const number = "\(.*\)"$/\1/p' "$repository/src/version.ruka")

if [ -z "$version" ]; then
    echo "no version was found in src/version.ruka" >&2

    exit 1
fi

if [ ! -x "$repository/bin/ruka" ]; then
    echo "there is no bin/ruka to pack with: build it with scripts/build.sh" >&2

    exit 1
fi

built=$("$repository/bin/ruka" version)

if [ "$built" != "ruka $version" ]; then
    echo "bin/ruka says it is $built, and src/version.ruka says $version:" >&2
    echo "build it again with scripts/build.sh" >&2

    exit 1
fi

# macOS has `shasum`, and Linux `sha256sum`, which write the same lines.
if command -v shasum > /dev/null; then
    checksum="shasum -a 256"
else
    checksum="sha256sum"
fi

work=$(mktemp -d "${TMPDIR:-/tmp}/ruka-package-XXXXXX")
trap 'rm -rf "$work"' EXIT

distribution="$repository/dist"

rm -rf "$distribution"
mkdir -p "$distribution"

for target in $targets; do
    archive="ruka-$version-$target.tar.gz"
    toolchain="$work/$target/toolchain"

    mkdir -p "$toolchain/bin"

    # `ruka build` leaves a program for a target under the folder it is run from,
    # in a folder of the target's name.
    (cd "$repository" && bin/ruka build --release --target "$target" src/main.ruka)
    cp "$repository/.ruka/build/$target/release/main" "$toolchain/bin/ruka"

    # The toolchain is the three folders at the top of the archive, with nothing
    # above them, so it unpacks straight into the folder a version is kept in. What
    # macOS keeps beside a file is left out, which Linux's `tar` warns of.
    cp -R "$repository/std" "$toolchain/std"
    cp -R "$repository/runtime" "$toolchain/runtime"
    COPYFILE_DISABLE=1 tar --no-xattrs -czf "$distribution/$archive" -C "$toolchain" bin std runtime

    (cd "$distribution" && $checksum "$archive" > "$archive.sha256")

    # Both are called `main`, so each is copied out before the next is built.
    (cd "$repository" && bin/ruka build --release --target "$target" rukaup/main.ruka)
    cp "$repository/.ruka/build/$target/release/main" "$distribution/rukaup-$target"
done

echo "packed ruka $version for $targets into $distribution:"
ls "$distribution"
