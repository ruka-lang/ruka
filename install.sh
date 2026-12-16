#!/bin/sh
# Installs Ruka: fetches a toolchain for this machine, checks it against the checksum that
# is published with it, and makes it the version in use. Everything goes under `~/.ruka`, or
# the folder `RUKA_HOME` names. There are releases for macOS on Apple silicon, and for Linux
# with glibc on aarch64 and x86-64.
#
#     curl -fsSL https://raw.githubusercontent.com/ruka-lang/ruka/main/install.sh | sh
#
# At a terminal it asks which version to install, and whether to add the line that puts
# `ruka` on the PATH to the shell's start file, or to create that file when there is none.
# Anywhere else it installs the latest and prints the line, and changes no file outside its
# folder.
#
# Once it is installed, `ruka self` installs other versions. Running this again does too,
# and mends an installed one that does not start. To take Ruka off a machine, delete the
# folder and the line in the start file.
#
# `RUKA_LATEST` and `RUKA_DOWNLOADS` name other addresses to fetch from, as
# `scripts/check-release.sh` does.
#
# Author: Devon James Webb <clake.dw@gmail.com>
# Created: 2026-12-08

set -eu

# The first version with `ruka self`, without which there is no way to change to another.
first_version=0.6.0

fail() {
    echo "$1" >&2

    exit 1
}

# Asks a question at the terminal and puts the answer in `answer`. What the script itself is
# read from may be standard input, so the answer is not read from there.
ask() {
    printf '%s' "$1" > /dev/tty
    answer=
    read -r answer < /dev/tty || true
}

# Whether a text is three numbers with dots between.
is_version() {
    printf '%s\n' "$1" | grep -Eq '^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$'
}

# Whether the version given is older than the first that can be installed.
is_too_old() {
    oldest=$(printf '%s\n%s\n' "$1" "$first_version" | sort -t . -k 1,1n -k 2,2n -k 3,3n | head -n 1)

    [ "$oldest" = "$1" ] && [ "$1" != "$first_version" ]
}

fetch() {
    curl --fail --silent --show-error --location --output "$2" "$1" || fail "$1 could not be fetched"
}

