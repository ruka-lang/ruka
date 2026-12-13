#!/bin/sh
#
# Runs every test of this repository: the tool's own, under `src` and `tests`, which
# `ruka test` runs when it is given nothing, then those of `std`, the runtime and
# `rukaup`, which it runs when it is given their folders. A run that fails does not
# stop the ones after it.
#
# Usage: scripts/test.sh [ruka]
#
# The tool is `bin/ruka` when none is given.
#
# Author: Devon James Webb <clake.dw@gmail.com>
# Created: 2026-12-12

set -u

if [ $# -gt 1 ]; then
    echo "usage: scripts/test.sh [ruka]" >&2
    exit 2
fi

ruka=${1:-bin/ruka}

cd "$(dirname "$0")/.."

failed=0

"$ruka" test || failed=1

for folder in std runtime rukaup; do
    "$ruka" test "$folder" || failed=1
done

exit "$failed"
