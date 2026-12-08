#!/bin/sh
# Builds the native `ruka` into `bin/` at the top of the repository, beside `std/`
# and `runtime/`, which is where the tool looks for them.
#
# The `ruka` already in `bin/` builds the tool's source, which gives a first
# program: the new compiler, as the old one compiles it. That program builds the
# same source, and what it gives builds it once more. The last two are the new
# compiler as the new compiler compiles it, and are installed only when they are
# the same byte for byte: a compiler that does not reproduce itself has a mistake
# in it, and is not worth keeping.
#
# With no `bin/ruka`, the seed is fetched: a `ruka` published for this purpose,
# which is the first link of the chain.
#
# Usage: scripts/build.sh
#
# Author: Devon James Webb <clake.dw@gmail.com>
# Created: 2026-12-08

set -eu

# The release the seed is published under. It is raised when the tool's source
# starts to need a compiler newer than the seed.
seed_release="seed-1"
seed_address="https://github.com/ruka-lang/ruka/releases/download/$seed_release/ruka-aarch64-macos"

repository=$(cd "$(dirname "$0")/.." && pwd)
tool_source="$repository/src/main.ruka"
installed="$repository/bin/ruka"

# Where `ruka build` leaves the program it makes, under the folder it is run from.
built_program=".ruka/build/main"

if [ ! -x "$installed" ]; then
    echo "there is no bin/ruka, so the seed $seed_release is fetched"

    mkdir -p "$repository/bin"

    if ! curl --fail --silent --show-error --location --output "$installed" "$seed_address"; then
        rm -f "$installed"
        echo "the seed could not be fetched from $seed_address" >&2
        echo "put a ruka that can build this source at bin/ruka, and build again" >&2

        exit 1
    fi

    chmod +x "$installed"
fi

work=$(mktemp -d "${TMPDIR:-/tmp}/ruka-build-XXXXXX")
trap 'rm -rf "$work"' EXIT

# Builds the tool's source with the compiler given, in a folder of its own, and
# leaves a toolchain folder there for the program it made: the program is run from
# its own folder, so that a tool that turns out wrong never takes the place of one
# that works.
build_stage() {
    compiler=$1
    stage=$2

    mkdir -p "$work/$stage/build" "$work/$stage/toolchain/bin"

    if ! (cd "$work/$stage/build" && "$compiler" build "$tool_source"); then
        echo "$stage did not build, so bin/ruka is left as it was" >&2

        exit 1
    fi

    cp "$work/$stage/build/$built_program" "$work/$stage/toolchain/bin/ruka"
    ln -s "$repository/std" "$work/$stage/toolchain/std"
    ln -s "$repository/runtime" "$work/$stage/toolchain/runtime"
}

build_stage "$installed" first
build_stage "$work/first/toolchain/bin/ruka" second
build_stage "$work/second/toolchain/bin/ruka" third

if ! cmp -s "$work/second/toolchain/bin/ruka" "$work/third/toolchain/bin/ruka"; then
    echo "the program ruka built of itself is not the program that built it," >&2
    echo "so bin/ruka is left as it was" >&2

    exit 1
fi

# The tool that worked is kept beside the new one, to go back to. The system keeps
# what it knows of a signed program with the file itself, so each is written as a
# new file, never over an old one.
rm -f "$installed.previous"
cp "$installed" "$installed.previous"
rm -f "$installed"
cp "$work/third/toolchain/bin/ruka" "$installed"

size=$(wc -c < "$installed" | tr -d ' ')

echo "ruka built itself twice and the two are the same, $size bytes: wrote $installed"