# Puts the version to install in `version`: the one that is asked for, or the latest.
choose_version() {
    # The address of the latest release leads to that of its tag, as in …/tag/v0.6.0.
    latest=$(curl --fail --silent --show-error --location --head --output /dev/null \
        --write-out '%{url_effective}' "$latest_address") ||
        fail "the latest version could not be found: $latest_address could not be reached"

    latest=${latest##*/v}

    is_version "$latest" || fail "the latest version could not be found at $latest_address"

    version=$latest

    if [ "$has_terminal" = true ]; then
        while true; do
            ask "Version to install [latest, $latest]: "
            version=${answer#v}

            if [ -z "$version" ] || [ "$version" = latest ]; then
                version=$latest

                break
            fi

            if ! is_version "$version"; then
                echo "$version is not a version: one is three numbers, as in $first_version"
            elif is_too_old "$version"; then
                echo "$version is older than $first_version, the first version this installs"
            else
                break
            fi
        done
    fi

    if is_too_old "$version"; then
        fail "the latest release, $version, is older than $first_version, the first version this installs"
    fi
}

# Fetches the toolchain, checks it, and puts it in its folder. It is unpacked elsewhere and
# moved there, so a step that fails leaves what was there before.
install_version() {
    archive="ruka-$version-$platform.tar.gz"

    mkdir -p "$home/toolchains"
    work=$(mktemp -d "$home/install-XXXXXX")
    trap 'rm -rf "${work:?}"' EXIT
    trap 'exit 1' HUP INT TERM

    echo "fetching ruka $version into $home"

    fetch "$downloads/v$version/$archive" "$work/$archive"
    fetch "$downloads/v$version/$archive.sha256" "$work/$archive.sha256"

    # macOS has `shasum`, and Linux `sha256sum`, which read the same lines.
    checksum="shasum -a 256"

    if ! command -v shasum > /dev/null; then
        checksum=sha256sum
    fi

    (cd "$work" && $checksum -c "$archive.sha256" > /dev/null 2>&1) ||
        fail "$archive is not the file that was published: it does not match its SHA-256"

    mkdir "$work/toolchain"
    tar -xzf "$work/$archive" -C "$work/toolchain" || fail "$archive could not be unpacked"

    # A toolchain that does not start here takes the place of none that does.
    "$work/toolchain/bin/ruka" version > /dev/null ||
        fail "ruka $version does not run on this machine: on Linux it needs glibc 2.35 or newer"

    rm -rf "${home:?}/toolchains/${version:?}"
    mv "$work/toolchain" "$home/toolchains/$version"

    RUKA_HOME="$home" "$home/toolchains/$version/bin/ruka" self use "$version"

    # Before 0.6.0, a program of its own did what `ruka self` does.
    if [ -e "${home:?}/bin/rukaup" ]; then
        rm -f "${home:?}/bin/rukaup"
        rmdir "${home:?}/bin" 2> /dev/null || true
        echo "removed rukaup, which ruka self takes the place of"
    fi
}

# A text with what a shell reads between double quotes written so that it does not.
quoted() {
    printf '%s' "$1" | sed 's/[\\"$`]/\\&/g'
}

# Puts the start file of the user's shell in `start_file`, or nothing when there is none, the
# one to create then in `missing_file`, and the line for it in `line`.
find_start_file() {
    shell=$(basename "${SHELL:-sh}")
    start_file=

    # The part of the folder that is the user's own is written as $HOME, since a start file
    # may be shared between machines.
    case "$home" in
        "$HOME"/*) inside="\$HOME/$(quoted "${home#"$HOME"/}")" ;;
        *) inside=$(quoted "$home") ;;
    esac

    if [ "$shell" = fish ]; then
        line="fish_add_path \"$inside/current/bin\""
        home_line="set -gx RUKA_HOME \"$inside\""
    else
        line="export PATH=\"$inside/current/bin:\$PATH\""
        home_line="export RUKA_HOME=\"$inside\""
    fi

    # `ruka self` looks in `~/.ruka` unless it is told of another folder.
    if [ "$home" != "$HOME/.ruka" ]; then
        line="$home_line
$line"
    fi

    # macOS starts bash as a login shell, which reads other files than one on Linux does.
    case "$shell $platform" in
        "zsh "*) candidates="${ZDOTDIR:-$HOME}/.zshrc" ;;
        "fish "*) candidates="${XDG_CONFIG_HOME:-$HOME/.config}/fish/config.fish" ;;
        "bash "*-macos) candidates="$HOME/.bash_profile
$HOME/.bash_login
$HOME/.profile" ;;
        "bash "*) candidates="$HOME/.bashrc
$HOME/.bash_profile
$HOME/.profile" ;;
        *) candidates="$HOME/.profile" ;;
    esac

    # A shell that reads the first of several reads this one when it is the only one.
    missing_file=$(printf '%s\n' "$candidates" | head -n 1)

    while IFS= read -r candidate; do
        if [ -f "$candidate" ]; then
            start_file=$candidate

            break
        fi
    done <<END
$candidates
END
}

# Adds the line to the file given, which is created if it is not there, or fails.
add_line() {
    mkdir -p "$(dirname "$1")" && printf '\n# Puts ruka on the PATH\n%s\n' "$line" >> "$1" || return 1

    echo "added ruka to your PATH in $1: open a new terminal to use it"
}

# Puts `ruka` on the PATH, or says how to.
add_to_path() {
    find_start_file

    case ":$PATH:" in
        *":$home/current/bin:"*)
            echo "ruka is on your PATH already"

            return
            ;;
    esac

    if [ -n "$start_file" ] && grep -v '^[[:space:]]*#' "$start_file" | grep -Fq "/${home##*/}/current/bin"; then
        echo "$start_file puts ruka on your PATH already: open a new terminal to use it"

        return
    fi

    if [ "$has_terminal" = true ] && [ -n "$start_file" ]; then
        ask "Add ruka to your PATH in $start_file? [Y/n] "

        case "$answer" in
            [nN]*) ;;
            *)
                if add_line "$start_file"; then return; fi
                ;;
        esac
    elif [ "$has_terminal" = true ]; then
        ask "$missing_file, which $shell reads as it starts, is not there. Create it and add ruka to your PATH? [y/N] "

        case "$answer" in
            [yY]*)
                if add_line "$missing_file"; then return; fi
                ;;
        esac
    fi

    echo
    echo "To put ruka on your PATH, add this to your shell's start file:"
    echo
    printf '%s\n' "$line" | sed 's/^/    /'
}

main() {
    home="${RUKA_HOME:-$HOME/.ruka}"
    home="${home%/}"
    latest_address="${RUKA_LATEST:-https://github.com/ruka-lang/ruka/releases/latest}"
    downloads="${RUKA_DOWNLOADS:-https://github.com/ruka-lang/ruka/releases/download}"

    # The folder goes on the PATH and is removed from, so it is never the top one, nor one
    # that depends on where this is run.
    case "$home" in
        /*) ;;
        *) fail "RUKA_HOME is the full path of a folder, and this is \"${RUKA_HOME:-}\"" ;;
    esac

    # Linux names the processor aarch64 and macOS arm64.
    case "$(uname -s) $(uname -m)" in
        "Darwin arm64") platform=aarch64-macos ;;
        "Linux aarch64") platform=aarch64-linux ;;
        "Linux x86_64") platform=x86_64-linux ;;
        *)
            fail "Ruka is released for macOS on Apple silicon, and for Linux on aarch64 and x86-64, \
and this machine is $(uname -s) on $(uname -m)"
            ;;
    esac

    for program in curl tar; do
        command -v "$program" > /dev/null || fail "$program was not found, and is needed to install Ruka"
    done

    # There is no one to ask when what this prints goes to a file or to another program.
    has_terminal=false

    if [ -t 1 ] && (: < /dev/tty) 2> /dev/null; then
        has_terminal=true
    fi

    choose_version
    install_version
    add_to_path
}

# It is all read before any of it runs, so a script that is cut off part way does nothing.
main
