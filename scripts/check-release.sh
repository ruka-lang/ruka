#!/bin/sh
# Checks that what `scripts/package.sh` packed for this machine can be installed
# and used: `install.sh` installs the toolchain from `dist/` into a folder of its
# own, as it would from a published release, the `ruka` it installed builds and runs
# a program, and `ruka self` installs, uses and removes another version, which a
# package that needs it is handed to. On Linux, run it on each of the two machines,
# or in Docker with `scripts/linux.sh`, where `curl` must be installed first.
#
# Nothing outside a temporary folder is touched, and nothing is fetched from the
# network: the releases are those in `dist/`, and the other version is the same
# toolchain under another number.
#
# Usage: scripts/check-release.sh
#
# Author: Devon James Webb <clake.dw@gmail.com>
# Created: 2026-12-08

set -eu

repository=$(cd "$(dirname "$0")/.." && pwd)

case "$(uname -sm)" in
    "Darwin arm64") platform=aarch64-macos ;;
    "Linux aarch64") platform=aarch64-linux ;;
    "Linux x86_64") platform=x86_64-linux ;;
    *)
        echo "there are no releases for $(uname -s) on $(uname -m)" >&2

        exit 1
        ;;
esac

version=$(sed -n 's/^const number = "\(.*\)"$/\1/p' "$repository/src/version.ruka")
archive="ruka-$version-$platform.tar.gz"

if [ ! -f "$repository/dist/$archive" ]; then
    echo "there is no $archive in dist/: pack it with scripts/package.sh" >&2

    exit 1
fi

work=$(mktemp -d "${TMPDIR:-/tmp}/ruka-release-XXXXXX")
trap 'rm -rf "${work:?}"' EXIT

# Ends the check when a text is not what it should be.
expect() {
    if [ "$3" != "$2" ]; then
        echo "$1 gave:" >&2
        echo "$3" >&2
        echo "and not:" >&2
        echo "$2" >&2

        exit 1
    fi
}

# The releases as they are published, each under its tag: this one, and a newer one
# that is the same toolchain. The address of the latest is that of its tag.
newer=99.0.0
newer_archive="ruka-$newer-$platform.tar.gz"
releases="$work/releases"

mkdir -p "$releases/v$version" "$releases/v$newer" "$releases/tag" "$work/program/src"
cp "$repository/dist/$archive" "$repository/dist/$archive.sha256" "$releases/v$version/"
cp "$repository/dist/$archive" "$releases/v$newer/$newer_archive"
sed "s/$archive/$newer_archive/" "$repository/dist/$archive.sha256" > "$releases/v$newer/$newer_archive.sha256"
touch "$releases/tag/v$version"

cat > "$releases/releases.json" <<RELEASES
[
    { "tag_name": "v$version", "prerelease": false, "assets": [{ "name": "$archive" }] },
    { "tag_name": "v$newer", "prerelease": false, "assets": [{ "name": "$newer_archive" }] },
    { "tag_name": "seed-1", "prerelease": true, "assets": [{ "name": "$archive" }] }
]
RELEASES

export RUKA_HOME="$work/home"
export RUKA_LATEST="file://$releases/tag/v$version"
export RUKA_DOWNLOADS="file://$releases"
export RUKA_RELEASES="file://$releases/releases.json"

# What it prints goes to a file, so it asks nothing and changes no start file.
sh "$repository/install.sh" > "$work/installed.txt"

installed="$RUKA_HOME/current/bin/ruka"

expect "ruka version" "ruka $version" "$("$installed" version)"
expect "ruka self list" "$version  (in use)" "$("$installed" self list)"
expect "ruka self install" "$newer
$version  (in use)

install one with ruka self install <version>" "$("$installed" self install)"

cat > "$work/program/src/main.ruka" <<'PROGRAM'
const std = $import("std")

const main = () {
    std.console.out.println("built by an installed ruka")
}
PROGRAM

# Writes the manifest of the program, with the versions of Ruka that build it.
write_manifest() {
    cat > "$work/program/package.ruka" <<PACKAGE
const package = { name = "hello", version = "0.1.0", ruka = $1 }
const build = { program = "src/main.ruka" }
PACKAGE
}

write_manifest "#min(\"$version\")"
expect "the program the installed ruka built" "built by an installed ruka" \
    "$(cd "$work/program" && "$installed" run)"

if "$installed" self remove "$version" > /dev/null 2>&1; then
    echo "ruka self remove removed the version in use" >&2

    exit 1
fi

"$installed" self update > /dev/null
expect "ruka self list" "$newer  (in use)
$version" "$("$installed" self list)"

"$installed" self use "$version" > /dev/null
"$installed" self remove "$newer" > /dev/null
expect "ruka self list" "$version  (in use)" "$("$installed" self list)"

# A `ruka` that only says what it was given stands for a newer one, to see that a
# package that needs it is handed over, with the words and the exit code as they are.
stand_in="$RUKA_HOME/toolchains/$newer/bin/ruka"
mkdir -p "$(dirname "$stand_in")"
printf '#!/bin/sh\necho "%s was given $*"\nexit 3\n' "$newer" > "$stand_in"
chmod +x "$stand_in"

write_manifest "#exact(\"$newer\")"

code=0
said=$(cd "$work/program" && "$installed" build --new-option) || code=$?

expect "a package that needs ruka $newer" "$newer was given build --new-option, and ended with 3" \
    "$said, and ended with $code"

echo "ruka $version installs from dist/, builds a program that runs, and keeps other versions beside it"
