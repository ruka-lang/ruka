#!/bin/sh
#
# Runs the tests on Linux. `bin/ruka` builds the tool for the target, and that tool
# builds and runs the tests in Docker: once with the oldest glibc a program must run
# with, and once with a current one. Docker must be running.
#
# With no section every test is run, the compiler's own among them. Otherwise the
# section is one `ruka test` takes, as in `language/strings`.
#
# Usage: scripts/test-linux.sh <target> [section[/file]]
#
# Author: Devon James Webb <clake.dw@gmail.com>
# Created: 2026-12-11

set -eu

if [ $# -lt 1 ] || [ $# -gt 2 ]; then
    echo "usage: scripts/test-linux.sh <target> [section[/file]]" >&2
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
        scripts/linux.sh "$glibc" "$target" "$toolchain/bin/ruka" test || failed=1
    fi
done

exit "$failed"
