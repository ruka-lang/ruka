#!/bin/sh
#
# Runs the tests on Linux. `bin/ruka` builds the tool for the target, and that tool
# builds and runs the tests in Docker: once with the oldest glibc a program must run
# with, and once with a current one. Docker must be running.
#
# With no path every test is run, as `scripts/test.sh` runs them, and then the tool
# builds itself in Docker, to the same bytes as the macOS tool built it. Otherwise
# only the tests under the folder or in the file the path names are run, as
# `ruka test` takes one, as in `tests/language/strings.ruka`.
#
# Usage: scripts/test-linux.sh <target> [path]
#
# Author: Devon James Webb <clake.dw@gmail.com>
# Created: 2026-12-11

set -eu

if [ $# -lt 1 ] || [ $# -gt 2 ]; then
    echo "usage: scripts/test-linux.sh <target> [path]" >&2
    exit 2
fi

target=$1

cd "$(dirname "$0")/.."

toolchain=".ruka/toolchains/$target"

bin/ruka build --target "$target" src/main.ruka

# The tool looks for `std/` and `runtime/` beside its `bin/`. The links are to this
# source's, so the tests are of what is here.
mkdir -p "$toolchain/bin"
cp ".ruka/build/$target/main" "$toolchain/bin/ruka"
ln -sfn ../../../std "$toolchain/std"
ln -sfn ../../../runtime "$toolchain/runtime"

failed=0

# A run that fails does not stop the one after it.
for glibc in --oldest --current; do
    echo "$target, glibc: ${glibc#--}"

    if [ $# -eq 2 ]; then
        scripts/linux.sh "$glibc" "$target" "$toolchain/bin/ruka" test "$2" || failed=1
    else
        scripts/linux.sh "$glibc" "$target" scripts/test.sh "$toolchain/bin/ruka" || failed=1
    fi
done

[ $# -eq 2 ] && exit "$failed"

# The tool builds itself on Linux as `scripts/build.sh` builds it anywhere, from a
# copy of the source in the container's own folder with the tool at `bin/ruka`, as
# on a Linux machine. Then it builds itself once more as the macOS tool built it
# above, from the same path, which is put in the program, and the two must be the
# same byte for byte: the compiler gives the same output on any machine.
echo "$target, the tool builds itself"

self_build='
    set -eu

    work=$(mktemp -d)

    cp -R package.ruka src std runtime scripts "$work"
    mkdir "$work/bin"
    cp "$1/bin/ruka" "$work/bin/ruka"

    cd "$work"

    scripts/build.sh
    bin/ruka build src/main.ruka

    if ! cmp -s .ruka/build/main "$OLDPWD/$1/bin/ruka"; then
        echo "what the tool built of itself here is not what the macOS tool built" >&2

        exit 1
    fi

    echo "the same as the macOS tool built for $2"
'

scripts/linux.sh "$target" sh -c "$self_build" self_build "$toolchain" "$target" || failed=1

exit "$failed"
