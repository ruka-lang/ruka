#!/bin/sh
# Installs Ruka: fetches the `rukaup` for this machine, the toolchain manager, and
# has it install the newest toolchain. Everything goes under `~/.ruka`, or the
# folder `RUKA_HOME` names. There are releases for macOS on Apple silicon, and for
# Linux with glibc on aarch64 and x86-64.
#
#     curl -fsSL https://raw.githubusercontent.com/ruka-lang/ruka/main/install.sh | sh
#
# Run it again to fetch a newer `rukaup`. To take Ruka off a machine, delete the
# folder and the line that puts it on the PATH.
#
# Author: Devon James Webb <clake.dw@gmail.com>
# Created: 2026-12-08

set -eu

home="${RUKA_HOME:-$HOME/.ruka}"

# Linux names the processor aarch64 and macOS arm64.
case "$(uname -s) $(uname -m)" in
    "Darwin arm64") platform=aarch64-macos ;;
    "Linux aarch64") platform=aarch64-linux ;;
    "Linux x86_64") platform=x86_64-linux ;;
    *)
        echo "Ruka is released for macOS on Apple silicon, and for Linux on aarch64" >&2
        echo "and x86-64, and this machine is $(uname -s) on $(uname -m)." >&2

        exit 1
        ;;
esac

manager="https://github.com/ruka-lang/ruka/releases/latest/download/rukaup-$platform"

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
