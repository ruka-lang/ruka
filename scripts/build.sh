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
# With no `bin/ruka`, the seed is fetched: the `ruka` of a release, named below.
# Each release is built from the one before it, so the releases are the chain.
#
# With `--from-seed` the seed is fetched and builds the first program even when
# there is a `bin/ruka`. That is how a fresh clone and the pull request check
# build, so it finds source the seed cannot compile rightly, which a build that
# starts from a newer `bin/ruka` does not.
#
# Usage: scripts/build.sh [--from-seed]
#
# Author: Devon James Webb <clake.dw@gmail.com>
# Created: 2026-12-08

set -eu

# The release whose `ruka` is the seed. It is raised to a release once that
# release is published, so the source may use what its compiler knows.
seed_version="0.1.0"
seed_release="v$seed_version"
seed_archive="ruka-$seed_version-aarch64-macos.tar.gz"
seed_address="https://github.com/ruka-lang/ruka/releases/download/$seed_release/$seed_archive"

repository=$(cd "$(dirname "$0")/.." && pwd)
tool_source="$repository/src/main.ruka"
installed="$repository/bin/ruka"

# Where `ruka build` leaves the program it makes, under the folder it is run from.
built_program=".ruka/build/main"

from_seed=false

case "${1:-}" in
    "") ;;
    --from-seed) from_seed=true ;;
    *)
        echo "usage: scripts/build.sh [--from-seed]" >&2

        exit 1
        ;;
esac

work=$(mktemp -d "${TMPDIR:-/tmp}/ruka-build-XXXXXX")
trap 'rm -rf "$work"' EXIT

# Fetches a file of the seed's release to the path given.
fetch() {
    if ! curl --fail --silent --show-error --location --output "$2" "$1"; then
        echo "the seed could not be fetched from $1" >&2
        echo "put a ruka that can build this source at bin/ruka, and build again" >&2

        exit 1
    fi
}

# Fetches the seed to the path given, as a program that can be run. The release
# holds a toolchain, of which only the `ruka` is wanted: `std` and the runtime
# are those of this source.
fetch_seed() {
    target=$1

    mkdir -p "$work/fetched/toolchain" "$(dirname "$target")"

    fetch "$seed_address" "$work/fetched/$seed_archive"
    fetch "$seed_address.sha256" "$work/fetched/$seed_archive.sha256"

    if ! (cd "$work/fetched" && shasum -a 256 -c "$seed_archive.sha256" > /dev/null); then
        echo "the seed that was fetched is not the one that was published:" >&2
        echo "$seed_archive does not match its SHA-256" >&2

        exit 1
    fi

    tar -xzf "$work/fetched/$seed_archive" -C "$work/fetched/toolchain" bin/ruka
    cp "$work/fetched/toolchain/bin/ruka" "$target"
    chmod +x "$target"
}

# The compiler that builds the first program: the one in `bin/`, or the seed.
starting="$installed"

if [ "$from_seed" = true ]; then
    echo "the seed $seed_release is fetched, and builds in place of bin/ruka"

    # The seed looks for `std` and the runtime beside its own folder, as any does.
    starting="$work/seed/bin/ruka"

    fetch_seed "$starting"
    ln -s "$repository/std" "$work/seed/std"
    ln -s "$repository/runtime" "$work/seed/runtime"
elif [ ! -x "$installed" ]; then
    echo "there is no bin/ruka, so the seed $seed_release is fetched"

    fetch_seed "$installed"
fi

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

build_stage "$starting" first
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
if [ -x "$installed" ]; then
    rm -f "$installed.previous"
    cp "$installed" "$installed.previous"
    rm -f "$installed"
fi

mkdir -p "$repository/bin"
cp "$work/third/toolchain/bin/ruka" "$installed"

size=$(wc -c < "$installed" | tr -d ' ')

echo "ruka built itself twice and the two are the same, $size bytes: wrote $installed"
