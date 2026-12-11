#!/bin/sh
# Checks that what `scripts/package.sh` packed on several machines is the same: for
# each target, the `ruka` in its archive and its `rukaup`, byte for byte, since the
# compiler gives the same output on any machine. The archives themselves are not
# compared, since they keep when each file in them was written.
#
# Usage: scripts/compare-packs.sh <dist> <dist> [dist…]
#
# Author: Devon James Webb <clake.dw@gmail.com>
# Created: 2026-12-11

set -eu

if [ $# -lt 2 ]; then
    echo "usage: scripts/compare-packs.sh <dist> <dist> [dist…]" >&2

    exit 2
fi

targets="aarch64-macos aarch64-linux x86_64-linux"
first=$1

work=$(mktemp -d "${TMPDIR:-/tmp}/ruka-compare-XXXXXX")
trap 'rm -rf "$work"' EXIT

# The `ruka` in a folder's archive for a target, unpacked into a folder of its own.
unpacked() {
    folder=$1
    target=$2
    place="$work/$(echo "$folder" | tr '/' '_')/$target"

    mkdir -p "$place"

    for archive in "$folder"/ruka-*-"$target".tar.gz; do
        if [ ! -f "$archive" ]; then
            echo "$folder has no archive for $target" >&2

            exit 1
        fi

        tar -xzf "$archive" -C "$place" bin/ruka
    done

    echo "$place/bin/ruka"
}

failed=0

for target in $targets; do
    expected_tool=$(unpacked "$first" "$target")

    for folder in "$@"; do
        [ "$folder" = "$first" ] && continue

        if ! cmp -s "$expected_tool" "$(unpacked "$folder" "$target")"; then
            echo "the ruka for $target in $folder is not the one in $first" >&2
            failed=1
        fi

        if ! cmp -s "$first/rukaup-$target" "$folder/rukaup-$target"; then
            echo "the rukaup for $target in $folder is not the one in $first" >&2
            failed=1
        fi
    done
done

if [ "$failed" -eq 0 ]; then
    echo "every folder packed the same ruka and rukaup for $targets"
fi

exit "$failed"
