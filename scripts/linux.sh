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
# With `--oldest` the container has the oldest glibc a program must run with (2.35),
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
        image=ubuntu:22.04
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

# Packages are fetched with `git`, which the image does not have, so it is added to one of
# our own. Docker keeps that, and builds it again only when what it is made from changes.
# An image is kept by its name alone, whichever platform it was fetched for last, so the
# platform is in the name, and is always given.
with_git="ruka-$(echo "$image-$platform" | tr ':/' '--')"

docker build --quiet --platform "$platform" --tag "$with_git" - > /dev/null <<IMAGE
FROM $image
RUN apt-get update && apt-get install --yes --no-install-recommends git
IMAGE

exec docker run --rm --interactive --init --platform "$platform" \
    --volume "$repository:$repository" --workdir "$PWD" "$with_git" "$@"
