#!/bin/sh
# Installs Ruka: fetches `rukaup`, the toolchain manager, and has it install the
# newest toolchain. Everything goes under `~/.ruka`, or the folder `RUKA_HOME` names.
#
#     curl --fail --silent --show-error --location \
#         https://raw.githubusercontent.com/ruka-lang/ruka/main/install.sh | sh
#
# Run it again to fetch a newer `rukaup`. To take Ruka off a machine, delete the
# folder and the line that puts it on the PATH.
#
# Author: Devon James Webb <clake.dw@gmail.com>
# Created: 2026-12-08

set -eu

home="${RUKA_HOME:-$HOME/.ruka}"
manager="https://github.com/ruka-lang/ruka/releases/latest/download/rukaup-aarch64-macos"

if [ "$(uname -s)" != "Darwin" ] || [ "$(uname -m)" != "arm64" ]; then
    echo "Ruka is released only for macOS on Apple silicon so far," >&2
    echo "and this machine is $(uname -s) on $(uname -m)." >&2

    exit 1
fi

mkdir -p "$home/bin"

echo "fetching rukaup into $home/bin"

# It is fetched beside where it goes and moved into place, so a fetch that fails
# part way never leaves half a program there.
if ! curl --fail --silent --show-error --location --output "$home/bin/rukaup.new" "$manager"; then
    rm -f "$home/bin/rukaup.new"
    echo "rukaup could not be fetched from $manager" >&2

    exit 1
fi

chmod +x "$home/bin/rukaup.new"
mv -f "$home/bin/rukaup.new" "$home/bin/rukaup"

"$home/bin/rukaup" install
