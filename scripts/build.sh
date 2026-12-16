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
# With no `bin/ruka`, the seed is fetched: the toolchain of a release, named
# below, which is a version or a seed published between versions. Each release
# is built from the one before it, so the releases are the chain. The seed builds
# the first program with the `std` and the runtime it was released with, since this
# source's `std` may use what only a newer compiler knows; the programs after it use
# this source's.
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

# The release whose `ruka` is the seed, by its tag: `v` and a version, or `seed-`
# and a number for a seed published between versions. It is raised once that
# release is published, so the source may use what its compiler knows.
seed_release="seed-5"

# The version the seed's archives are named with. A seed between versions is
# named with the version it was built toward.
seed_version="0.6.0"

# The seed is the release's toolchain for this machine. There is none for a
# machine the releases do not cover, and the fetch says so.
case "$(uname -sm)" in
    "Darwin arm64") machine=aarch64-macos ;;
    "Linux aarch64") machine=aarch64-linux ;;
    "Linux x86_64") machine=x86_64-linux ;;
    *) machine=unknown ;;
esac

seed_archive="ruka-$seed_version-$machine.tar.gz"
seed_address="https://github.com/ruka-lang/ruka/releases/download/$seed_release/$seed_archive"

repository=$(cd "$(dirname "$0")/.." && pwd)
installed="$repository/bin/ruka"

# Where `ruka build` leaves the program it makes of `src/main.ruka`, in the package's folder.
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

# Fetches the seed's toolchain into the folder given: its `ruka`, which looks for
# `std` and the runtime beside its own folder, and the `std` and the runtime it
# was released with.
fetch_seed() {
    target=$1

    mkdir -p "$work/fetched" "$target"

    fetch "$seed_address" "$work/fetched/$seed_archive"
    fetch "$seed_address.sha256" "$work/fetched/$seed_archive.sha256"

    # macOS has `shasum`, and Linux `sha256sum`, which read the same lines.
    checksum="shasum -a 256"

    if ! command -v shasum > /dev/null; then
        checksum=sha256sum
    fi

    if ! (cd "$work/fetched" && $checksum -c "$seed_archive.sha256" > /dev/null); then
        echo "the seed that was fetched is not the one that was published:" >&2
        echo "$seed_archive does not match its SHA-256" >&2

        exit 1
    fi

    tar -xzf "$work/fetched/$seed_archive" -C "$target"
    chmod +x "$target/bin/ruka"
}

# The compiler that builds the first program: the one in `bin/`, or the seed.
starting="$installed"

if [ "$from_seed" = true ]; then
    echo "the seed $seed_release is fetched, and builds in place of bin/ruka"

    fetch_seed "$work/seed"
    starting="$work/seed/bin/ruka"
elif [ ! -x "$installed" ]; then
    echo "there is no bin/ruka, so the seed $seed_release is fetched"

    fetch_seed "$work/seed"
    starting="$work/seed/bin/ruka"
fi

# Builds the tool's source with the compiler given, in a folder of its own that has
# the package's manifest and source by links, so that what is built goes there, and
# leaves a toolchain folder there for the program it made: the program is run from
# its own folder, so that a tool that turns out wrong never takes the place of one
# that works.
build_stage() {
    compiler=$1
    stage=$2

    mkdir -p "$work/$stage/build" "$work/$stage/toolchain/bin"
    ln -s "$repository/src" "$work/$stage/build/src"

    # seed-5 reads `ruka = "0.6.0"` in a manifest, and not yet `#min("0.6.0")`, so it is
    # given a copy in that form. The next seed reads the manifest as it is.
    if [ "$compiler" = "$work/seed/bin/ruka" ]; then
        sed 's/ruka = #min(\(".*"\))/ruka = \1/' "$repository/package.ruka" > "$work/$stage/build/package.ruka"
    else
        ln -s "$repository/package.ruka" "$work/$stage/build/package.ruka"
    fi

    if ! (cd "$work/$stage/build" && "$compiler" build src/main.ruka); then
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
