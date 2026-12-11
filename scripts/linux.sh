#!/bin/sh
#
# Runs a command on Linux, in a Docker container, with this repository where it is
# here. Docker must be running.
#
# usage: scripts/linux.sh [--oldest | --current] <target> <command> [argument…]
#
# The target is `aarch64-linux` or `x86_64-linux`. One that is not this machine's
# processor is emulated, and is slow. The command is run in the folder this is run
# from, which must be in the repository.
#
# With `--oldest` the container has the oldest glibc a program must run with (2.31),
# and with `--current`, or neither, a current one.
#
# Author: Devon James Webb <clake.dw@gmail.com>
# Created: 2026-12-11

set -eu

usage() {
    echo "usage: scripts/linux.sh [--oldest | --current] <target> <command> [argument…]" >&2
    exit 2
}

repository=$(cd "$(dirname "$0")/.." && pwd)
image=debian:stable-slim

case "${1:-}" in
    --oldest)
        image=debian:11-slim
        shift
        ;;
    --current) shift ;;
esac

[ $# -ge 2 ] || usage

case "$1" in
    aarch64-linux) platform=linux/arm64 ;;
    x86_64-linux) platform=linux/amd64 ;;
    *) usage ;;
esac

shift

# An image is kept by its name alone, whichever platform it was fetched for last, so
# the platform is always given.
exec docker run --rm --interactive --init --platform "$platform" \
    --volume "$repository:$repository" --workdir "$PWD" "$image" "$@"
