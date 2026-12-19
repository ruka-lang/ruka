# Toolchain

This document plans the `ruka` tool: what it does, how it is built, and the order it is built in. It records decisions as they are made.

## Goals

- **Self-hosting first.** The tool is written in Ruka. Everything before the tool can build itself is kept as small as it can be.
- **Fast.** Compile speed is the first measure of the compiler. Optimisation of the code it produces comes later.
- **Simple.** Each part uses the most direct solution that is fast enough. Code is written to be read.
- **Errors that help.** An error shows the code it is about, marks the exact place, says what is wrong in plain words, and suggests a fix when there is an obvious one. This holds most of all for code that runs at compile time, where other languages' errors are hardest to follow.

## What the tool does

One binary, `ruka`, with four jobs. Each has its own folder under `src/`.

| Job | Folder | Commands |
| --- | --- | --- |
| Compilation | `src/compiler/` | `ruka build`, `ruka run`, `ruka check` |
| Package management | `src/package/` | `ruka new`, `ruka add`, `ruka remove` |
| Testing | `src/test/` | `ruka test` |
| Language server | `src/lsp/` | `ruka lsp` |
| Versions of the tool | `src/self/` | `ruka self` |

The language server is part of the same binary, so it is always the same version as the compiler and uses the compiler's front end directly.

## Commands

| Command | Does |
| --- | --- |
| `ruka build [file]` | Compiles and writes the executable. `--target name` builds for another machine, and `--release` a [release](#build-modes). |
| `ruka run [file or program] [-- arguments]` | Builds, then runs what was built. It takes `--release` too. What follows `--` is given to the program. |
| `ruka check [file]` | Reports every error and writes nothing. |
| `ruka test [path]` | Builds and runs the tests under `src` and `tests`, or under the folder or in the file the path names, and prints the report under [Tests](#tests). |
| `ruka new name` | Makes a package in a new folder `name`, or with `--library` one for other packages to import. |
| `ruka add --git address` | Adds a dependency to the manifest and fetches it. `--path folder` adds one on this machine. |
| `ruka remove name` | Takes a dependency out of the manifest. |
| `ruka lsp` | Runs the language server, speaking to an editor over standard input and output. |
| `ruka self` | Installs versions of Ruka and says which one is in use, as [Versions of the tool](#versions-of-the-tool) says. |
| `ruka version` | Prints the version of the toolchain, as `ruka 0.1.0`. |
| `ruka help` | Prints the commands. `ruka` alone does the same. |

- **Command names are whole words.** There is no command to format code.
- **With no file, a command works on the package of the current folder,** whose `package.ruka` is there.
- **With a file, it works on that file:** `ruka run notes.ruka`, `ruka test src/circle.ruka`. A file in a `src` or a `tests` folder with a `package.ruka` beside it is in that package, and has its dependencies and settings. Any other file is on its own: it may import `std` and other files by relative path, but no other package.
- **An argument of `ruka run` that does not end in `.ruka`** names one of the package's programs, when it has more than one.
- **Everything the tool makes goes in a hidden `.ruka/` folder,** beside the manifest, or in the current folder for a lone file. `ruka build` in the package `shapes` writes `.ruka/build/shapes`; `ruka build notes.ruka` writes `.ruka/build/notes`. With `--target`, or for each of the manifest's `targets`, a program goes in a folder of the target's name, as `.ruka/build/aarch64-linux/notes`. Deleting `.ruka/` loses nothing that cannot be made again.
- **While a command works, a line on standard error shows what it is doing,** and is emptied when it is done: `reading the files`, `checking 12 of 48 files`, `lowering`, `emitting`, `writing`, and for `ruka test`, `finding what can be built`. Then, as each test runs, its line shows `..` and its name, and is written over with its result. Both are shown only on a terminal; a log or a pipe gets only what it got before.
- **The exit code** is 0 when the command did what it was asked, 1 when the code has errors or a test failed, and 2 when the command itself was wrong. `ruka run` gives the program's own exit code.

### Build modes

A program is built in one of two modes. `ruka build`, `ruka run` and `ruka test` make a **debug** build, for working on the program. `ruka build --release` and `ruka run --release` make a **release**, for those who will use it. The mode is an argument and not a setting of the manifest, since it belongs to one build and not to the project.

| | Debug | Release | Release, stripped |
| --- | --- | --- | --- |
| Names of functions | yes | yes | no |
| Source lines, for a panic's trace (0.8.0) | yes | yes | no |
| Optimisations that make building slower or code harder to debug, as they are added | no | yes | yes |

- **Both keep the rules of the language.** Overflow panics in every mode, and so does an index outside an array.
- **The names are in the system's own table of symbols,** so `lldb`, `gdb`, `sample` and `perf` show functions by name. They make the tool's own program about 3% larger, and take no time as it runs.
- **A release is stripped when the project asks,** with `strip = true` in the manifest's [`build`](#the-manifest), or with `--strip` beside `--release` for one command or a file that is in no package. It is for a program that should be as small as it can be, or should not show its functions' names. What a program prints still names its types, fields and tags, and `$caller()` and `$location` its files. `--strip` on its own is an error, since a debug build keeps its names.
- **A release does not take the place of a debug build:** it is written to `.ruka/build/release/`, and for a named target to `.ruka/build/<target>/release/`.
- **Planned with the trace of a panic, in 0.8.0:** a stripped program prints the addresses of the trace with an ID of the build, and `ruka` reads them back with a file of symbols written beside the program, in the system's own format and matched by that ID.

**Built so far:** the names, `--release` and `--strip`. Until lines or optimisations are in, a release that is not stripped is the same, byte for byte, as a debug build.

## The installed toolchain

The tool is installed as a folder, a *toolchain*, which holds the binary and the standard library as source:

```
bin/
    ruka
std/
    root.ruka
    ...
prelude/
    root.ruka
    ...
```

- **The tool finds `std` from its own place:** the `std` folder beside the `bin` folder its binary is in. `$import("std")` is `std/root.ruka` there. Nothing is searched for and nothing is configured.
- **`std` is a library, and is not in the binary.** It is ordinary Ruka source that a program imports, that a reader can open, and that the language server can jump into.
- **What the language needs in order to work comes with the compiler.** The prelude and the runtime are Ruka source in the `prelude` folder beside `std`: what every file can name, and what the tool compiles into every program it builds. No program has to import anything to get either, and a program that imports nothing still compiles and runs.
- **A toolchain is one version of both.** The binary and the `std` beside it are released together and are never mixed with those of another version. `std` stays in the same repository as the tool for the same reason.
- **The tool installs its own versions,** with `ruka self`, described next. A release holds only the toolchain folder, so installing one never fetches the repository.

## Versions of the tool

`ruka self` installs versions of Ruka, keeps several side by side, and says which one `ruka` is. It is in `src/self/`.

| Command | Does |
| --- | --- |
| `ruka self install` | Lists the versions that can be installed, the newest first, and marks those that are installed and the one in use. It installs nothing. |
| `ruka self install <version>` | Fetches a version, checks it against the SHA-256 published with it, and unpacks it. When none is in use, it becomes the one that is. |
| `ruka self use <version>` | Makes an installed version the one in use. |
| `ruka self list` | Shows the installed versions, the newest first, and marks the one in use. |
| `ruka self update` | Installs the newest version if it is not installed, and makes it the one in use. |
| `ruka self remove <version>` | Removes an installed version, which is not the one in use. |

Everything it keeps is under `~/.ruka`, or the folder `RUKA_HOME` names:

```
toolchains/
    0.6.0/          a toolchain: bin/ruka, std/ and prelude/
current             a link to the toolchain in use
default             the version in use, as text
```

- **One version is in use for the user.** `current` is a link to its toolchain, and `current/bin` is on the `PATH`, so `ruka` is that toolchain's and finds the `std` beside it as any `ruka` does. The link is written from the folder it is in, so the folder may be moved.
- **A package that another version builds is handed to it.** The manifest's [`ruka`](#the-manifest) says which versions build the package. When the one in use does not, it starts the newest installed one that does, with the same words, and ends with its exit code. It does so before it reads the words, since the other may know more of them, and says nothing of it. With none installed it is an error that gives the `ruka self install` to run: nothing is fetched by a build. Every command does this but `new`, `self`, `version` and `help`. `ruka lsp` goes by the folder the editor starts it in, and starts the other once, so after a manifest's `ruka` changes the editor has to start it again.
- **Versions before 0.6.0 are neither installed nor used,** since they have no `ruka self` to change back with. One that is there already can be removed.
- **What can be installed** is each release that GitHub lists, of the newest hundred, that is tagged with a version, is not marked as a pre-release, and has a toolchain for this machine. Marking a release as a pre-release takes it off the list. One that is named is fetched without looking at the list.
- **Only versions are released.** There is no nightly. A version is three numbers, as in `0.1.0`, and `ruka self` takes it with or without a `v`.
- **It fetches with `curl` and unpacks with `tar`,** since `std` has no networking. Each is looked for as a shell looks for it, through `/usr/bin/env`.
- **A toolchain that does not match its checksum is not installed,** and a step that fails leaves nothing behind.
- **`RUKA_RELEASES` and `RUKA_DOWNLOADS`** name other addresses to fetch the list and the files from: a copy of the releases kept elsewhere, or a folder of them as `file://` addresses, which is how this is tried without the network.

### Releases

The version is in `src/version.ruka`, and nowhere else. A release is a GitHub release of the repository tagged with the version and a `v`, as in `v0.1.0`, that holds two files for each target, `aarch64-macos`, `aarch64-linux` and `x86_64-linux`:

| File | Holds |
| --- | --- |
| `ruka-0.1.0-aarch64-linux.tar.gz` | the toolchain: `bin/ruka`, `std/` and `prelude/`, with no folder above them |
| `ruka-0.1.0-aarch64-linux.tar.gz.sha256` | its SHA-256, as `shasum` writes one |

- **`scripts/package.sh`** packs these into `dist/` for every target, with the `bin/ruka` that was built: it builds the tool for each as a release, with `--target`, on any machine, since the compiler gives the same bytes on every one. The tool is built from `src/main.ruka`, written so: a path to the source is put in the program, so every machine names it the same way and packs the same bytes. What macOS keeps beside a file is left out of the archives.
- **`scripts/check-release.sh`** has `install.sh` install what was packed for this machine into a folder of its own, builds and runs a program with the `ruka` it installed, and has `ruka self` install, use and remove another version, which a package that needs it is handed to.
- **The pull request check** (`.github/workflows/test.yml`) and the release share their jobs (`.github/workflows/check.yml`). On macOS and on each of GitHub's Linux runners, `ubuntu-24.04-arm` and `ubuntu-24.04`, side by side, the tool is built from the seed for that machine and tested, everything is packed, and the release for that machine is checked. Then `scripts/compare-packs.sh` checks that the three machines packed the same `ruka` for every target, byte for byte; the archives are not compared, since they keep when each file was written. What each machine packs is kept for a day, since only the comparison and a release's publishing read it, in the same run.
- **Pushing the tag makes the release** (`.github/workflows/release.yml`): the tag is checked against `src/version.ruka`, every target is checked as a pull request is, and only then are the six files that macOS packed published.
- **`install.sh`** at the top of the repository is the first install. It picks the toolchain for the machine by `uname`, and refuses a machine there is no release for. It asks which version to install, the latest unless another is given, then fetches it, checks it, sees that it starts, and has its `ruka self use` make it the one in use. Then it asks whether to add the line that puts `ruka` on the `PATH`, with a comment, to the start file of the user's shell: `.zshrc`, `config.fish`, the first of `.bash_profile`, `.bash_login` and `.profile` for `bash` on macOS, or of `.bashrc`, `.bash_profile` and `.profile` on Linux, and `.profile` for any other. When there is no such file, it asks whether to create it, the first of those named, and does not unless told yes. It prints the line when the answer is no, and asks nothing when the file has it. When what it prints does not go to a terminal, it installs the latest and only prints the line. Running it again installs a version anew, which mends one that does not start. It removes a `rukaup`, which did all this before 0.6.0.

## Packages

A package is a folder with a manifest, `package.ruka`, and its code in a `src` folder beside it. Packages are for building projects and for sharing code.

### The manifest

The manifest is a Ruka file of `const` declarations, each a literal: a string, a number, a bool, a tag, or a record or an array of those. It holds no calls, no imports and no arithmetic. So the tool reads a manifest without running anything, `ruka add` can rewrite it, and the manifest of a fetched package cannot run code.

```ruka
const package = {
    name = "shapes",
    version = "0.1.0",
    ruka = #min("0.6.0")
}

const build = {
    program = "src/main.ruka",
    library = "src/shapes.ruka",
    targets = ["aarch64-macos", "x86_64-linux"],
    strip = true
}

const dependencies = [
    #git({ name = "geometry", url = "https://example.com/geometry", version = "1.2.0" }),
    #path({ name = "units", folder = "../units" })
]
```

Settings that belong together are the fields of one record: `package` says what the package is, and `build` how it is built. `package` is required, and `build` may leave out any field that has a default.

| Setting | Holds |
| --- | --- |
| **`package`** | |
| `name` | The package's name, which is the name it is imported by and the name of its executable. Required. |
| `version` | Three numbers, `major.minor.patch`. Required. |
| `ruka` | The versions of Ruka that build the package: `#min("0.6.0")` for that one and any newer, or `#exact("0.6.0")` for that one alone. Required. Another version [hands the package over](#versions-of-the-tool) to one that does. The package being built chooses, so a dependency that the version chosen does not build is an error. |
| **`build`** | |
| `program` | The file a program starts in, which declares `main`. |
| `programs` | For more than one program, in place of `program`: `[{ name = "shapes", file = "src/main.ruka" }, { name = "shapes_check", file = "src/check.ruka" }]`. |
| `library` | The file whose public declarations another package gets from `$import("shapes")`. |
| `targets` | The machines `ruka build` builds for. Without it, the one it runs on. |
| `step_limit` | How many steps compile-time code may take, in place of the tool's own limit. |
| `stack_megabytes` | How many megabytes of stack the package's programs and tests reserve for themselves, from 1 to 65535. Without it, they use what the system gives, most often 8 MB. Each task's stack is as large. |
| `strip` | Whether a release leaves out the names of its functions, as [Build modes](#build-modes) says. Without it, `false`. |
| **`dependencies`** | The packages this one imports, as an array. |

A package has a `program`, a `library`, or both, and says which file in `src` each starts in. Files within a package import each other by relative path.

A name, of a package or a program, is letters, digits, `_` and `-`, and starts with a letter. It is not `std`, `raw` or `host`, which `$import` gives something else for, nor `release` or a target's name, which are folders that builds are written to. What a manifest does not have, misspelled or not, is an error that says what it has.

**Built so far:** the manifest is read and all of it is checked, in `src/package/manifest.ruka`, and `ruka build`, `ruka run`, `ruka check` and `ruka test` follow it, whether they are given a file of the package or nothing. `ruka check` finds the errors of every program and the library together. A dependency by `path` is found and imported, in `src/package/find.ruka` and `src/compiler/load.ruka`, and an editor follows the manifest too. One by `git` is fetched, in `src/package/fetch.ruka`, and held to the lock file, in `src/package/lock.ruka`. `ruka add` and `ruka remove` are in `src/package/add.ruka`, and change the text of the manifest in `src/package/change.ruka`.

**What is set for a project is set in its manifest,** and not in the environment. An argument may stand in for what the manifest says, for one command: `ruka build --target aarch64-linux` builds for that machine alone, whether `targets` has it or not. `ruka run` and `ruka test` build for the machine they run on. The `targets`, the `step_limit`, the `stack_megabytes` and the `strip` of a dependency are not used, only those of the package being built. How often a program collects is not the manifest's to say, since the program has no manifest when it runs: that is `RUKA_GC`, read as it starts.

### Dependencies

A dependency is a tag that says where it lives.

- `#git({ name, url, version })` is a git repository, with the package at its top. The version is exact, and is the tag `1.2.0` or `v1.2.0` of that repository.
- `#path({ name, folder })` is a folder on this machine, relative to the manifest. It has no version, and is used where it is, as it is.

**A package names itself.** The `name` of a dependency is the one in that package's own manifest, written here so that a reader sees what `$import("geometry")` is, and it is an error when the two differ. Two different packages of one name cannot be in the same build. A package imports only what its own manifest lists, not what its dependencies do.

**`$import` takes a package by its name alone,** with no `/` and no `.`, so `$import("geometry")` is the package and `$import("geometry.ruka")` a file. It gives the public declarations of that package's `library` file. A name the importing package does not list is an error that says what it lists. A folder beside the importing file that has a `root.ruka` is imported by its name too, and a name that is both a package the file may import and such a folder is an error, which says to rename one or to write the folder's file out, as `geometry/root.ruka`. Two packages may import each other, as files may. Compile-time code in a dependency reads files below its own package's folder, and not the importer's.

There is no registry. One can be added later as a way to find a package's repository by name, without changing any of this.

**Versions are exact.** A manifest names one version of each dependency, and moving to a newer one is changing the number. There are no ranges and nothing to solve. When two packages of a build ask for different versions of a third, the higher is used if the two are compatible: they have the same major version, or, before 1.0.0, the same minor one. Otherwise the build stops with an error that names both. So it does when they give two addresses for it; a `.git` or a `/` at the end makes no difference. The build goes through the manifests in rounds (`src/package/find.ruka`): one that finds a newer version asked for starts again with it, since that one may list others, and a package that only an older version listed is left out.

**A `#path` in the manifest of the package being built stands in for the one of that name** wherever the build asks for it from `git`, so a dependency can be worked on in a folder beside the project. Its version is not checked. The package being built stands in for itself in the same way. In a fetched package, a `#path` may only be to a folder of its own repository.

**The lock file** is `lock.ruka`, beside the manifest, and is read as the manifest is. The tool writes it and nobody edits it; it is committed with the code. It lists every fetched package of the build, the dependencies of dependencies included, each with the version used, the git commit that version's tag pointed at, and a checksum of its files. A build that finds a different commit or checksum stops with an error, so every machine builds the same code.

```ruka
/*! Written by ruka. Commit this file, and do not edit it. */

const packages = [
    {
        name = "geometry",
        url = "https://example.com/geometry",
        version = "1.2.0",
        commit = "6b8ec09a59d8761cfcafdd80050d0295f6e50e1d",
        checksum = "92abbb878e54e7e1a5d8167c13b7fa6a91ba39d08ce855249d3a979818bd6aeb"
    }
]
```

The checksum is the SHA-256 of a line for each file, in order, with the SHA-256 of what it holds and its path. It is worked out again in each build, at about 40 MB a second, so a fetched file that was changed is found. The commit is compared when the package is fetched. `ruka build`, `ruka run`, `ruka check` and `ruka test` write the file whenever the manifests ask for something it does not have, and a package that fetches nothing has none. Only the lock file of the package being built is used, not those of its dependencies.

**Fetched packages are kept in the project,** in `.ruka/packages/<name>/` beside the manifest, where a build has one version of each. Nothing is shared between projects, so each fetches its own. A build fetches whatever is missing, so there is no command to install. A list beside the folders, in the form of a lock file, says what each holds, so nothing is asked of the network when all of it is there. The language server never fetches: a package that is not there is an error in the manifest, which says to run `ruka check`. A file of a fetched package is checked and built as part of the project it was fetched for.

**Packages are fetched by `git`,** with the user's own settings and keys, and only the commit of the version's tag. A link in a repository is written as a plain file, so that none leads out of the package's folder, and lines end as they do in the repository, so that the checksum is the same everywhere. The repositories inside a repository are not fetched. The `url` is an address, as `https://…` or `git@example.com:shapes`, and never a folder.

### The package commands

- `ruka new shapes` makes the folder `shapes` with a manifest, `src/main.ruka` holding a `main` that prints a line, and a `.gitignore` that leaves out `.ruka/`. `ruka new shapes --library` makes `src/shapes.ruka` in place of a program, with a function and a test of it. The version is `0.1.0`, and the version of Ruka is the tool's own. A name the manifest would not take is refused, and so is one that something in the folder already has: nothing is written over.
- `ruka add --git https://example.com/geometry` adds the newest version tagged there, or the one given with `--version 1.2.0`. `ruka add --path ../units` adds a folder. The name is read from the package. Both rewrite `dependencies` in the manifest and update the lock file.
- `ruka remove geometry` takes it out of both, and removes the folders of fetched packages that nothing lists any more.

Only the lines of the dependency change: the rest of the manifest, with its comments, stays as it was written. `ruka add` writes nothing until the package is known to have a library and to go together with the others, so one that does not leaves the manifest as it was. Adding a package that is listed from the same place moves it to the version given, or to the newest; one of that name from another place is an error, which says to remove the first. A package whose address does not end with its name is fetched twice, the first time to read the name.

## Language server

`ruka lsp` serves an editor over standard input and output, in the Language Server Protocol. Its features, in the order the compiler's stages make them possible:

| Feature | Needs |
| --- | --- |
| Errors as you type: every error `ruka check` would print, with the same message, place and suggested fix | Scan, Parse, Check |
| Go to definition, and hover that shows a name's type and doc comment | Check |
| Inlay hints: the types of names, parameters and what patterns bind, and the names of parameters at a call | Check |
| Find references and rename, across the package | Check |
| Completion: fields and methods after a dot, tags after a `#`, the fields of a record literal, the names a pattern takes out, and what a manifest holds | Check, on a file that may not parse |

Formatting is not a feature, since the tool has no formatter.

**The basic server, for the first release, has the first two rows:** errors, go to definition and hover.

- **What it serves.** The unit is the package an open file is in: every `.ruka` file under its `src` and its `tests` is checked together as one program, whether it is open or not, so an edit that breaks another file shows the error there. That is more than `ruka check` checks, which is what the programs and the library import: an unfinished file that nothing imports shows its errors in an editor and not there. An open file that is in no package is checked as the start of a program of its own. Text the editor holds and has not saved takes the place of the file on disk.
- **The server is one program from the first message to the last,** and keeps what it knows in memory, which the collector frees as messages leave it behind: the text of the open files, and every file it has read and parsed, by where the file is. A file whose text is what was kept for it is not parsed again. The server keeps each program it checks too, by the first file it starts at, as a kept checker (see [Check](#check)): a message that needs the errors, a definition or a description checks again only the files of it that changed, with `check_edited`, when the program has the same files as before. A program whose files are not those it had, or whose checker `is_worn`, is checked whole again. A mistake in the server ends it, and the editor starts it again.
- **The editor sends a file's whole text** each time it changes, and the server answers with the errors of every file it checks. A file with no errors is spoken of only when it is open, or had errors before. The errors of files that are not open are taken away when the last open file of their package is closed.
- **Of several changes that arrive together only the last is checked.** The server reads every message that is waiting before it handles any, and checks the files once none is left. A request about a file that one of those messages changes after it is refused at once, with the protocol's `ContentModified`, since the editor asks again, and one that is cancelled among them with `RequestCancelled`. Whether more is waiting is asked of the system, with `poll`, and nothing read is kept behind.
- **A name leads to its declaration** by the checker's table of references: the smallest stretch of the file that holds the cursor and refers to a declaration. A field and a tag have no declaration of their own, and lead to where the type lists them, as `names.ruka` finds it. A member of an interface has none either, but leads to where it is listed, from a body constrained by the interface too, as `item.area()`: the parameter that `item`'s type is, then what is written for its interface, are read from the syntax tree, through names and other files, embedded interfaces, `and`, and functions that give an interface. The method of a type the function is called with is not where it leads.
- **Everywhere a thing is named** is found by `names.ruka`, for find references and rename. A thing is known by the token that declares it, whatever it is: a declaration, a parameter, a field, a tag or a member of an interface. Only the tokens with the text of the name are looked at, in every file of the program. What each names is read from the checker's tables: first at the code as it is written, then, for a function with a `const` parameter, at the copies made for its calls, whose tokens are the same. Code that is not checked, as a function with a `const` parameter that nothing calls and the branch a `const if` leaves out, has its names looked up at the top of the file and in the files it imports, and a field or a method in it is not found. A kept checker notes in `unit.names` what each name of a name with dots refers to, and the other name a function was reached by, which `unit.references` does not say; a build does not.
- **Rename changes the thing that was picked and its uses,** and nothing tied to it by name alone: a method, and not the member of an interface it satisfies, nor the other types' methods. Code that then does not check shows its errors, for its writer to mend. `{ x }` names two things at once, and the one that keeps its name is written out: in a pattern it becomes `{ x as new }` for the name in scope and `{ new as x }` for the field, and in a literal `{ x = new }` and `{ new = x }`. A name inside a string, as in `value.["x"]`, and one in a comment are left.
- **A rename that would change what code means is refused.** A name in scope may hide another without an error, so the program is checked once more with the changes made, and every token with the new name has to name what it did before. Refused too, with the reason, are a word of the language, a name of the prelude, a name that the type or the file already has, and a thing declared outside the package: in the standard library, or in a dependency. For a file in no package, only the files it imports are known, and not those that import it.
- **Completion checks the file with a stand-in** in place of the word being written, so that `point.` reads as a field of `point`, and the checker notes what it finds where that name is: the type before the dot, the variant that is wanted, the record a literal is of, or the file or the record a pattern takes names out of. A line at the top of a file that is no declaration is put in a function for this, since the checker looks at nothing else there. This is a trial, as a rename's is: the editor is sent no errors of it, and the next check puts the program right. `src/lsp/complete.ruka` then reads what to offer from the checker's tables.
- **What completion offers** depends on the place. After a dot, a value has its fields and methods, with those the prelude gives strings, arrays, integers and tasks, a task's `await` among them, or what an interface lists for a type known only by it; a type has its tags and what is declared on it; and a file has what it declares, its imports last, and only types, functions that give one and imports where a type is written. Tags are offered once a `#` is written, and never before, since any name may be written where a variant is wanted: those of the variant, option or result that the value, the comparison or the pattern wants. Where nothing says which that is, as after `if (#`, they are those of options and results, then those of the variants in scope, which are the ones a tag without its type may be of. A literal is offered the fields it does not give, and a pattern in braces the names it does not take yet, as `const { | } = $import("std")` does, with no call written after a function's and without a file's variables, which cannot be taken out of it. What is private to another file is left out. Names in scope are not offered, nor words of the language, paths to import, or names that are not imported.
- **A manifest is offered its fields and tags** by `src/lsp/complete_manifest.ruka`, from its syntax tree alone, since it is not checked as a program is: the fields that `package`, `build`, a program and a dependency do not give yet, each with what it is for, `#min` and `#exact` for `ruka`, and `#git` and `#path` for a dependency.
- **A function is written as a call,** `area(by)`, with each argument selected in turn to type over, and the `var` or `move` it asks for in front. A `const` parameter that the type of a later one names is left out, since the call finds it. Only the name is written where a call follows already, where a function is itself the value wanted, or in an editor that does not take snippets. A tag that holds something is written the same way.
- **Hover shows the name with its type,** as source, and the doc comment above a declaration at the top of a file or above a member of an interface that starts its line. A `const` parameter constrained by an interface is shown with it, as `const t: shape`, and a method or an associated function with the type it has where it is named, so one that a copy inherits has the copy in it. A type is shown as it is declared, at most ten lines of it: the first seven, a line of `...`, and the last two. A field or a tag shows its name and type where it is declared, read or matched, `self` shows its type, a method of a string, an array or an integer shows its type at the call with what it does, and a function or a type of the prelude, or what `raw` gives, is shown as any declaration is, from `prelude/root.ruka` or `prelude/raw.ruka`, with the comment above it there: a type as `const int = raw.storage("int")`. A function of the prelude has no type to show until a call of it is checked against its declaration, as a call of any function is. A test holds the reference's tables to those declarations. The five functions the prelude does not declare yet, and the methods of its types, are still described from tables in `src/lsp/prelude.ruka`.
- **Inlay hints** are given for the lines an editor asks for, from the kept program, read from the checker's tables as hover is. A `let`, `var` or `const` without an annotation shows its type after its name, unless its value says it: a function written there, a type, an `$import`, or a record literal that names its type. A parameter without an annotation, of any function, shows its type, as does each name a pattern binds, in a `match`, an `if` or a `for`, but not a tag or a constant a pattern matches. An argument shows the name of its parameter before it, unless it is a name or a field with that name, when the callee is a function whose parameters are written and as many as the arguments, and not one of the prelude's `$` functions. A type is shown as hover shows it, but for a record without a name, which is `record { ... }` wherever it is in the type. A type not wholly known has no hint, and code in a copy, as an instance's body, has none. The four kinds are switched by `ruka.inlayHints.types`, `parameterTypes`, `patterns` and `parameterNames`, each on unless set to false. The server reads them from `initializationOptions.inlayHints`, then asks the editor for its section `ruka` with `workspace/configuration` once it is started, when the editor says it can answer; settings that come with `workspace/didChangeConfiguration` are taken, or asked for when they do not. When the settings change, the server asks the editor to show its hints again with `workspace/inlayHint/refresh`, if it can. `ruka.nvim` passes its `inlay_hints` options and shows the hints in every Ruka buffer; `zed-ruka` passes what Zed's settings hold under `lsp.ruka.settings`.
- **Places are lines and UTF-16 columns** on the wire, which is what editors send, and bytes everywhere inside.
- **A doc comment is read from the source text** above the declaration, since the scanner drops comments before the tree is made.

JSON is read and written with `std.json`: `decode(text)` gives a `value` or an `error` with a message and the byte it is at, `encode(found)` gives the text, and `found.get(name)` finds a member of an object. A `value` is a variant of `null`, `boolean`, `number` (a `float`), `text`, `list` and `object`; an object is an array of `member { name, value }` in the order written, as there is no `std.map` yet.

A byte in a file is turned into a line and a column, and back, by `src/compiler/position.ruka`, which printing an error uses too. A place on the wire counts UTF-16 units; one outside the text is taken as the nearest place inside it, and one inside a character as the start of the character.

Its other parts, each a file of `src/lsp/`:

| File | Holds |
| --- | --- |
| `protocol.ruka` | a message's `Content-Length` header and body, and the few messages the server uses |
| `answer.ruka` | checks a program, then reads the checker's tables for its errors, where a name is declared, or what a name is. It knows nothing of the protocol. |
| `names.ruka` | finds everywhere a thing is named, and works out the changes that give it another name, and whether they are safe |
| `complete.ruka` | finds what may be written at a place, and how it is written |
| `complete_manifest.ruka` | the same for a package's manifest |
| `server.ruka` | `handle`: the messages that have arrived in, those to send out, with the open files it knows. `settle`: the errors of what was changed, once no message is waiting. `run`: the loop `ruka lsp` starts, which keeps the open files between messages. |

The server is tested by giving `handle` whole messages as text, and calling `settle`. No test starts a process.

**Built so far:** all of the basic server: errors, go to definition and hover, over `ruka lsp`, inlay hints, find references, rename and completion. On the tool's own source, an edit of one declaration is checked again in 0.12 to 0.32 seconds, the longest in the checker, which is the longest file, where a check of the whole takes about 0.9 seconds; about one edit in fifty takes as long as that; references are found in about 30 ms, and a rename takes from 0.2 seconds to one or two, for a name that most files use; completion takes about 0.1 seconds, and 0.3 in the checker. The server holds from 180 MB to 320 MB. The editor plugins start it: `ruka.nvim` through Neovim's own client when `ruka` is on the `PATH`, and `zed-ruka` through a small Rust crate that Zed compiles to WebAssembly, which gives Zed the command `ruka lsp`.

## Repository layout

```
install.sh      the first install: fetches a toolchain and puts it on the PATH
scripts/        the scripts that build the tool from the tool, and pack a release
src/            the tool, in Ruka
    main.ruka   the command line
    compiler/
    package/
    test/
    lsp/
    self/
std/            the standard library, in Ruka; installed beside the tool
prelude/        what every file can name, and the runtime every compiled program includes, in Ruka
tests/
    language/   tests of the language itself
docs/           the language spec and these documents
```

## Building the tool

The tool is written in Ruka and is built by itself. `scripts/build.sh` does it, in about 12 seconds, as it builds the tool three times:

1. The `ruka` in `bin/` builds `src/main.ruka`. This first program is the new compiler as the old one compiles it.
2. The first program builds the same source, and the second program builds it once more. These two are the new compiler as the new compiler compiles it.
3. When the second and third are the same byte for byte, the third is written to `bin/ruka`, beside `std/` and `prelude/`, which makes the repository itself a toolchain. The tool it replaces is kept as `bin/ruka.previous`. When they differ, or a step does not build, the build fails and `bin/ruka` is left as it was.

Each program is run from a toolchain folder of its own, so a tool that turns out wrong never takes the place of one that works. `bin/` is not kept in git.

The `ruka` in `bin/` checks the prelude as it is in the repository, as it does `std`. So a type the prelude newly names with `raw.storage` is taught to the compiler first, and declared once `bin/ruka` knows it, or the build is run with `--from-seed`: the seed reads no prelude.

**The seed is a release.** A clone has no `bin/ruka`, so the first build fetches one: the `ruka` of a release of the repository, named in `scripts/build.sh` by its tag. A release is a version, as `v0.3.1`, or a seed published between versions, as `seed-2`, whose archives are named with the version it was built toward. The release's archive is checked against the SHA-256 published with it. The seed builds the first program with the `std` and the runtime of its own release, and the programs after it with those of the source being built, since this source's `std` may use what only the new compiler knows, as `std.map` does. `scripts/build.sh --from-seed` starts from the seed whatever is in `bin/`, which is how the pull request check and the release build.

**On Linux,** the seed is the release's toolchain for the machine, as on macOS; the first was 0.3.0's. A tool that the macOS one built for Linux with `ruka build --target` builds the same as one built there, and `scripts/test-linux.sh` checks this in Docker: from a copy of the source with that tool at `bin/ruka`, `scripts/build.sh` builds the tool twice to the same bytes. The tool then builds itself once more from `src/main.ruka`, as the macOS tool built it, and the two must be the same byte for byte, since the compiler gives the same output on any machine. A path to the source is written into the program as it is given, so the two builds name it the same way.

**Releases are the chain.** Each release is built from the one before it, so every `ruka` can be built again from the first seed forward. That first seed is the release `seed-1`, a lone `ruka` published before there were versions, which built 0.1.0. A seed between versions is published by the Release workflow as a version is, from a tag such as `seed-2`, but as a pre-release, which GitHub never gives as the latest release, so the install script never installs one, and `ruka self` does not list one. No release is ever deleted.

**The source keeps to what the seed compiles.** A language feature the compiler has just learned cannot be used in the tool's own source, or in the parts of `std` and the runtime it uses, until a release that knows it is the seed. A new part of `std` that the tool does not use may use it at once, since the seed is given its own `std`. So a feature lands in two steps: the compiler learns it and is released, the seed in the script is raised to that release, and only then does the tool's source use it. A change that breaks the tool's own source, so that no source builds with both the seed and the new compiler, lands within a release through a seed between versions: the compiler first accepts the old form and the new, that build is published as the next `seed-N` and the seed is raised to it, and then the source moves to the new form and the compiler drops the old. The form that takes both is only ever in a seed. A release is therefore always cut from a commit that builds from the seed before it, which the release's own build checks.

**How it started.** The first `ruka` was made by an interpreter for a subset of Ruka, written in TypeScript, which ran the compiler on the compiler's own source. It was removed once the tool built itself from a seed. The last commit it can build is tagged `bootstrap-final`, and the folder `bootstrap/` is there in the history.

## What the tool's source uses

The compiler's source, and the parts of `std` and the runtime it needs, are written in the part of Ruka the compiler handles so far, which is listed under each stage below. Nothing else can be: the tool is built by the tool.

**Not used until a release that has it is the seed.** The seed builds the first stage, so the source uses only what the seed compiles rightly. When something is held back for this reason it is listed here, and `scripts/build.sh --from-seed` finds a use of it, which a build that starts from a newer `bin/ruka` does not. With `v0.7.0` as the seed, nothing is.

**Not used until the compiler has them:** the Bloom and Root extensions.

The types the prelude provides with a parameter, such as `[]t`, `?t`, `t!e` and `&t`, are known to the compiler directly. The tables the compiler searches by a key are a `std.map` or a `std.set`.

## The prelude's source

What every file can name without an import is declared in `prelude/root.ruka`, and the checker finds it there. It keeps no list of those names of its own.

- **A type is a declaration.** `const int = raw.storage("int")` declares `int`, with its doc comment above it. `raw.storage` gives a type whose storage is the compiler's, so it has no fields in source, and what the type has is declared on it as on any other. A name that no file declares is looked for among what the prelude declares without `private`, which is how `int` is in scope everywhere. Only an integer of a width, as `i17`, has no declaration: the name is its own.
- **A function is a declaration too,** called with a `$` before its name: `const println = (const t: type, value: t)` is `$println`. Its signature and its doc comment are what the language server shows. Where Ruka cannot say what it does yet, its body is `raw.provided("println", t, value)`: the compiler still provides it, so a call is checked and lowered by the compiler, each by its name, and the body is not lowered. Each such body is a gap, listed in the 0.8.0 plan.
- **A function whose body is Ruka is called as any function is.** `$target` and `$embed` are written out in `prelude/root.ruka`. A call of one is checked against its declaration by the rules of any call, its body is lowered, and compile-time code runs it in the interpreter. `$embed` is written over `std.files.read`, with the path taken from the folder of the file `$caller()` names, so the prelude imports `std`. `$target` gives a constant of the prelude that is worked out once, from the variable `RUKA_TARGET` of the environment, which the interpreter answers with what the program is built for.
- **`$target` does not go through `std.process.variable`.** The runtime asks what it is built for before it can give out memory, in the `const if` of its own functions, and `std.process.variable` gives a string, which needs memory. So the prelude calls `getenv` itself, through `raw`, and reads the bytes where they are. For the same reason the checker checks the runtime before anything else in a program that has one: needed for the first time while the answer was being worked out, the runtime would ask for the answer before there was one.
- **`$caller` reads the stack.** Its body is in `prelude/root.ruka`. A frame starts with where the frame of the function that called it starts, and the word above that is where it returns to, on both processors. So `caller` reads where the function that asks returns to, and looks for it in a table the compiler writes after the code, `_runtime:call_places`: for each call of a function whose body uses `$caller()`, from the first in the code, how many bytes before the table the call returns to and how many bytes into the program's values the one that says where the call is written is, in four bytes each. The search halves the table. A place the table does not have gives an empty file and line 0. The checker notes which functions use `$caller()`, Lower puts the place on each call of one, as `call f(1) at data 0`, and Emit writes the table only when `caller` is reached, so a program that never asks has none.
- **A call through a value has no place of its own.** A function that uses `$caller()` and is made a value is held as a function made there, which calls it from there, and so is a function written inside another, which passes on what it captured. A task that starts with such a function calls it from the function the task runs.
- **While a program is built, the interpreter answers `$caller` itself,** from the calls it is making, since there is no stack of the machine to read. The body of `caller` is not lowered for a run.
- **`$location` is `$caller()` in a function of its own,** so it gives where its own call is written. A call of a function of the prelude that takes nothing is run where a value has to be known, which is how a `const` or a `const if` reads `$location()`.
- **A call of `$embed` is run where it is written.** Its body cannot say that with a `const`, as where it was called from is given as the program runs, so the checker runs the call by name and keeps what it gave. This is a stand-in, noted with the gaps of the 0.8.0 plan. `$embed` is out of the language and goes with the next seed: the tool's own source still uses it twice, and the seed cannot read a file while it builds. The prelude has no other function that reads: code that runs while the program is built uses `std.files`.
- **What is `private` there is the prelude's own.** `signed`, `unsigned`, `reference`, `fixed`, `array`, `view`, `task`, `option`, `result` and `range` build the types that `i32`, `u8`, `&t`, `[n]t`, `[]t`, `[&]t`, `async t`, `?t`, `t!e` and `[..]t` are short for. No program can name them, and no error or hover shows them.
- **Options and results are variants, and a range is a record.** `option` and `result` in `prelude/root.ruka` each give a `variant`, and `range` gives a `record` with three private fields: its two ends, and whether the last is in it. Before anything else is checked, `read_builders` in `check.ruka` calls each once, with parameters that stand for any type, and the type table makes `?int` from what came back, with `int` in the parameter's place. The table remembers which function built a type and what it was given, which is how two of them are found to be one type and how `?int` is printed. Every stage after the checker sees a variant or a record, and asks the table whether one is a range only to loop over it and to show it as it is written. `?`, `!`, `catch`, `or` and automatic wrapping go by the tags.
- **What a task has is declared on it.** `task` in `prelude/root.ruka` gives `raw.storage("task", t)`, with the methods `cancel` and `outcome` declared on it in Ruka. The first time something asks what an `async int` has, `declare_members` in `check.ruka` calls `task(int)`, which declares them for that type, and they are found, checked, lowered and described as any method is. How a task is held in memory is the compiler's, and so are `async` and `.await`, which are syntax.
- **What an array has is declared on it too.** `array`, `view` and `fixed` give `raw.storage` with `len`, `get`, `push` and the rest, most with a body in Ruka. A method may be called before the type of the items is known, as `len` on a `[]` whose items come later. So the checker first declares the methods for `[]t`, where `t` is a parameter that stands for any type, and finds the signature there. Those bodies are not checked. The call is noted in `waiting_members`, and refers to the method of `[]int` itself once the items are known to be `int`.
- **A method that changes an array has two versions.** What `push` keeps is marked as shared, as any value that is kept is, unless nothing else holds it. Only the call can tell, so where every argument that holds an array is fresh or is a local at its last use, Lower calls a version of the method that owns what it is given and marks nothing.
- **What a string and a strand have is written below each,** as methods declared at the top of the file. The work is in the methods of `strand`, and those of `string` that only read call them, as `strand.trim(self)`. `append` is in Ruka over the string's block, which is an array's block of bytes, and `push` writes the rune as UTF-8 and appends it. `to_text`, which arrays of bytes have, is in Ruka there too. Because a type in a file may be worked out by code that uses these methods, the checker gives the prelude's methods to their types before those of any other file, and another file's when an import of it is reached.
- **The integers are built by two functions.** `signed` and `unsigned` in `prelude/root.ruka` each take a width, and whether the type is the one as wide as a pointer, and declare the values and methods of the type they give. The checker calls one for each type of integer a program asks something of, and reads from its source which names it declares first, so that a type is asked for a name it has not got without being built. The body of a method of these, as of those of arrays, is checked once something names it. Those of pointers are declared in `ptr` in `prelude/raw.ruka` in the same way. `f32` and `f64` have theirs declared below them.
- **Only the prelude's two files may write `raw.storage` and `raw.provided`.** Anywhere else each is an error that says so. Nothing declares the two, and `raw.ruka` writes them with no `raw.` before them. As the body of a function, `raw.provided` takes any name, so that a tool can check the prelude of the tool it builds; a call of one the compiler does not provide is refused where the call is written.
- **`$cast` is written in Ruka.** `cast` in `prelude/root.ruka` chooses the conversion with `const if` over its two types, so an instance of it is one conversion, which the inliner puts where the call is. The conversions of numbers are `raw.provided("widen", to, value)`, `narrow`, `to_float`, `to_integer` and `wrap`, which is what `truncate` does, each one instruction of the linear form; `raw.provided("reshape", to, value)` is every conversion that is not of one number to another, which the checker still tells apart.
- **An error in an instance of a function of the prelude is about the call.** It is reported at the nearest call that is in no file of the prelude, in that call's file, and at each later call the same instance serves. So `$cast(u8, text)` is an error where it is written, though the check that refuses it runs in the prelude.
- **A `const if` asks without running where it can.** Two texts or two bools that are known are compared by the checker, and a function with `const` parameters and no others is run once for each set of what it is given. So the helpers `$cast` chooses with cost one run for each type.
- **`$import("raw")` gives `prelude/raw.ruka`,** which declares `ptr`, `extern` and the rest the same way. It is read when an import of it is checked. A name read through `raw` refers to its declaration there.
- **Four functions have no declaration yet.** `$type_info`, `$int` and `$uint` have the names of types the file declares, and `$type_of` takes a value and gives a type, which no written function may. The checker knows them by name until the steps that change them.
- **The types that describe a type are written out.** `type_info`, `field_info`, `tag_info` and `declaration_info` are a variant and three records in `prelude/root.ruka`, and the checker finds them there. What it builds for `$type_info(t)` has their fields in the order they are declared, with the size and the alignment `layout.ruka` gives the type. `$size_of` and `$align_of` are written over it, each a `const if` that reads one of the two, so a call of one is a number once it is inlined.
- **A field or a tag named in brackets keeps the node of one that is written.** `value.[name]` is a `field` node and `#[name]` a `bare_tag` or a `tag_pattern`, whose name token is the `[`; the tree lists the expression in the brackets beside it, in `worked_names`. The checker works the expression out when it checks the node, and notes the name by the node, so that an instance and a copy of a `const for` body each have their own. Every later reading of the name asks `check.name_in`, which gives the name noted or the token's text.
- **The prelude is a file of every program.** A build, a check, a test run and the language server add `prelude:root.ruka` to the files they load, read from the `prelude` folder of the toolchain. The tool also carries both files as they were when it was built, with `$embed`, for what is checked from text alone: the tests of the compiler and of the language server. `scripts/build.sh` links `prelude` beside `src` where it builds for this.
- **A declaration of the prelude is checked when a program uses it,** and all of them when the prelude's own file is the one checked, as the repository's tests do. What is checked from text alone has no `std`, so a test that calls `$embed` gives the checker the toolchain's files to read. Every program still declares them all, which takes about a tenth of a millisecond.

## The low-level layer

The runtime needs raw memory and functions from outside the program. Both come from `raw`, which `prelude/raw.ruka` declares and the compiler provides, imported like any other:

```ruka
private raw = $import("raw")

const write: (i32, raw.ptr(u8), uint) -> int = raw.extern("write")
```

**Opt-in is the import.** Nothing is added to the prelude. A file that uses the layer says so at its top, and a search for the import finds every use.

### Pointers

`raw.ptr(t)` is a pointer to a `t`. It is one word, and it is never null.

| Written | Meaning |
| --- | --- |
| `pointer.value` | the `t` it points at, to read or to assign |
| `pointer.offset(count)` | a pointer `count` items further on; `count` may be negative |
| `pointer.cast(raw.ptr(u8))` | the same address, seen as a pointer to another type |
| `pointer.address()` | the address as a `uint` |
| `raw.from_address(number)` | a pointer to that address; its type comes from where it is used, or from what it points at, written first: `raw.from_address(u8, number)` |
| `first == second` | whether two pointers hold the same address |

**Writing through a pointer does not need `var`.** `block.value = 5` changes what the pointer points at, not the pointer, so it is accepted whether `block` is a `let` or a `var`, and also where the pointer comes straight from a call, as in `block.offset(1).value = 5`. A pointer held in a `let` still cannot be made to point elsewhere.

**A missing pointer is an option.** An outside function that may return null is declared as returning `?raw.ptr(t)`. `#none` is stored as zero, so the option costs nothing, and null is handled with `if (#some(block) = …)`, `or` and `!` like any other option.

### Addresses of Ruka's own data

| Written | Gives |
| --- | --- |
| `raw.items(buffer)` | a `raw.ptr(t)` to the first item of a fixed array, a dynamic array or a view |
| `raw.bytes(text)` | a `raw.ptr(u8)` to the first byte of a string or a strand |
| `raw.address_of(var status)` | a pointer to a variable |
| `raw.address_of(run_first)` | the address of the code of a function that a file declares, as a `uint` |
| `raw.placed(#stack_maps)` | the address of something the tool lays out in the program, as a `uint`: `stack_maps`, `cleanups`, `call_places`, `values` or `variables` |
| `raw.text(bytes, length)` | a `strand` over `length` bytes that start at a `raw.ptr(u8)`; the inverse of `raw.bytes` |
| `raw.view(items, count)` | a `[&]t` over `count` items that start at a `raw.ptr(t)`; the inverse of `raw.items` |

`raw.text` and `raw.view` copy nothing and check nothing: the strand or view is the pointer and the length they are given, and the bytes must stay as they are for as long as it is used. Where the text is kept, `.to_string()` copies it into a string of its own.

```ruka
const read_some = (file: i32, var buffer: [4096]u8): !uint {
    let count = read(file, raw.address_of(var buffer).cast(raw.ptr(u8)), 4096)

    if (count < 0) return #err(last_error())

    #ok($cast(count))
}
```

A variable whose address is taken is kept in memory, not in a register. `raw.address_of` takes its argument marked `var`, since the address lets the variable be changed. A function is given by its name with no `var`. One declared in a function has no address, since it may need what it captured. While a program is built nothing is laid out, so `raw.placed` is zero there, and the address of a function is an error. The size and alignment of a type come from the prelude's `$size_of` and `$align_of`, which give a `uint`, the type the C library takes a size as.

### Outside functions

`raw.extern(name)` is a compile-time value: a function whose code is the named symbol in the system's C library: `libSystem` on macOS, and on Linux glibc's `libc.so.6`, or `libm.so.6` for `pow`. Its type comes from the declaration's annotation, because the grammar allows a function type only where a type is expected, not as an argument. It is called like any function, with the platform's calling convention. A declaration without the annotation is an error, since nothing else says what the function takes and gives.

A function that takes a varying number of arguments, as `printf`, `open` and `ioctl` do, is declared with `raw.extern_varying(name, fixed)`. Its type lists every argument this declaration passes, and the first `fixed` of them are the function's own; the rest vary. A function called with different lists is declared once for each:

```ruka
const control: (i32, uint, raw.ptr(u16)) -> i32 = raw.extern_varying("ioctl", 2)
```

At least one argument is the function's own, as C asks, and no more than the type lists. An argument that varies is one word: a number, a truth, a pointer, or an `f64`, since C makes a smaller number an int and an `f32` a double; anything else is an error when the program is built. The systems pass them differently, and the compiler follows each: Apple's aarch64 puts every one on the stack, a word each, at the bottom of the caller's frame; aarch64 Linux passes them as any argument is; and on x86-64 the low byte of `rax` says how many registers for numbers with a fraction were used, as System V asks. As with `raw.extern`, nothing checks that the declaration agrees with what the function reads.

### What the compiler does not check

- A pointer into the heap keeps its block alive, to anywhere in the block, since the collector follows it as it does a `&t`. What it points at elsewhere, in memory C gave or on the stack, it does not keep.
- Nothing checks that a pointer is in bounds, or that the memory holds the type it claims.
- A pointer to a variable must not be used after the variable's function returns.
- A record laid over memory has the compiler's reordered layout, so it is only laid over memory that Ruka code wrote. A structure from outside is read and written at explicit offsets (see *Values in memory*).

**Built so far:** all of the layer. The checker knows `raw` and its members by name, but for `placed`, which is a function like any other, and the methods of a pointer, which `prelude/raw.ruka` declares in `ptr`. Lower turns `value` into `load` and `store`, `offset` into `item_address`, `cast`, `address` and `from_address` into a copy, the addresses of data into `address_of` and `item_address`, and a call of a declared outside function into `call_outside`. A program has used it on the machine to print through `write` and to fill and read a block from `malloc`.

The system calls `std` needs are `std.host`, the file `std/host.ruka`: an ordinary file of `std`, written in Ruka over `raw` and the functions of the system's C library, and declared like any other. The rest of `std` is written on top of it.

**Where macOS and Linux differ,** `std/host.ruka` and `prelude/support.ruka` declare the functions of both, and a `const if` on `$target().os` inside a function picks the one to call. A function that is not called is not in the program, so the loader never looks for the other system's. On Linux the program's path, arguments and environment are read from `/proc/self`, so `/proc` must be there. The environment is the one the program was started with.

| Function | Gives |
| --- | --- |
| `host.read_text(path)`, `host.read_bytes(path)` | a file as a `string` or a `[]u8`, or an `#err` holding the reason |
| `host.write_text(path, text)`, `host.write_bytes(path, bytes)` | `#ok`, or an `#err` holding the reason |
| `host.write_program(path, bytes)` | as `write_bytes`, and the file may be run. It is written as a new file, never over the old one, because the system keeps what it knows of a signed program with the file itself. |
| `host.make_folder(path)` | makes a folder and the folders above it that are missing; `#ok`, or an `#err` holding the reason |
| `host.list_folder(path)` | the names of what a folder holds, in the system's order, a folder's name ending with `/`; or an `#err` holding the reason. `std.files.list` puts them in order and gives each as an `entry` with `name` and `is_folder`. |
| `host.run_program(path, arguments)` | runs a program, waits for it to end, and gives its exit code, or 128 and the signal that ended it; or an `#err` holding the reason. Other tasks run meanwhile, and when the wait is cancelled the program is stopped. `std.process.run` is over it. |
| `host.program_output(path, arguments)` | runs a program as `run_program` does, and gives what it printed to standard output with its exit code. `std.process.output` is over it. |
| `host.start_piped(path, arguments, has_input)` | starts a program whose output, and input when asked, are pipes to this one, and gives the program and their handles. With `host.take`, `write_all`, `wait_to_read`, `exit_code` and `stop_program`, `std.process.start` is over it. |
| `host.write(handle, value)` | prints a value of any type, with a `const t: type` for its type that is left out, as `$print` does, to standard output (1) or standard error (2) |
| `host.read(handle, count)` | the next `count` bytes of a handle, such as standard input (0), as a `[]u8`; fewer only when there are no more |
| `host.read_line(handle)` | the next line of a handle without the `\n` or `\r\n` that ends it, or `#none` at the end. It reads a byte at a time, so nothing after the line is taken. `std.console.input.read_line()` and `read_bytes(count)` are over these two. |
| `host.in_copy(work)` | runs a function in a copy of the program (`fork`), waits for the copy, and gives its exit code, or 128 and the signal that ended it; or an `#err` holding the reason. Nothing the copy changes is seen by the program, and what it used goes back to the system when it ends. |
| `host.remove(path)` | removes a file, a link, or a folder that holds nothing; `#ok`, or an `#err` holding the reason |
| `host.link(target, path)` | makes a symbolic link at `path` to `target`; `#ok`, or an `#err` holding the reason |
| `host.variable(name)` | a variable of the environment (`getenv`), or `#none` |
| `host.arguments()` | the program's arguments |
| `host.path()` | the full path of the program's own binary, which is how the tool finds `std` beside it |
| `host.exit(code)` | ends the program |
| `host.allocate(size)` | a block of `size` bytes of the heap, which holds no pointers and which the collector frees once nothing holds it. A text given to C, the room a file or a line is read into, and `std.json`'s room for a number or a string are taken from it, not from `malloc`. |
| `host.collect()` | frees every block the program can no longer reach, through the runtime's collector. `std.memory.collect` is over it. |
| `host.sleep(milliseconds)` | lets other tasks run until that long has gone by, through the runtime's scheduler. `std.time.sleep` is over it. |
| `host.wait_ready(handle, ways, milliseconds)` | lets other tasks run until a handle can be read (1) or written (2), or that long has gone by, with no end for a negative number, and gives whether it can. The runtime provides it, for `std/host.ruka` to wait with. |
| `host.end_waits(handle)` | ends the waits of every task for a handle that is about to be closed, as the system says nothing of it after that |
| `host.listen(address, port)`, `host.accept(handle)`, `host.connect(address, port)`, `host.send(handle, bytes)`, `host.port_of(handle)` | connections over TCP. `std.network` is over them, and over `host.take` to read. |
| `host.is_alone()` | whether no other task could run meanwhile, so that a read may as well hold up the program |
| `host.before_fault(place)` | has the function at an address called before a program that ran out of stack is ended, which runs nothing else. `std.terminal` puts the terminal back there |
| `host.in_use()` | how many bytes the program's blocks take, their headers and what their size classes round them up to counted. `std.memory.in_use` is over it. |
| `host.clock_now()` | the reading of the clock that only goes forward, in nanoseconds, from `clock_gettime` with the monotonic clock, which macOS numbers 6 and Linux 1. `std.time.now` is over it. |

The reason for a failure is the string `not_found`, `permission_denied` or `is_directory`, or else what the system said; `std.files` turns it into its `error` variant.

**One of them is still the runtime's.** The runtime's `write` shows a value from a description of its type, so it takes a value of any type in a box. The runtime provides it as the package `host`, which only `std/host.ruka` may import, and the checker knows it and its type by name. `std.host.write` is generic, and passes its value on to it. A parameter cannot take its type from the runtime's `write`: that is an error asking for a `const` type, so nothing a program writes has a type that holds any value. Everything else that was in that package is now written in `std/host.ruka`, and the runtime keeps only what its own test runner needs of the system.

`read_bytes` gives an array the room a file was read into, with no copy, so `std/host.ruka` declares the record an array that grows is behind its pointer, as the runtime does. The two must agree.

When this layer has been used enough to trust, it is added to the language reference.

## Compiler stages

A build compiles the whole program, every package included, in one run and writes an executable. There are no object files and no separate link step. Speed comes from each stage being fast; caching a file's parsed and checked form can come later without changing the stages.

| Stage | File | Reads | Produces |
| --- | --- | --- | --- |
| Scan | `scan.ruka` | source text | tokens |
| Parse | `parse.ruka` | tokens | syntax tree |
| Check | `check.ruka` | syntax trees of all files | names resolved, a type for every node |
| Escape | `escape.ruka` | checked trees | what outlives the frame it is made in, and the errors of `local` |
| Moves | `moves.ruka` | checked trees | the errors of using a value after it is moved, and of moving what may not be |
| Circles | `circles.ruka` | checked trees | the errors of constants whose value calls what reads them |
| Lower | `lower.ruka` | checked trees | linear form, one function at a time |
| Waits | `waits.ruka` | linear form | which functions a task may wait in, in a program with tasks |
| Evaluate | `evaluate.ruka` | linear form | the values of compile-time code, for Check and Lower |
| Inline | `inline.ruka` | linear form | each function with its calls of small functions replaced by their instructions |
| Emit | `emit/emit.ruka` | linear form | steps, which the processor's part turns into machine code and a list of fixups |
| Write | `write/write.ruka` | machine code, fixups | the signed executable |

**A target is a processor and a system** (`target.ruka`): `aarch64-macos`, `aarch64-linux` and `x86_64-linux`. The default is the machine the tool runs on. Check is given the target, and `$target()` gives it; Lower takes it from there, and only Emit and Write choose by it. `emit/image.ruka` is what Emit hands to Write: the instructions, as bytes, and which of them wait for something to have a place, by where they are in those bytes. Write decides the places, and the processor's part finishes those instructions with them, so each file format does only what is its own.

Scan and Parse work on one file and know nothing of other files. Check is the first stage that sees the whole program. Lower and Emit work on one function and know nothing of other functions. That keeps each stage simple now, and lets files and functions be handled in parallel later.

### Shared rules

- **Things are numbers.** A token, a node, a type, a name and a function are each a `u32` index into an array: `token_id`, `node_id`, `type_id`, `name_id`, `function_id`. Stages pass these indexes around, never copies of the things.
- **Names and types are stored once.** Every distinct name has one `name_id` and every distinct type one `type_id`, so comparing two names or two types is comparing two numbers.
- **Positions are byte offsets.** A line and column are worked out only when an error is printed.
- **Errors are collected.** Each stage adds what it finds to one list and carries on to the end of its work, so a build reports every error a stage can see. The next stage does not run if the list is not empty.

### Errors

Every error a stage reports is a value with the same parts:

| Part | Holds |
| --- | --- |
| message | What is wrong, in one plain sentence, naming the things involved: `300 does not fit in a u8`, not `type mismatch`. |
| place | The file and the stretch of source text the error is about: the exact token or expression, not the whole line. |
| notes | Other places that explain the error, each with its own sentence: where a name was first declared, where a type was decided. |
| help | A suggested fix, when there is an obvious one, written as the code to use. |
| trail | For an error inside code running at compile time: each call that led there, outermost first, with the arguments it was given. |

It is printed with the source line it is about, and the place marked beneath it:

```
error: 300 does not fit in a u8
  --> src/main.ruka:4:21
   |
 4 |     let level: u8 = 300
   |                     ^^^
   |
help: a u8 holds 0 to 255
```

- **Lines and columns count from 1,** and a column counts characters, not bytes.
- **The marks stand under the stretch the error is about.** One that runs past its line is marked to the end of the line, and one with nothing in it, such as a `)` missing at the end of a file, has a single mark. A tab before the stretch is repeated in front of the marks, so they line up however wide a tab is shown.
- **`ruka check`, `ruka build` and `ruka run` print errors this way** (`error.show`), each followed by an empty line. Notes and the trail are not built yet, and an error a test file does not build with is still one line of the test report.

- **An error is reported where the mistake is,** not where it was noticed. A wrong argument is marked at the argument, not at the line inside the function that could not use it.
- **One mistake, one error.** A stage that has reported a problem does not report the problems that follow from it.
- **Compile-time code keeps its trail.** When a function run at compile time fails, the error shows the failing line and then the chain of calls back to the code the programmer wrote, so an error inside a generic type points at the use that caused it.
- **Messages are tested.** A test of an error compares the whole value: message, place and help.

### Scan

Turns a file's text into an array of tokens. A token is its kind, the offset it starts at, and its length. It also records whether it is the first token on its line, which the parser needs for the rule that a `(`, `[` or `{` at the start of a line begins a new statement.

### Parse

Turns tokens into a syntax tree. All the nodes of a file live in one array. A node is a variant, and refers to its children by index:

```ruka
const node = variant {
    integer_literal: token_id,
    name: token_id,
    binary: record { operator: token_id, left: node_id, right: node_id },
    call: record { callee: node_id, arguments: node_range, trailing: ?node_id }
}
```

So code that walks the tree is an ordinary `match`, while a file's tree is one allocation with its nodes side by side.

A node holds no text: a name, a number or an operator is the token it was read from. A node with any number of children, such as a call's arguments, holds a `node_range` into a second array of node indexes. The stretch of source each node was read from is kept in a third array, at the node's own index. Expressions, statements, types and patterns are all nodes of the one variant.

`src/compiler/tree.ruka` holds the tree and its printer, and `src/compiler/parse.ruka` the parser, which gives `parse.file(source)` and `parse.expression(source)`.

The parser follows `docs/grammar.md`. When it meets something it cannot parse it records an error, skips to the start of the next statement or declaration, and continues, because the language server needs a tree from a file that is half written.

A `{` that is not closed would be made up for by the next `}`, and take the declarations after it for a part of its own, so `src/compiler/braces.ruka` looks at the tokens first. When the braces of a file do not come out even, how far its lines are moved in says which one is open: a `}` closes the brace whose line it lines up with, and a declaration that is not moved in is inside nothing. The error is at the brace that is open, and the parser is given a `}` where what it holds ends, so the rest of the file is read as it was. A file whose braces do come out even is never looked at so, however it is laid out.

### Check

Resolves every name to its declaration and gives every expression a type, following the reference's rules for inference. It does not build a second tree. Its results are tables beside the syntax tree, indexed by `node_id`: the type of each node, and the declaration each name refers to.

Every declaration is checked, whether or not anything uses it.

- **Names and types are tables.** `names.ruka` gives every distinct name a `name_id`, and `types.ruka` every distinct type a `type_id`. A type made of other types holds their ids.
- **One walk, top down.** The checker walks each declaration once. It hands every expression what is wanted where its value goes: a type, any value, or no value at all. That is how a literal takes the type of its result location.
- **A type not known yet is a variable.** Later code in the same declaration may decide it, which is how a later use types a local and a body types a parameter. When a declaration has been walked, a number that nothing decided takes its default, and a name whose type nothing decided is an error that asks for an annotation.
- **Declarations at the top of a file are checked on demand,** the first time something needs their type, so their order does not matter. A function's type is known from its first line before its body is checked, so it may call itself; any other value that needs itself is an error.
- **The files of a program are checked together, each read when an import reaches it.** A program starts with the file it was asked for and the runtime's, which `load.ruka` reads. The checker reads every other file itself: where it checks an `$import`, `load.ruka` says which path the import names, the checker asks for the file at that path, parses it, and declares what is at its top, as the files it started with were declared. The file then takes its turn to be checked after those already there. A file is known by its path, and the standard library by paths that begin with `std:`, which are read from the `std` folder of the [toolchain](#the-installed-toolchain). Two paths that lead to one file are one file.
- **A library is checked only where it is used.** A file of `std`, and the two of the prelude that declare what every file names and what `raw` gives, are declared when they are read and nothing more: a declaration of one is checked when the program first uses it, and one the program never uses is not checked, not lowered and not in the program. So a file of `std` that the program's part of `std` does not reach is never read. Every declaration of any other file is checked, used or not, and so is every one of a library file that the tool was asked for by its path, as `ruka test std` asks.
- **A folder is imported by its `root.ruka`.** An import that does not end in `.ruka` names a folder beside the importing file when that folder has a `root.ruka`, and a package otherwise. Both at once is an error.
- **The language server reads every file first.** A program that is kept between edits is loaded whole by `load.ruka`, which follows the imports itself, and every file it loads is checked whole. Types and declarations are shared by all the files, so a declaration is checked in its own file whichever file first needs it, and files may import each other. The tables beside a tree, and the errors, belong to its file.
- **An interface is a type of the store** with a name and its members, each a name and a function type, marked when it is a method's. Those of the interfaces it embeds are in their place among them, and `and` makes an interface with the members of both. `self` in one is a type of its own, which is replaced by the type that is asked whether it satisfies the interface.
- **A body constrained by an interface is checked once, as it is written.** Its `const` parameter is a type known only by its name and the interface's members, so anything the interface does not list is an error there. A call checks that its type satisfies the interface; its instance is then made, checked and lowered as that of any function with a `const` parameter, so the call goes straight to the type's method. A call in such a body that passes the parameter on makes no instance.
- **A copy of a type is a type of its own** that names its original, made when a file attaches a member to an alias. It is laid out, built and matched as its original is. A member is looked for on the copy, then on its original, and one that is inherited has the copy put in place of the original in its type.
- **Nothing passes unchecked.** While the checker is being built, whatever it does not handle yet is reported as an error.
- **A kept program can have declarations checked again.** `check.kept_program` keeps the checker after a whole check, with the declarations as they were declared and what each owner used, where an owner is a declaration at the top of a file, a member, an instance or a test. Everything checking makes is marked with the owner it was made for: declarations, members, captures and errors. `check_again` takes back the owners it is given: each declaration is as it was declared, the tables of its nodes are as they were, and what was made for it is removed. It then attaches the members among them and checks them again in the order a whole check does. What was found for each is compared with what was found before: the type of each of its declarations, the values they were worked out to, what each stands for and what is known of it, and the fields or tags of a record or variant it declares, which keeps its type when it is checked again. Only what used an owner whose outcome changed is checked again, in a next round, and so on; after 16 rounds, everything that used what is left is. Three things are always checked again with what they used, whatever is found: the instances of a function with a `const` parameter, which copy its body; what used an instance, since an instance checked again is made again; and an owner that ran code while the program was built, when anything it reaches is checked again, since a body may change while its type does not. At the end the program is finished, and Moves and Escape run over it again. An owner uses a declaration when it names it, and the declaration of each named type in the types of its nodes, so that what reads a field of a value it was given is checked again when the field changes. An instance depends on the function it copies and on the declarations of the named types it was given; a value it was given was worked out by what made it, which it depends on too. Removed declarations stay in the table, marked in `program.removed`, which every pass that looks over all the declarations skips, and type variables and the types made of them stay too, since they are numbered. `is_worn` says when what was left behind is as large as what a whole check made, which is the time to check the program whole again. A test checks each declaration of a program of two files again and compares the result with a whole check, line for line; on the tool's own source, every third declaration checked again in a row gives what a whole check gives. `check_edited` checks again what an edit of a file changed, given the file's new tree. Each item at the top of the file is matched with one of the old tree: the same text, from the comments before it to its end, at the start and at the end of the file, then, between, the same name, after the receiver for a member, or the same description for a test. An item whose text is the same keeps what was found for it, moved to its new nodes and bytes; one whose text changed but is matched keeps its declarations' numbers and is checked again; one that is gone is removed and what used it is checked again; one that is new is declared and checked. The file is declared again whole, and the matched items take back their numbers, so what used them still names them. When the names the file declares change, every owner with an error is checked again too, since a name it could not find may be there now. The copies of code made in the file, for instances and `const for`, are made again in the new tree, in the order they were made, from where their sources are now, when the source is in an item that is the same; one that cannot be is checked again with what it was made for. Tests edit a program of two files in each of these ways, one edit after another, and compare with a whole check of the edited text; a scratch program edits the tool's own source in many places, one after another, and compares each with a whole check. Finishing a kept program again settles the types of what was checked again since it was last finished, and no others, and Escape finds again only what that changed: Escape keeps what each function keeps and which functions written inside others outlive their frames, with what read each of those as it was found; what a function checked again or removed keeps is found again from nothing, as is all that read it, and so on, and then each is found again until nothing more is kept, as in a whole run. While a program is checked again, compile-time code sees no Escape results, as in a whole check, and Lower passes over removed declarations, whose nodes may be gone from their file's new tree. The comparison with a whole check takes in what Escape found. A whole check that is not kept records none of this.

Built so far: numbers, booleans, text, operators, declarations, functions and calls, `if`, `while`, `for`, `break`, `continue`, `return`, written types, `$cast` between numbers, runes and variants with tag values, `$fill`, `$panic`, records, variants and their tags, options and results with `?`, `!`, `or` and `catch`, `match`, patterns, tests, arrays of the three kinds with indexing, slicing and `len`, `get`, `push`, `pop` and `clear`, ranges, methods and associated functions and constants declared with a receiver, `$import` of a file or of `std`, whole or for some of its names, `private` on declarations, fields and methods, and the function the runtime provides to `std.host`. That is everything the tool's own source and `std` use: the checker checks all of them, itself included, and finds nothing. The methods the prelude gives its types are built for arrays, strings and numbers: `len`, `is_empty`, `get`, `push`, `pop` and `clear` on arrays, `to_array` on views, `len`, `is_empty`, `rune_count`, `runes` and `trim` on strings, and `abs`, `min`, `max`, `mod`, `truncate` and the `wrapping_`, `saturating_` and `checked_` forms of `add`, `sub` and `mul` on integers, and `abs`, `min`, `max` and `sqrt` on floats. A number that was written, with nothing yet to say its type, becomes an `int` when a method is called on it. Each is written in Ruka in `prelude/root.ruka`, but for `truncate` and `sqrt`, which are one instruction each. A variable of a file, `var` or `private var`, is checked as a declaration that may be assigned to. Its first value must be known when the program is built, which so far means written out: literals, operators on them, the constants of files, tags, `some`, `ok`, `err`, `$cast` and `$fill`, and no call of a function. Another file reads it through an import and changes nothing through it, and cannot take it out of the import by a pattern. Still to come: a loop that breaks with a value, the remaining methods of prelude types, the rule that picks a type from the fields used, and the warning for a private declaration nothing uses.

### Escape

Finds what outlives the frame of the function it is made in, once every file is checked, as the last step of Check, so its errors are reported with Check's and the language server shows them. A function's frame holds its values, and two kinds of value can lead into it: a view of a fixed array the function holds, which points at the items where they are, and a function written inside another, which reaches what it captured.

- **A search follows one value through its function.** It follows the storage of a local or a parameter that holds a fixed array, whose views lead to it, or a view or a function, which is followed itself. The names it is bound or assigned to carry it as well, found again until no more are, as a loop may bind one after a use that reaches it. It outlives the frame where it is given back, stored in a field, an item, an array that grows or what a `var` parameter or a variable of a file holds, given to `$ref` or a `push`, captured by a function that outlives the frame, or passed to a function that keeps it.
- **What a function keeps of what it is given is worked out from its body,** one bit for each parameter that is a view or a function, or a `var` parameter or `var self` that holds a fixed array: whether it gives it back, so that its caller holds it then and follows it further, and whether it keeps it beyond the call. A function's bits and whether each function written inside another escapes depend on each other, so both are found again from nothing kept until nothing more is, and a function that passes what it is given on to itself does not keep it for that. A function whose body is checked once for each use, one with a `const` parameter or a member of a type a function builds, and a function from outside, are taken to keep everything, as is a call through a value.
- **A value whose view outlives its frame is kept in a heap cell** from the start, a parameter's copied to one as the function starts. A `var` parameter's storage is its caller's, which the caller's own search finds.
- **A function written inside another that does not outlive its frame** reaches what it captured at its frame address, from a block of addresses in the frame; one that does has cells, and so does what it captures that changes. One that outlives its frame may not capture a `local`, a `var` parameter, or a name bound with `var` to an item.
- **A task is followed as a view is, and one that would outlive the function that started it is an error.** It is followed from its `async` into names, records, tags and arrays, those that grow among them, and through what captures it, and may be kept in any variable of the function. Giving it back, or putting it in a variable of a file, through a `&T` or in a `var` parameter, is reported where that is done. A function whose body is looked through says which of its parameters it gives back or puts somewhere; any other is taken to put a task only in what it was given to change.
- **What a task is given counts as outliving the frame,** as the task may go on after its turn of a loop, whose next turn uses the frame's slots again. So an array a view of which it is given, a variable it is given with `var`, or by a method that changes it, and what a function it calls captured, are each kept in a cell. An item of an array that grows, or a name bound to an item, cannot be given to a task to change, since the array may move it.
- **`local` is checked here:** a local of a type that holds its items elsewhere, a local whose view outlives its frame, and a local a function that outlives its frame captures are errors. `local` keeps the value's own bytes in the frame; what a handle in it points to is on the heap as anywhere.

Lower run for compile-time code before Escape has run keeps everything a function written inside another captures in a cell, as every such function may outlive its frame.

A `move` function is the exception: what it captures is moved into cells of its own where it is made, so its captures give the variable no cell, and the errors above for a capture are left to Moves.

### Moves

Checks what is moved, once every file is checked, just before Escape, so its errors are reported with Check's. A value is moved by an argument marked `move`, by a method written `(move self)` called on it, and into a `move` function that captures it. Check sees that an argument is marked `move` when, and only when, its parameter is a `move_parameter`, which a `move` parameter has in its function's type as a `var` one has a `var_parameter`.

- **The walk goes through each function in the order its code runs,** with the names moved on some path that reaches each point. Where paths join, as after an `if`, a `match`, `and`, `or` or `catch`, a name moved on any of them is moved. A path that returns, breaks or goes on to a loop's next pass reaches nothing after it, and joins the loop's end or its exit instead.
- **A use of a moved name is an error,** once for each move, and giving the name a new value makes it usable again. A loop is walked once: a name declared outside it that a pass moves, and does not give a new value before the pass ends, is an error, as the next pass would move it again.
- **Only what the function owns may be moved:** a local, a `move` parameter, `self` in a method written `(move self)`, or a value just made. Moving a plain or `var` parameter, a variable of a file, a field or an item, or a name bound with `var` to an item is an error. So is moving a name a function that is not written `move` captures, as that function reaches it where it is.
- **A deferred call moves as its block ends:** the name stays usable until then, and moving it again in the block is an error.
- **A function written inside another is walked where it is written, as a walk of its own,** as what it moves is moved when it runs. A `move` function takes what it captures where it is made, after its body is walked, and a function that captures a moved name uses it.
- **A function that may be called once is moved by its call.** Check gives a `move` function that moves out what it captured, by passing it with `move`, calling a `(move self)` method on it, calling it when it may be called once, or capturing it in a `move` function of its own, a function type with `is_once` set, written `move () -> int`, once its body is checked. Two function types are the same only when both are called once or neither is, and one that may be called again goes where one called once is wanted, with nothing done to it.
- **The body of a function with a `const` parameter is walked in each instance,** the copy of it after every node of its file, and an error at the same place with the same message is reported once.

Before self-hosting, a `const` holds only what needs no evaluation: a literal, a function, a type definition, or an import. Compile-time evaluation is added afterwards, and runs the linear form.

### Lower

Turns each checked function into the linear form: a list of basic blocks, each a list of simple instructions on numbered temporaries, ending in a jump, a branch or a return.

```
block0:
    t2 = add t0, t1
    t3 = less t2, 10
    branch t3, block1, block2
```

Lower reads the checker's tables and builds nothing else from the tree: the type of each node says which instruction an operator becomes, and the type an expression has of itself, kept beside the type of where it goes, says where an integer is widened. A parameter or a local is a temporary. A block that nothing can reach is left empty and is not printed.

Built so far: functions over integers, floats, booleans, runes, strings, arrays, records, variants, options and results, with arithmetic and its overflow modes, comparisons, `and` and `or`, locals, assignment to a local or a field, `if`, `while`, `for`, `break`, `continue`, `return`, record literals and fields, `$cast` between numbers and runes, constants, methods and associated functions, and calls from one file to another. A method declared with `(var self)` takes the address of the value it is called on, and reads and writes its fields through that address. A variant, an option or a result is made with `make_variant` and taken apart with `tag` and `payload`; an option counts as `#none` then `some`, and a result as `ok` then `err`. `match` and the patterns of `let`, `if` and `while` become tests and branches, tried in the order written; `?` gives the function's own `#none` or error early, `!` panics, and `catch` and an option's `or` give their fallback. A string is its text, joined by the runtime with the values in its braces. An item of an array or a byte of a string is reached with `length`, `check_index`, `item_address` and then `load` or `store`; a slice is `check_range` and a call of the runtime. A fixed array holds its own items, so an item of one in a field is changed in a copy of the array that is then put back, and an item of one behind an address is changed through `item_address` from that address. A `for` loop counts through a range, or through the places of an array, and skips an item its pattern does not match. A comprehension is the same loop, whose body puts its value at the end of a new array, or at the next place of a fixed one, after its filter. A cast between two records reads each field of the one and puts it in its place in the other, and a cast between a copy and its original is the value as it is. A `var` parameter takes the address of the caller's value, as a `var self` does, and the argument marked `var` is passed as `address_of`. **A value passed by `move`** is the callee's own, and is passed as a plain argument is, with no copy and no shared mark: a `move` parameter or a `move self` too large for registers is passed by its address and is not read-only, so the callee changes the value there, and a value the caller holds by its address is passed on as that address. A `move` function copies each value it captured where it is made, so what is done to the variable after does not reach it: into the frame, in a block of the copies' addresses there, when it stays in its frame, and into cells of its own when it outlives it. A moved value of the caller's that is held by its address, as a captured one is, is passed on as that address only when it is too large for registers, and is read otherwise. A function that is named and not called is a `function` value, called with `call_value`. Strings in patterns, and `==` on anything but numbers, are compared by the runtime; two values of a variant whose tags hold nothing are compared by tag. `$print`, `$println` and the function the runtime provides to `std.host` are calls of the runtime. A value given where one of any type is taken, as `std.console` takes what it prints, is put in a box by the runtime that says what type it holds. A `test` block is a function that takes nothing and gives a result, printed `test "description"(): !void`. A number with a fraction that is written out, or a whole one written where one with a fraction goes, is put in a temporary of its own with `constant`, since its text does not say whether it is an `f32` or an `f64` and the temporary does. **A variable of a file** is one of the program's `variables`, known by its number. It is held by its address, as a `var` parameter is: `variable_address` gives the address wherever the variable is used, and it is read with `load` and changed with `store`, a field or an item of it through `field_address` and `item_address`. Lower adds `runtime.set_variables`, which stores each variable's first value, the runtime's first, since giving another its first value may allocate from the heap the runtime's variables keep; the values are known when the program is built, and they are set by code so that a first value may be anything code makes, an array that grows among them. A program with such variables starts in `runtime.run_main`, which sets them and then calls `main`. **`defer` and `errdefer`** have no instruction of their own. Lower keeps what the blocks around it have put off, and lowers it again, latest first, at each way out: the end of the block, `break` and `continue` for what was put off inside the loop, and `return` and a `?` that fails for all of it. A value that is given back is copied first, so that what runs after it cannot change it. An `errdefer` runs on the side where the function gives an error: a failing `?` is that side already, and a `return` or the end of the body tests the result when an `errdefer` is waiting, and lowers what was put off once for each side. While something put off is lowered, only what was put off before it is still waiting, so a `return` inside it cannot run it again. **Automatic wrapping** is decided by the checker's `accept`: a value that does not fit an option or a result as it is, but fits the type held, is let through, and one that fits both sides of a result is reported. Lower's `fit` then makes the `some`, `ok` or `err`, widening first. **A method that is read and not called**, `value.method`, is a small function Lower writes straight in the linear form: it carries a copy of the value in a cell and calls the method with it in front. A method with `var self` is not handled this way yet. **A method named through its type**, `point.sum`, is the method's own function, whose type the checker gives the value as a first parameter, a `var` one for a method with `var self`. **A `var` parameter in a function's type** is a `var_parameter`, which is found only among the parameters of a function, and which the checker reads to see that a call marks its arguments. A `move` parameter is a `move_parameter` in the same way. **A member declared in a function**, beside a type declared there, is checked where it is written and lowered as a function of its own that carries nothing: one that names a local of the function around it is not handled yet. `**` is worked out by the runtime in 64 bits (`power_signed`, `power_unsigned`, and `power_float` over `pow`) and narrowed to its type. **A type that holds itself** has the parts that do so kept in heap blocks, as the layout says. Lower does the keeping, so Emit only ever sees a pointer there: `make` and `write_field` put the part in a new block, and `take_payload` and `read_field` read it back. The address of such a field is not taken yet, since the block is shared by every copy of the value. A value of such a type cannot be shown yet. **`==` on values that are not single numbers** boxes both and calls the runtime's `equal`, which walks the two by the description of the first, as `show` walks one. **A cast between a variant and its number** is a chain of tests in the linear form, since a value is stored as which tag it has; each tag's number is kept with the tag. **Whether a match on a whole number leaves any out** is worked out from the spans its arms name (`spans_cover` in the checker). **A constant that is a whole number** is folded by the checker (`fold`), which keeps the number with the declaration. A use of its name is then checked as a number written there, with a type of its own to be decided and a fit to be checked, and Lower writes the number in that type. `$uint` and `$int` take their width from the same folding. A constant with a fraction is not folded: the checker marks it (`is_written_fraction`) and gives each use a float type of its own to be decided, and Lower works the constant out as an `f64` and narrows the answer where an `f32` is wanted. **A shared reference, `&t`,** is a type kind of its own, stored as the address of a block the runtime allocates. Lower reads and writes a field through that address, gives a `var self` method the address itself and any other method the value read from it. The description of one is `s` and the entry of what it is a handle to. **A function that never returns** fits where one giving any type is wanted (`converts`, for two function types whose parameters agree). Nothing is done to the value: the same function is passed. **A function written after a call** is the last argument: the checker checks it against the last parameter, and Lower passes it after the others. **A closure** is a function of its own and a block of addresses, one for each local of the functions around it that it names. The checker notes those as it resolves names: a use of a local from inside a function written in the local's own function is a capture, by that function and by every one between the two. A `var` that is captured is kept in a cell from the runtime's `allocate` from where it is declared, and both functions reach it by its address, as a `var` parameter is reached, so each sees what the other does and the variable outlives its function. A name that never changes is copied to a cell of its own where the closure is made, which reads the same. Inside the closure, `environment` gives the block, and each captured name is held by the address loaded from it. Every captured variable is on the heap, whether or not the closure escapes; nothing is worked out about that yet. A function written where a value goes becomes a function of its own, named by its number; one that uses a local of the function it is written in is not handled yet. With this, every function and every test of the tool and of `std` lowers. A loop may have a name, and a `break` or `continue` that names one jumps to that loop's blocks. A field that a record literal leaves out is set from the value its record gives it, lowered anew for each literal. An item of a fixed array inside another fixed array is changed in a copy of the inner array, which is put back in the outer one. A `break` with a value and comprehensions do not lower yet, and the checker does not handle them either. What Lower does not handle yet it reports as an error, as the checker does.

**A view is marked where it is made, unless it is known only to be read.** A view or a strand sees the items as they were when it was made, so its array has to be marked as shared, for the next change to copy it. Before Lower takes a function, `find_view_uses` goes over its nodes once, from the outside in, and says of each whether its value is kept, only read, or given back. What is done with a block, an `if`, a `match`, a record or a tag is done with the values in it. What is not looked at counts as kept, so a case that is missed costs a copy and never a wrong value.

- **A call asks what the function does with what it is given:** for each parameter, whether it holds on to a view in it and whether it gives it back. That is found once for a function, when a call first asks. A function that is still being gone over, as one that calls itself is, and one that only a value holds are taken to keep everything.
- **A function that gives back a view it makes has two versions,** as `first` does in `const first = (items: []int): [&]int { items[0..2] }`. The plain one marks the array. The other marks nothing, and is called where the caller only reads what it gets, as `first(items).len()` does.
- **What a function that outlives the call has captured** of its parameters is marked as it is captured, and a loop over a slice marks the array when the loop's body changes it.

This is where the language's larger constructs are taken apart: `match` becomes tests and branches, `defer` is copied to each way out of its block, and once more for a call that is cancelled in a program with tasks, `?` becomes a test and an early return, and a closure becomes a function and a block of the addresses of what it captured, in the frame or in cells as Escape found. A view or an item of a fixed array that is reached through an address, as a `var` parameter's or a cell's is, is taken there, never from a copy. The form itself is described in *The linear form*.

### Evaluate

Runs functions of the linear form while the program is built, for the checker, which asks for a value when it needs one: a `const`, a `const` argument, the condition of a `const if` or the items of a `const for`. What it needs is checked, then lowered on its own, one function at a time, and run; the checker keeps the value with the declaration, and Lower uses it in place of the code that made it.

- **Memory is one array of bytes,** and an address is a place in it. Values are laid out as the target lays them out, with sizes and offsets from `layout.ruka`, so a value the interpreter makes is written into the program as it is: a number, a bool or a rune as an operand, anything else as read-only data, with Write's rebase entries for the pointers inside it. A type is its id.
- **Every instruction kind is run.** A few functions of the runtime are done by the interpreter itself: `allocate`, what Emit does in place, and what the runtime takes from C's library. The rest of the runtime is lowered from `prelude/support.ruka` and run like any code.
- **A run reaches the system through the functions of C's library that `std` calls,** which the interpreter does itself, since its memory is its own and no address in it is one C could use: `fopen`, `fread`, `ferror` and `fclose` for a file, `opendir`, `readdir` and `closedir` for a folder, `getenv`, and `__error` or `__errno_location` with `strerror` for why one failed. So `std.files.read`, `std.files.list` and `std.process.variable` run while a program is built as they are written. A file is only read: one opened to be written stops the run, as does a path outside the folder the file being checked may read, and any other function from outside. A path is from the folder the tool runs in. What a run is shown is the C library of what the program is built for, not of the machine that builds it: an entry of a folder is laid out as that system lays one out. `getenv` of `RUKA_TARGET` gives what the program is built for, whatever the shell holds.
- **What compile-time code may not do is an error,** with the calls that led to it: calling outside, printing, the system. Reading a file goes through `std.files`, which the interpreter keeps below the boundary. `$embed` is a function of the prelude written over it; the checker runs a call of it where it is written, and keeps what the call gave for Lower.
- **Every instruction counts a step,** up to a fixed limit, and a panic is a compile error, each with the trail of calls.

Built so far: all of the reference's [Compile-time evaluation](./reference.md#compile-time-evaluation), with these gaps. A path read at compile time is not yet recorded for a rebuild, `break` and `continue` in a `const for` are not handled, a function value is not a `const` argument, and a method that uses `$caller()` is called but is not made a value. **Generics:** an instance is a copy of the function's syntax tree, checked with its `const` parameters bound, kept by its arguments and named by them, as `swap(int)`; an argument left out is solved from the others or from where the result goes, and a record literal there is an inline record, as an array of them is an array of one. **Types:** a function that gives a type is run where it is called, a type declared in a function is its own type with its own members, and a member with a `const` parameter declared there is generic, seeing the names of the function it is in. A function that takes or gives a type, or that may reach `$error`, runs only while the program is built; Lower reports the running program calling it. **`const if` and `const for`** keep a branch, or copy their body once for each item, as an instance copies a function. **Reflection** gives the prelude's `type_info` and the associated values of its types, and `$type` builds a record, a variant or an interface. **`$caller()`** is inferred: the checker notes each function whose body uses it, and Lower gives those a hidden last parameter, the address of a `record { file: string, line: u32 }`, which every direct call fills. Where such a function becomes a value, Lower makes a function that carries that place and passes it. One written inside another function gives its own place.

### Inline

Replaces a call of a small function by the function's own instructions, in the linear form, as Emit comes to each function it reaches. It is done in every build: it adds about 2% to the time a build takes, and a call that it replaces costs nothing. At 0.8.0 a loop of 200 million calls of a function that doubles a number took 214 ms before and 117 ms with it, where the same work written in place took 125 ms, and one of a method that adds two fields of a record took 376 ms and 106 ms.

- **A function is small when it has 11 instructions or fewer,** not counting those that only go to another block or give the result, and counted once its own calls of small functions are replaced, so a function that only passes on to a small one is small with it. `get` on an array has 11, and put where it is called takes about a tenth longer than when Emit wrote it in place; with a limit of 8 it stays a call, and a loop that reads by `get` takes a third longer.
- **No copy is made that only moves a value on.** What a function gives is made straight in the place its call's result goes, where nothing reads that place meanwhile, and a value made only to be copied on the next line is made where the copy goes.
- **The callee's temporaries come after the caller's, and its blocks where the call was.** What it gives goes where the call's result went. A callee of one block goes on in the caller's block, and one of several has its other blocks after that one and a new block after them, which each way out of it jumps to. The blocks keep the order they run in, as Emit's ranges count on.
- **A parameter is read as the argument itself where nothing can change the argument meanwhile:** the callee stores through no address and calls nothing, or the caller takes no address that leads to the argument. Otherwise the argument is copied first, as a call copies it. A number written in place is made a value first.
- **Some functions stay calls:** one that calls itself, also by way of others; one that reads what it captured; one with a cleanup for when its task is cancelled; one that never gives anything; and a test. So does a function whose body Emit writes, and one that calls such a function, since `frame_start` gives the frame of what called it. The prelude's `caller` is kept as those are, so a function that uses `$caller()` is always a call, with a place of its own to return to.
- **A function that is only ever called so is left out of the program,** as Emit builds only what a call or a function value still reaches.
- **A panic's trace will name the caller for what was put in it,** once there are traces, unless the lines say otherwise.

### Emit

Turns the linear form into steps, and the steps into a processor's instructions, which are aarch64's so far. Before a function is emitted, `emit/homes.ruka` gives each temporary a home: a register a call keeps, its slot of the function's stack frame, or nowhere when nothing reads it. Instructions read and write values where they are kept, and work in a few registers of their own between. A whole number of up to 4095 that is written out is added or taken away in the instruction itself, without being put in a register first, with overflow tested as it is for any sum.

A call to another function, or to a function of the C library, cannot be finished until every function has a place. Emit leaves such a spot blank and records a fixup for it.

**Steps are between Emit and a processor** (`emit/steps.ruka`). `emit.ruka` holds what is the same for every processor: the slots of a frame, where arguments go, how each instruction of the linear form is done. It writes steps: load and store, work on two registers, compare and jump, call, take an address, stop. A step names registers by what they are for (`first`, `argument(0)`, `environment`) and has no encoding. A check is part of a step, as `checked` is arithmetic that jumps when the result does not fit, so a step never leaves flags for the next. A processor's part, `emit/aarch64_part.ruka` or `emit/x86_64_part.ruka`, gives the registers and turns each step into instructions: it decides how a large number or a far offset is reached, how a check reads the flags, and tells Emit, in a `machine`, how many arguments registers hold and how large a frame may be. Emit is told the processor, and gives its steps to that one's part. What follows says what the two do together on aarch64, and then what differs on x86-64.

The instructions are values (`src/compiler/emit/aarch64.ruka`), not bytes, and each prints as a line of assembly. The tests compare that text, and it is what is read when debugging:

```
_f:
    stp x29, x30, [sp, #-16]!
    mov x29, sp
    sub sp, sp, #32
    str x0, [sp]
    str x1, [sp, #8]
L0:
    ldr x9, [sp]
    ldr x10, [sp, #8]
    adds x9, x9, x10
    b.vs L1
    str x9, [sp, #16]
    ldr x0, [sp, #16]
    add sp, sp, #32
    ldp x29, x30, [sp], #16
    ret
L1:
    brk #1
```

- **A frame is the registers the function saves, then the slots of the temporaries that have one,** widest first, made up to a multiple of 16 bytes. A slot is found by its offset from the stack pointer.
- **Values that are not needed at the same time share a slot** (`emit/slots.ruka`). Values are given slots from the largest, each the first slot that no other value is needed in at any place of its range. Two that one instruction reads and writes have a slot each, since a large value is written a part at a time.
- **A value whose address is taken is needed for as long as anything that may lead to it is:** the address, a view, a strand, a function that captured it, what a call gave back that may hold one of those, and whatever one of them was put in. A value passed to be read is only led to by a view of a fixed array in it, as a function cannot take the address of what it may only read. A value has its slot to itself where the program takes its address with `raw.address_of` or `raw.items`, where such an address is made a number, and where one is stored somewhere that is not followed. One way is not seen: a function that takes the address of its `var` parameter and gives it back as a number.
- **Values are kept in `x19` to `x28`,** which a call keeps, so a value in one lasts through any call. A function saves those it uses in its frame as it starts and puts them back as it returns. A value has a register when it is held in one, a number, a truth, a rune, a pointer or the bits of a number with a fraction, and Emit never needs its address. A pointer that is read after a call has its slot all the same, since the collector finds what a call keeps only in the frame, by the call's map; so does a value whose address is taken, a value more than a register holds, and the item a `push` is given, which is passed by its address. A value nothing reads is kept nowhere, and a constant or a copy into it is left out.
- **Registers are given by a linear scan.** Each value is live over one range of places, the instructions in the order of the blocks, from the first place to the last where it may be needed, which covers a loop it is live in. Ranges are given registers in the order they start, the lowest that is free; a register is free again where its value is last read, as an instruction reads all it reads before it writes. When none is free, the range that ends last keeps its slot for the whole of its life. A value that the next instruction only copies is made where it is copied to, which leaves the copy nothing to do.
- **`x9` to `x12` are the working registers.** An instruction reads a value from its register where it has one, and otherwise loads it into them; it works out its result in the value's register, or in them and stores it. An instruction counts on nothing being in a working register from the one before. Once a function's steps are all there, `emit/reloads.ruka` goes through them in order with the words of the frame each register is known to hold, and a load of one of those becomes a copy of the register, or nothing. What is known ends at a label, at a call, and at a store through an address.
- **A comparison of whole numbers that only the branch after it reads is not stored.** It becomes a comparison and a conditional branch to where the branch goes when it does not hold, and a number of up to 4095 is compared as it is written. A jump to the line just after it is left out.
- **A value far from its base is reached in two steps.** An instruction reads, writes or adds at most 4095 bytes from a register. A frame of many values, or a large record, puts things further off, so the whole units of 4096 are added first, into `x17`, or into `x16` when what is stored is in `x17`, and the rest is the offset; the stack pointer is moved in the same two steps. A frame may be up to 4095 units of 4096 bytes.
- **A value of more than 64 bytes is copied in a loop**, a word at a time, counted in `x13` to `x15`, which nothing else uses; what is left after the whole words, and any smaller value, is copied piece by piece.
- **A function as a value is two words:** where its code is, and what it captured, which is zero for a function that captured nothing. The address of the code is taken with `adrp` and `add`, as a text's is, which reach a function however far off it is; Write finishes them with where the function is. A call of such a value passes its arguments as any call does, then loads the first word into `x16` and the second into `x17`, and calls through `x16`. The two are loaded last, since reaching an argument that is far off works in `x17`. A function that captured something keeps `x17` before it does anything else; any other never looks at it.
- **An argument that no register is left for is passed on the stack.** Arguments take `x0` to `x7` in order; from the first that does not fit, each goes in the words at the bottom of the caller's frame, which keeps as much room there as its call that passes most needs. The callee finds them above its frame, past the saved frame pointer and return address, at `x29` plus 16. This is the tool's own rule, not C's, so a function from outside cannot be passed more than the registers hold.
- **A block is a label** with the block's number. Labels are numbered within a function, and the labels Emit adds for its own tests come after the blocks'.
- **A checked instruction tests the flags** and branches to one label at the end of the function where the program stops. Signed addition and subtraction test the overflow flag, and unsigned ones the carry. A product is tested through its upper 64 bits. Division tests for a zero divisor in every mode, and a checked signed division for the smallest number divided by -1. A checked shift tests that the amount is under 64.
- **A panic calls the runtime's `panic`** with its message, which prints it and ends the program. A program emitted without a runtime, as the tests of this stage are, stops at `brk #1` instead.

- **A register always holds a whole 64-bit value.** A narrower integer is made up to 64 bits when it is loaded, by its sign or with zeroes, and only its own bytes are stored. What a function from outside gives back is made up the same way, as C leaves the bits above a narrow result as they were. Arithmetic that could leave more bits than the type has is followed by a test: the result is cut to the type's width and made up again, and the program stops if that changed it. Wrapping arithmetic keeps the cut result. Two values of 32 bits or fewer cannot overflow a register, so only types wider than that also test the flags. This is what makes `i17` work as well as `i8`.
- **A record, a variant, an option or a result stays in its slot.** Its slot is made up to whole words, and it is moved from one place to another eight bytes at a time, then four, two and one, through `x12`. A field is read or written at its offset in the slot, a tag is the bytes at the start, and what a tag holds is at the payload's offset. The address of a value is the address of its slot, and a `var self` or a `var` parameter is read and written through the register that address was loaded into.
- **A value passed in registers is a word or two of its slot.** One of 16 bytes or fewer is loaded into one or two argument registers and stored again by the callee. A larger one is passed as the address of the caller's slot, which Lower takes (`passed`), and the callee reads it there. Lower copies it first only where the same call also passes an address the callee could change it through, so that what a call is given does not change under it. A large result is written at the address that arrived in `x8`, which the callee keeps in a slot of its own. A value of no bytes takes no register.
- **A text that is written out is kept once,** among the program's texts, and is known by a number. The string made from it is the address of its bytes, taken as the page it is in and then its place in that page, and its length.
- **A string and a view are a pointer and a length in a slot; a fixed array is its items in a slot.** The address of an item is the start, which is the pointer or the slot itself, and the index times the size of one item. An index is tested against the length before it is used, read without a sign, so that one below zero fails the same test. A part of a string or of an array is tested the same way and is the start moved on, with the number of items between its ends. `$fill` stores the value in each item in turn.
- **A cast to a wider type only moves the value.** A cast that may lose the value stops the program when it would: to a narrower type by the test of its width, between a signed and an unsigned type of 64 bits by the top bit, and from an unsigned type to a narrower signed one by the bits at and above the new sign.

Built so far: functions over integers of up to 64 bits, booleans and runes, and over records, variants, options and results made of those, with arithmetic in its checked and wrapping modes, bit operations, shifts, comparisons, `not`, casts between integers, fields, tags and what they hold, methods and parameters that change a value in place, branches, and calls whose arguments fit in eight registers. A function that uses anything else is reported by name and left out. Strings, views and fixed arrays are built where no memory has to be found: a text that is written out, a length, an item read or changed, a part, a view of a fixed array, and `$fill`. An option of a pointer has no flag: `#none` is stored as zero, `some` as the pointer, and its tag is whether the word is zero. A call of a function from outside passes its arguments as any call does, then takes the page of the function's slot, reads the slot and calls the address in `x16`. **Numbers with a fraction** are held in a slot as their bits, 4 bytes for an `f32` and 8 for an `f64`, and are moved like any other number. To be worked on, the bits go to `d0` and `d1` (`s0` and `s1` for an `f32`) with `fmov`, and the answer comes back the same way: `fadd`, `fsub`, `fmul`, `fdiv`, `fneg`, and `fcmp` for a comparison, whose conditions are chosen so that what is not a number is neither less than, greater than, nor equal to anything. Such arithmetic never stops the program. A number written in the source becomes its bits in the compiler (`src/compiler/float_bits.ruka`), which works them out in whole numbers of any length so that they are exactly the nearest `f64`; an `f32` is made from that `f64` by `fcvt` when the program runs. `scvtf` and `ucvtf` make a number with a fraction from a whole one, and `fcvt` changes between the two sizes. `fcvtzs` and `fcvtzu` drop the fraction; the processor notes in `fpsr` a number that does not fit the register or is not a number, the note is cleared before and read after, and the program stops if it is set or if the whole number does not fit a narrower type. Not built yet: `%` and `**` on numbers with a fraction, a field kept on the heap, whole numbers of more than 64 bits, and comparing two records or variants. A function that needs something the runtime lacks names it: `it needs runtime.equal, which the runtime does not have yet`.

**On x86-64,** the same steps become the instructions of `src/compiler/emit/x86_64.ruka`, which are values in the same way, printed in Intel's order as LLVM prints them. Each is in one form, so the length of an instruction never depends on what it reaches: a place in memory has a 32-bit offset, a number all 64 of its bits, and a jump, a call or an address a 32-bit distance, counted from the end of the instruction. The tests give each instruction's bytes and its text, and the bytes were checked by giving them to LLVM's disassembler, which printed the same text. What the x86-64 part does differently:

- **Arguments are in `rdi`, `rsi`, `rdx`, `rcx`, `r8` and `r9`,** as C's are, and the rest go on the stack as on aarch64; a result comes back in `rax` and `rdx`. Numbers with a fraction for a function from outside are in `xmm0` to `xmm7`, and one comes back in `xmm0`.
- **Values are kept in `rbx` and `r12` to `r15`,** which a call keeps, as on aarch64. The working registers are those a call does not keep, and there are too few for each that a step names to have its own: `r10` and `r11` are the first two, and also carry the address a large result is written to and what a function called as a value captured, which are filled last before a call and taken first after it starts; the address of a function called as a value is in `rax`; the third and fourth are `r9` and `rdx`, and a long copy counts in `rsi`, `rdi` and `r8`, which are argument registers no step works in while an argument is in them. So that one is free, a function copies what was passed by its address once it has taken every argument, the address waiting until then at the start of the slot it is copied to. `rax`, `rcx` and `rdx` are the part's own within a step; numbers with a fraction are worked on in `xmm8` and `xmm9`, with `xmm14` and `xmm15` the part's own.
- **An instruction writes over what it reads first,** so a step of three registers puts its left side in the target first. When the target is the right side, the two are swapped if that gives the same, and otherwise the right side is kept in `rax`. A division works in `rax` and `rdx`, and a shift counts in `cl`.
- **A check reads the flags as the processor sets them:** overflow after signed arithmetic and an unsigned product, the carry after an unsigned sum or difference. A comparison of numbers with a fraction is unsigned on x86-64, and one that is not a number sets the parity flag, which equal and not equal test too; less is greater with the two sides swapped, so what is not a number is not less than anything.
- **What the processor has no instruction for is made of others,** each with labels of its own: a whole number without a sign to or from a number with a fraction, through the signed instructions and 2^63, and negating a number with a fraction, by its top bit. A number with a fraction changed to a signed whole number that does not fit gives the least one, so that answer is changed back and compared, and the program stops if it differs.
- **The registers C expects a function to keep,** `rbx` and `r12` to `r15`, are saved by each of Ruka's functions that uses them. C's `main` also keeps them for glibc, which calls it.

**Encoding.** `arm.encode` turns one instruction into the 32 bits the machine reads, and `x86.encode` into its bytes. A part's `assemble` encodes every function into one run of bytes, with a symbol for where each function starts. A branch inside a function is finished there, since both of its ends are known; on x86-64 the length of each instruction is known before it is encoded, so where each label is is found first. A call is encoded as going nowhere and recorded as a fixup, for Write, at the place of its instruction on aarch64 and of the 32 bits of its distance on x86-64, which end the instruction. The encoder's tests hold the words the system assembler gives for the same instructions.

### Write

Lays the functions and data out in the executable, fills in the fixups, and writes the file, in the format of the system it is for. `write/write.ruka` picks the format.

#### macOS

Two rules of the platform shape the file:

- An executable must be loaded by `dyld` and reach the system through `libSystem`; fully static executables are not supported. Outside functions are therefore imports that `dyld` binds.
- An executable must carry a code signature. An ad-hoc signature is enough, and this stage writes it.

The file is a Mach-O executable, as small as the system accepts (`src/compiler/write/macho.ruka`):

| Part | Holds |
| --- | --- |
| header and load commands | what is where: 600 bytes, or 752 when there are slots |
| `__TEXT` | the header, the commands, the code straight after them and then the bytes of the program's texts, made up to a 16 KB page |
| `__DATA_CONST` | one page of slots, one for each function from outside. Only a program that calls such a function has it. |
| `__LINKEDIT` | the table of fixups, where each function is and its name, and the signature |

- **Eleven load commands, or twelve:** the three segments (`__PAGEZERO`, `__TEXT`, `__LINKEDIT`) and `__DATA_CONST` when there are slots, the chained fixups, the symbol table and its grouping, the loader (`/usr/lib/dyld`), the build version (macOS 11.0), the entry point, `libSystem`, and the signature. There is no exports table, no UUID and no unwind information.
- **The table of symbols has each function of the program,** every one local to it, and `runtime.entry`, the instructions Write adds. A stripped program's is empty.
- **The program is loaded at 4 GB,** above an empty `__PAGEZERO` that catches null pointers, and may be moved by the loader. Its code reaches everything by distance, so nothing needs fixing when it moves.
- **Calls are finished here.** Each fixup from Emit becomes the distance from the call to its target's symbol.
- **So are the addresses of texts.** The texts are read-only, so they sit in `__TEXT` after the last instruction, outside any section. An instruction that takes a text's page is finished with the number of 4096-byte pages from its own page to the text's, and the one after it with the text's place in that page.
- **A function from outside is called through a slot.** `dyld` cannot change the code, so the program keeps a word for each outside function in `__DATA_CONST`, and the table of fixups tells `dyld` which function of which library belongs in each. `dyld` writes the addresses before the program starts and then makes the page read-only. A call takes the page of the slot, reads the slot, and calls the address it held, in `x16`, which the platform sets aside for this. Each function has one slot however often it is called, and every one is looked for in `libSystem`.
- **The entry point is a few instructions Write adds** after the program's functions. `dyld` calls it as C's `main`; it calls the program's `main` and returns, and what it returns is the exit code: what `main` gave, or zero for a `main` that gives nothing. The runtime's `start` will take its place.
- **The signature is ad hoc:** a code directory with the SHA-256 of each 4096-byte page of the file before it, in a wrapper that holds only it. The hash is `src/compiler/sha256.ruka`.

The variables of files are in a segment of their own, `__DATA`, with one section, `__bss`. Emit gives each a place among them, a word apart at least, and reaches one with `adrp` and `add`, which Write finishes as it does those that reach a text. The segment is read and write, comes after the slots in memory, and takes none of the file: its section is zeros the system fills in, so what follows it is that much further on in memory than in the file. The table of fixups counts it among the segments, with nothing to fill. Built so far: an executable from any program Emit handles, and the slots and fixups for functions from outside. `raw.extern` is what reaches one from Ruka. `dyld_info` lists the slots of such a program as the system linker's are listed. An executable has been run on the machine: a `main` that returns a number ends with that exit code, and `codesign -v` accepts the file. `ruka build <file>` in `src/main.ruka` runs every stage and writes the program to `.ruka/build/` under the file's name, through `std.files.write_program`.

#### Linux

The file is an ELF executable (`src/compiler/write/elf.ruka`), loaded at 4 MB, a fixed address, so a pointer in its read-only data is written as it is. It has sections only for what a debugger and a profiler look for, described below. Three segments are loaded, with nothing between them in the file:

| Segment | Holds |
| --- | --- |
| read and execute | the headers, the code, and the bytes of the program's texts |
| read | the loader's name, the functions from outside and their names, a fixup for each slot, the program's own functions and their names, and the values worked out while the program was built |
| read and write | what the loader is told, the slots, and then the variables of files, which take none of the file |

- **The program's functions are a table of symbols,** `.symtab`, with where each one is, how long it is and its name, in `.strtab`, without the underscore that macOS puts in front. Both are loaded, so that a program can read its own. The headers of the sections are at the end of the file: those two, `.text`, and `.shstrtab`, which names them. A stripped program has none of this.
- **Each segment has pages of its own in memory,** 64 KB each, the largest an aarch64 Linux uses, which x86-64's 4 KB pages divide. Each is at the place in its page that it has in the file, and a page or two further on, so the file holds no padding.
- **The loader fills every slot before the program starts,** and then closes what it was told and the slots to writing. The variables are on the page after. The stack is not executed.
- **Functions from outside are named with no version,** so a program is not tied to the glibc of one release. It names `libc.so.6`, and `libm.so.6`, which has `pow`. The oldest a program is made to run with is glibc 2.35, which Ubuntu 22.04 has, and it is tried on that and on a current one.
- **A program starts at a few instructions** (`start_code` in each part) that call glibc's `__libc_start_main` with the arguments the kernel left on the stack and the function that is C's `main`, which is the one macOS programs have. glibc sets itself up, calls it, and ends the program with the code it gives.
- **What differs by processor** is the number the header gives it (183 for aarch64, 62 for x86-64), the loader (`/lib/ld-linux-aarch64.so.1`, `/lib64/ld-linux-x86-64.so.2`), and the kind of fixup that fills a slot (`R_AARCH64_GLOB_DAT`, `R_X86_64_GLOB_DAT`).
- **C's names have no underscore in front** here, as they have on macOS, so Emit names a function from outside as it is declared, and the Mach-O writer adds the underscore.
- **`scripts/linux.sh target command`** runs a command in a container of that target, with `--oldest` for the older glibc, and `scripts/test-linux.sh` runs the tests there (see [Tests](#tests)).

## The linear form

What Lower produces and Emit reads. A function is a list of basic blocks. A block is a list of instructions and ends in exactly one instruction that leaves it. An instruction reads temporaries and may write one.

A temporary is numbered within its function and has a type, which may be any type: a number, a pointer, a whole record. It may be assigned more than once. The function's parameters are its first temporaries.

| Group | Instructions |
| --- | --- |
| Values | `constant`, `string`, `function`, `copy` |
| Arithmetic | `add`, `subtract`, `multiply`, `divide`, `remainder`, `negate` |
| Bits | `and`, `or`, `xor`, `not`, `shift_left`, `shift_right` |
| Comparison | `equal`, `not_equal`, `less`, `less_equal`, `greater`, `greater_equal` |
| Conversion | `widen`, `narrow`, `to_float`, `to_integer` |
| Parts | `field`, `set_field`, `tag`, `payload`, `make_variant` |
| Memory | `load`, `store`, `address_of`, `field_address`, `item_address`, `length` |
| Checks | `check_index`, `check_range` |
| Calls | `call`, `call_runtime`, `call_value`, `call_outside` |
| Cleanup | `cleanup`, which starts it and does nothing |
| Leaving a block | `jump`, `branch`, `switch`, `return`, `panic`, `end_cleanup` |

- **One instruction, many types.** `add` adds two integers or two floats; the type of its temporaries says which, and how wide.
- **Overflow is a mode.** Each arithmetic instruction carries one of three modes: checked, wrapping or saturating, for `+`, `+%` and the `saturating_` methods. A checked instruction panics on overflow; Emit writes the test.
- **Checks are separate.** An index is checked by `check_index` before `item_address`, so a later pass can remove a check that is proven without touching the access.
- **Calls come in four kinds:** `call` to a known Ruka function, `call_runtime` to something the runtime does, `call_value` through a function value, and `call_outside` to a symbol of the C library.
- **A call may go on at another block** when its task is cancelled. A block whose calls may is printed with which: `block3: or block2 when cancelled`.
- **The runtime is called by name.** `call_runtime` names what is wanted (`join`, `push`, `slice`, `text_of`) and is printed `call runtime.push(t1, t2)`. As with any instruction, the types of its temporaries say which code Emit writes for it.
- **Allocation is a call** to the runtime, not an instruction, so the linear form knows nothing of the heap.

```
function sum(t0: []int): int
block0:
    t1 = constant 0
    t2 = constant 0
    jump block1
block1:
    t3 = length t0
    t4 = less t2, t3
    branch t4, block2, block3
block2:
    t6 = item_address t0, t2
    t5 = load t6
    t1 = add checked t1, t5
    t2 = add checked t2, 1
    jump block1
block3:
    return t1
```

This text is also what Lower's tests compare against.

## Values in memory

How each kind of value is stored. Lower, Emit and the runtime all rely on this.

| Value | Stored as |
| --- | --- |
| `int`, `uint` | 64 bits |
| `iN`, `uN` | the smallest of 1, 2, 4, 8 or 16 bytes that holds N bits |
| `f32`, `f64` | 4 and 8 bytes |
| `bool` | 1 byte |
| rune | 4 bytes |
| record | its fields, inline |
| fixed array `[n]t` | its items, inline |
| string | a pointer to its bytes and a length: 16 bytes. The bytes are UTF-8, never change, and have no terminator. |
| view `[&]t` | a pointer to the first item and a length: 16 bytes |
| dynamic array `[]t` | one pointer to a heap block holding a pointer to the items, a length and a capacity. Copies of the array share that block until one of them is changed, which is given a block of its own first. |
| shared reference `&t` | one pointer to a heap block holding the `t` |
| variant | a tag, then room for its largest payload. The tag is the smallest unsigned integer that can number the cases. One of two cases, where the first holds nothing and the second holds one pointer (a dynamic array, a `&t`, a `raw.ptr`), has no tag, and zero means the first: so `?[]int` is one pointer, and so is a program's own `variant { last, next: []int }`. |
| option `?t`, result `t!e` | as the variants they are: `#none` then `#some`, and `#ok` then `#err` |
| function value | a pointer to the code and a pointer to what it captured: 16 bytes. A plain function captures nothing and the second pointer is zero. |

**Records are reordered.** The compiler stores a record's fields largest alignment first, keeping the written order among fields of equal alignment, so no record wastes space on padding however it is written. The order is fixed once, when the type is checked, and every later stage uses that one order. There is no exception, and no way to ask for the written order.

**A structure from outside the program is not a record.** The C library reads and fills memory at offsets fixed by its C definitions. The few functions that call it read and write values at those offsets through a pointer, and convert to and from ordinary records. A record is only ever laid over memory that Ruka code itself wrote.

**A recursive type is stored behind a pointer.** A type that contains itself cannot be inline, so the compiler puts the recursive part in a heap block. The part is a whole field of a record, or the whole of what a tag holds: when a value of the field's type holds a value of the record inside itself, the record stores a pointer to a heap block with the field in it. In `record { value: u8, next: ?node }` the `next` field is a pointer to a block that holds the `?node`. Deciding by the field, not by the place inside it where the type comes round again, keeps one layout for each type wherever it is used. This is not visible in the language.

**A variant's tag is first,** in one byte for up to 256 tags, and what a tag holds starts at the first offset after it that suits every tag's payload. An option numbers `none` 0 and `some` 1, and a result `ok` 0 and `err` 1.

**A value of any type,** which is what `std.console` takes to print, is one pointer to a heap block that starts with the address of a description of the value's type, then holds the value.

These rules are `src/compiler/layout.ruka`, which works out a size, an alignment and the offset of each part for any type, and prints them as the text its tests compare:

```
mixed: 32 bytes, aligned to 8
    count at 0, 8 bytes
    name at 8, 16 bytes
    letter at 24, 4 bytes
    half at 28, 2 bytes
    flag at 30, 1 byte
    small at 31, 1 byte
```

**Every heap block starts with a header word,** just before the address a value holds, so nothing that reads the block steps over it. The runtime's `allocate` writes it, given the block's size and shape, and Lower, Emit and the runtime work the shape out from the type, with `shape_of` in `layout.ruka`.

| Bits | Hold |
| --- | --- |
| 0 | the mark that says the block is shared, which a write copies the block for first |
| 1 | whether the block may hold pointers; when it is clear, the rest is zero |
| 2 to 7 | how many words one item of the block is, from 1 to 63 |
| 8 to 63 | one bit for each of the item's first 56 words, set where the word may be a pointer |

The block is so many items, one after another: an array's items are, and a cell or a record's block is one item. A word is noted where it may be a pointer: one that is a pointer under one tag of a variant and not under another is noted, as is a function's captures. The code of a function and the bytes of a string literal are in the program, not the heap, and the collector ignores what does not point into the heap. An item of more than 63 words, or with a pointer past its 56th, has a size of zero, which says any word may be a pointer. The collector never moves a block, so such a word that is not a pointer can only keep a block alive.

A shape is a number known when the program is built, so making a block reads nothing to find it. The blocks of a value worked out while the program is built are in the program's data, and their headers have the mark set, since nothing writes there. A block is a whole word after the header, not 16 bytes: nothing the emitters handle needs more, and `i128` and `u128` are not emitted yet. The collector finds pointers on the stack by the stack maps Emit writes, below.

**Each call has a stack map,** when the program's runtime has `allocate`: which words of the frame may hold a pointer while the call is under way. A value is in it when it is written before the call and read after it, or when its address is taken, it has been written and something may still lead to it, which is for as long as it has its slot; for a call to the runtime and for a panic the call's own operands are in it too, since Emit may read them after a call it makes inside. Only the words of a value's type that may be pointers are, as `layout.note_pointers` says. `roots.ruka` works this out once for each function, over the temporaries whose type may point. Such a value is kept in its slot, never in a register, so a map names only words of the frame. A call to a function of the system's C library has no map. A map's words are said as how many words below where the frame starts each is, nearest first, since the frame pointer points there on both processors.

The maps are a table after the code, `_runtime:stack_maps`, on a multiple of 8 and made up to one, with every place said from the table so that nothing is moved when the program is loaded. A call is found by the place it returns to. Every number below the header is a LEB128 varint unless said otherwise:

| part | what it holds |
|---|---|
| header | four `u32`: how many calls, how many words of the variables, how many groups, and where the maps start, from the table |
| groups | two `u32` for each 32 calls, in the order of their places: how far before the table the group's first place is, and where its entries start |
| variables | a `u32` for each word of the program's variables that may be a pointer, counted from the first |
| entries | for each call, how far its place is past the one before it, 0 for a group's first, and where its map starts, from where the maps start |
| maps | each map once: a head of twice how many words it has, followed by each word as how far past the one before it it is; or a head of twice the bytes plus one, the nearest word, and a bit for each word from it. Whichever is shorter is written |

### Calls

Ruka functions call each other much as C code does on the processor: the aarch64 procedure call standard, with Apple's variations on macOS, and the System V convention on x86-64. Calls to the C library therefore need no adapter, debuggers and profilers can read the stack, and a function saves the registers that C expects kept which it uses. On aarch64 it saves them, and puts them back, two with each instruction. Other words that are side by side, as the two of a text, are read and written one by one, since reading two at once that were written one by one was measured to be slower.

- The first integer or pointer arguments go in `x0` to `x7` on aarch64, and in `rdi`, `rsi`, `rdx`, `rcx`, `r8` and `r9` on x86-64. The rest go on the stack by the tool's own rule, not C's (see [Emit](#emit)), so a function from outside is passed no more than the registers hold.
- A value of up to 16 bytes is passed in one or two registers. A larger one is passed as a pointer. The standard has the caller make a copy and pass a pointer to that; a Ruka caller passes its own value's address, and copies the value first only where the call also passes an address that the function could change it through. A call into the C library with such a value will need the caller's copy, and none is made yet.
- A result of up to 16 bytes comes back in `x0` and `x1`, or `rax` and `rdx`. For a larger one the caller makes room and passes its address in `x8`, or in `r15` on x86-64, where C passes it in `rdi` as a first argument. Ruka keeps it apart from the arguments on both, and no function from outside gives one.

**Built so far, numbers with a fraction differ from this.** Between Ruka functions one is passed and given back as its bits in a general register, and a record of them as any record is. Only a call of a function from outside follows the standard: each `f32` or `f64` argument goes in the next of `d0` to `d7`, or `xmm0` to `xmm7`, counted apart from the general registers, and a result of one is taken from `d0` or `xmm0`. Passing them the standard's way between Ruka functions, records of up to four of them included, is still to come.
- Every function keeps the frame pointer chain in `x29`, or `rbp`, which is what a stack trace walks.

### Panics

A panic prints its message and a stack trace to standard error and ends the process with a non-zero exit code. It does not run `defer`s, so the compiler writes no unwinding information and no second way out of a function. The executable carries its functions' names, unless it is [stripped](#build-modes), and is to carry a table from code addresses to source lines for the stack trace.

## Runtime

Every compiled program includes a runtime: allocation, the garbage collector, the task scheduler, and calls into the system. The runtime is written in Ruka. It lives in `prelude/`, beside the prelude's own two files, `root.ruka` and `raw.ruka`: `memory.ruka`, `stack.ruka`, `tasks.ruka`, `events.ruka`, and `support.ruka`, which holds what compiled code calls by name and empties as those functions become methods of the prelude's types. The compiler knows a small, fixed set of its functions by name and writes calls to them: `start`, which runs before `main`; `allocate`; and `panic`.

That needs raw memory access and declarations of functions that live outside the program, which come from the low-level layer above.

**How it gets into a program.** A build adds `prelude/support.ruka` to the program's files, though nothing imports it, and it is checked, lowered and emitted with them. It is read from the `prelude` folder beside the tool's `bin` folder, as `std` is. Its files have paths that start with `runtime:`, and Lower names each of its functions `runtime.` and then the name it is declared with. That name is how Emit finds one: a `call_runtime` of `concatenate` is a call of the function named `runtime.concatenate`, with the arguments passed as any call passes them. So adding something the compiler leaves to the runtime is writing a function of that name there, when its arguments and result are of types Ruka can name.

**Only what `main` reaches is built.** Emit starts from `main` and emits each function that an emitted one calls, so the part of `std` or of the runtime that a program does not use is left out of it, and need not be something the compiler handles yet. A test is never part of a built program.

**A value of any type reaches the runtime in a box.** `$print`, a string's braces and `std.console` take values of any type, and the runtime has one function for all of them. Emit puts such a value in a block from `allocate`: the address of a description of the value's type, then the value as it is stored anywhere else. The runtime's functions take the address of the box. Lower gives a value that is written out, as `'a'` and `7` are, a temporary of its type first, since a number alone does not say whether it is a rune.

**A description is text the runtime reads** (`src/compiler/describe.ruka`). It describes a type and every type that one is made of, each once, in a numbered entry; entry 0 is the type itself. The text starts with where each entry is, six digits an entry, and the entries follow, a line each. An entry starts with a letter for the kind of type, and each number or name in it ends with a space: `t` a string; `i8` or `u2` a whole number with a sign or without and its size in bytes; `d8` or `d4` a number with a fraction and its size; `b`, `c`, `v` a `bool`, a rune, `void`; `rpoint 2 x 8 1 y 0 2 ` a record with its name, field count, and each field's name, offset and entry; `e1 8 2 circle 1 empty 3 ` a variant with its tag size, which is 0 when zero stands for its first tag, where what a tag holds is, its tag count, and each tag's name and entry; `a8 1 ` and `w8 1 ` an array that grows and a view, with an item's size and entry; `f3 8 1 ` a fixed array with its count; `g1 8 16 ` a range, with the entry of its ends, where its last end is and where what says whether that end is in it is; `p` a pointer. Entries are numbered, not written inside each other, so that a type that holds itself can name its own entry. A description is kept with the program's strings. A number with a fraction, a function, a whole number of more than 64 bits and a part kept on the heap cannot be described yet, and printing one is reported when the program is built.

**A `main` that can fail is run by a function Lower adds**, `runtime.run_main`: it calls `main` and gives the exit code 0, or, when `main` gives an error, has the runtime's `main_failed` print `error: ` and the error to standard error and end the program with the code 1. The program then starts there. A `main` that gives a number or nothing is started as it is.

**An array that grows is the runtime's record.** The one pointer a program holds is the address of a block with where the items are, how many there are, and how many there is room for, in that order, a word each. Emit reads the first two itself: a length is the second word, and the address of an item starts from the first, so reaching an item, a `for` loop, a view and a part of such an array need no call. `get`, `push` and `pop` are written in Ruka in the prelude, which reads the same three words through `block(t)`, and `push` calls the runtime only for more room. Items of an array that is written out are added by the runtime's `push`, which cannot name their type, and so is given where an item is and how many bytes it is. Room doubles when it runs out, starting at four items, and the old room is not given back.

**Built so far** (`prelude/support.ruka`): `allocate`, in `prelude/memory.ruka`, which gives blocks from regions of 256 KB that it maps from the system, by size class, as [the plan for 0.4.0](plans/0.4.0.md) describes; `panic_text`, which writes `panic: ` and the message to standard error and ends the program with exit code 1; `concatenate`, behind `+` on strings; and `text_equal`, behind `==` on strings and strings in patterns. A check that fails calls `panic_text` with what failed: `a number is too large or too small for its type`, `a number was divided by zero`, `a number was shifted by more bits than it has`, `a number does not fit the type it is cast to`, `an index is outside the array or string it is used on`, or `a range is outside the array or string it is taken from`. Each function has one place for each of those it can say. `text_of` turns what a box holds into text, for a string's braces; `print`, `space` and `end_line` are behind `$print` and `$println`; and `host_write` is `host.write`, which `std.console` prints through. A name Lower writes with a dot, as `host.write`, is declared with an underscore. `new_array`, `grow`, `push` and `pop` are the arrays that grow. `host_allocate`, `host_collect` and `host_in_use` are `host.allocate`, `host.collect` and `host.in_use`, over the collector in `prelude/memory.ruka`. `show` walks a description and a value together and writes the value as it is shown: a record as `point { x = 1, y = 2 }`, a variant as its tag and what it holds, `#some(…)` and `#none`, `#ok(…)` and `#err(…)`, an array as `[1, 2]`, and a string or a rune inside any of these in quotes. The other functions of the layer under std are in `std/host.ruka`, over the system's C library: `read_text` and `read_bytes` (`fopen`, `fread`), `write_text`, `write_bytes` and `write_program` (`fwrite`, then `chmod` for a program, which is written as a new file), `make_folder` (`mkdir`, for each folder on the way), `arguments` (`_NSGetArgv`, without the program's own name), `path` (`_NSGetExecutablePath`) and `exit`. A failure is `not_found`, `permission_denied` or `is_directory`, from the number the system gives, or else what `strerror` says. Programs built from the tool's own `tokens`, `tree` and `check` commands, over its scanner, its parser and its checker, print what the interpreted tool prints for the Ruka files in this repository; the built checker checks the whole tool in a fifth of a second. **The tool builds itself.** `ruka build src/main.ruka` makes a native `ruka` in under a second; that program, with `std` and `runtime` beside its `bin` folder, builds `src/main.ruka` again, and the two programs are the same byte for byte. `list_folder` (`opendir`, `readdir`) and `run_program` (`posix_spawn`, `waitpid`) are behind `std.files.list` and `std.process.run`. The functions of a run of tests, `tests_begin`, `test_line`, `test_start`, `test_passed`, `test_failed` and `tests_end`, are described under [Tests](#tests); the time is read with `clock_gettime_nsec_np`, and a test's copy of the program is made with `fork`, `pipe`, `dup2` and `waitpid`. `text_of_float` shows a number with a fraction as the fewest digits that are that number and no other, found by asking `ecvt` for one digit more until `strtod` reads the same number back, then written with a point, with `.0` after a whole one, or with an exponent as `1e+21` and `1.5e-7`; `nan`, `inf` and `-inf` are the rest. An `f32` is shown as the `f64` it is. Not built yet: `start`, the stack trace of a panic, `$fill` of an array that grows, printing functions, and comparing records and variants.

**The collector** is in `prelude/memory.ruka`, beside the heap, and never moves a block. It reads no tags, so a value of a variant, an option or a result is made with the words cleared that its tag leaves empty and another tag may have a pointer in: an address left there from before would keep its block alive. It marks from the words of each frame that the call's stack map names, on the stack of every task and the program's own, walking the frames by the frame pointers from its own, or from where a stack stopped, up to the first frame with no caller or call with no map, which is the C library's call of the program's start; from the words of the program's variables that the table names; and then through each block by its shape, with a stack of blocks still to look through that it keeps outside the heap. A sweep makes each region's marks its blocks in use. A region left with free blocks goes on its class's list, and its free blocks are handed out again as runs, zeroed when the run is taken; an empty region may be used again by any class. A large block nothing holds is given back with `munmap` when it is swept, and the empty regions beyond what the heap may grow by before the next collection are given back with `madvise` (`MADV_DONTNEED` on Linux, `MADV_FREE_REUSABLE` on macOS, with `MADV_FREE_REUSE` when a region is used again, as macOS's `malloc` does), keeping their addresses. macOS's plain `MADV_FREE` would leave the memory counted as the program's until the system wanted it.

**The stack** is in `prelude/stack.ruka`. A program runs on the stack the system gives it, so `ulimit -s` says how large that is, unless its package's manifest has `stack_megabytes`. The code a program starts with calls `start_stack` before anything else, with that number or 0, moves the stack pointer to the address it gives, and runs `main` there; as `main` returns it goes back to where it was. For a number, `start_stack` maps that much, with a guard of 1 MB below it that may not be read or written. It takes memory only as the stack grows into it. A system that does not give it, with 64 MB of addresses left for the heap, leaves the program on the stack it has.

Running out of either stack is a panic. `start_stack` gives the system `stack_fault` to call, on 64 KB of its own, when the program reads or writes where it may not. An address from a little below the stack pointer up to the top of the stack can only be refused when the stack has run out, so `stack_fault` says that and ends the program with the exit code of a panic, with `_exit`, since the program may have stopped inside the C library. Any other address ends the program by its signal, as it would have. No frame steps over a guard: one over 512 KB is touched every 512 KB on the way down. macOS does not give a copy made by `fork` the stack that signals are handled on, so `copy_program` and `std.host`'s `in_copy` give it to the copy.

**Each task has a stack of its own,** as a call that runs as a task may have to stop partway. `new_stack` gives one that is to run a function, `go_to` goes to a stack and comes back when something goes to the one it was called on, and `leave_for` goes to another for good, so that the stack may be used again. The program's own stack stands as 0.

- A task's stack is as large as the program's: what the manifest's `stack_megabytes` says, or else what `getrlimit` says the system gives, or 8 MB when that is no limit or over 1 GB. It has a guard below it, and takes memory only as it grows, a page at first. What the runtime knows of it, a `task_stack`, is at its top, outside the heap.
- `switch_stack` saves the registers a call keeps on the stack it leaves, and then keeps one word: where its own frame starts. The collector walks a stack that does not run from that word, as it walks the one that does from its frame pointer. No register a call keeps holds a pointer, so the frames' maps name every one. A stack that has not started holds only the function it is to run, and one that is done with holds nothing.
- A stack no task has used for two collections is given back to the system.
- Running out of one is a panic, `a task ran out of stack`, found as for the program's own.

**The scheduler** is in `prelude/tasks.ruka`. One task runs until it waits, and the one that has been ready the longest is next. `main` is the first task, on the program's own stack.

- `async f(x)` is lowered to a block with a part for what the call gives and one for each thing it is given, and a function of its own, `task2` in the linear form, that makes the call with what the block holds and puts what it gives there. `start_task` takes the address of the first part and that function, and makes the task ready; it runs when the task that started it next waits. The value of an `async T` is the address of the runtime's `task`, whose first word is the address of that part. The parts are stored largest alignment first, as a record's fields are, so it need not be where the block starts.
- `task.await` is a call of `wait_for`, and then reads what is at that address. The arrays in it are marked shared each time, since another may read it again.
- A call that Emit or Lower writes in place, as `numbers.len()`, never waits, so it is done at once and `done_task` makes its task.
- A stack that is done with a task goes on with the next that is ready, when that one has not started, so tasks that never wait all run on one stack.
- Those that sleep are kept as a heap by when they wake. When none is ready, the whole program sleeps until the first does. When none sleeps either, every task waits for another, and that is a panic.
- A call that compile-time code starts is made at once, as nothing it may do waits.
- **A task waits for a handle** of the system through `prelude/events.ruka`, which asks `kqueue` on macOS and `epoll` on Linux. For each handle, at its own number, the scheduler keeps the tasks that wait for it and what is asked of the system for them. When none is ready it waits there until a handle is or the first that sleeps wakes, and when some always are, it asks without waiting after every 64 turns. A handle is not looked at first, as whoever waits has most often just tried it, and on macOS a look with `poll` took as long as the rest of a wait. Standard input has not been tried, so it is, which also finds `/dev/null`, of which `kqueue` says nothing. One the system cannot be asked of, as a file's on Linux, never waits.
- **The end of a program is a handle too:** a `pidfd` on Linux, and on macOS a queue of its own that is asked for the end of one process, since a queue can itself be waited for. Only the program is stopped when a wait for it is cancelled, and not programs it started itself.
- **A connection is a handle too.** Its functions in `std/host.ruka` try first and wait only when the system has nothing yet. Small writes are sent at once, and what is read goes through one block that every task shares, since nothing waits between the read and the copy. When macOS has no room for what is sent it says so and not when there is some, so it is tried again a millisecond later. Closing one ends the waits for it before its number can be another's. `std/open_handle.ruka` counts its users, as it does for a pipe. Names are looked up with `getaddrinfo`, which holds up the program, and their addresses are tried in turn, not at once.
- **`std.terminal` changes the terminal's settings and puts them back.** Opening one turns off the showing of what is typed, the gathering of lines and the keys the system takes for itself, with `tcsetattr`, and leaves what is printed as it was. The settings from before are kept, and put back by one function that uses nothing of the heap, as the system may call it between any two steps of the program: through `atexit`, which covers returning, `exit` and a panic; as the handler of the signals that ask a program to end, which then sets the signal back to what it does by itself and sends it again; and through `host.before_fault`, when the stack ran out. A function's address is given to the system as the first word of the function as a value. Standard input is left blocking, as the shell shares it, so a key is read only once the handle is known to have one. A resize is a signal too: its handler puts a byte in a pipe, and `read_key` waits for the first of the terminal and that pipe.
- **`std.http` is written over `std.network`,** in Ruka alone. What comes over a connection is kept in parts and put together once, with `host.join_bytes`, so a body is copied once however many reads it came in. A server starts a task for each connection, which `serve` cancels with the rest when it is itself cancelled. The client keeps the connections that were answered in one list for the program, 32 at most.
- **The pipes to a program** are closed in every other program this one starts, or one that held an end would keep a pipe from ending. This program's ends do not block. Each is counted while tasks use it and closed once the last has left, so no task waits for a handle that is gone, or whose number is another's by then. Writing where nothing reads would end the program by a signal, so that is set aside for each write and put back.
- **A function ends the tasks it started as it is left.** Tasks are numbered as they start, and each is in a list of the task that started it until it ends. A function with an `async` in it asks `next_task` for a number as it starts, and after each `defer` that an `async` follows, and Lower puts off a call of `end_tasks` with each, which cancels those of the list from that number on, the latest first.
- **Cancelling a task** that has not begun marks it, and it is passed over when its turn comes. One that waits is taken from where it waits and made ready, and goes on at the cleanup of the functions it is in. Whoever cancels it waits until it has ended. Awaiting one that was cancelled is a panic, unless its function is being left.
- **A task that needs what a task cancelled by a return would give** is not at fault, as the function that returns cancels it too. `end_tasks` notes in each task it cancels which task is leaving, and one that awaits such a task stays stopped until it is cancelled in its turn, as does one that awaits that one. In the task that is leaving, as in a `defer`, it is a panic.
- **`$all`, `$first` and `$timeout`** are each a call of a function that Lower writes in the linear form, `all1`, one for each type it is used with, so `async` in front starts it as any other call. `$all` waits for each task in turn. `$first` calls `first_of` with the tasks one after another, and, for a record, makes the tag of the field whose task it is given. `$timeout` calls `wait_until_time`.
- **A task waits for another, for any of several, or for a time.** Waiting for one puts it in that task's list. Waiting for any of several gives it a `watch` of each, which is in a list of the task that waits and in one of the task waited for. With `$timeout` it is in a task's list and sleeps as well. `wake` takes it out of all of them, whichever happened first, and so does cancelling it.
- Each task is given a number as it ends, so that `first_of` finds which of several was first when more than one is done.

On an M-series Mac a switch takes 16 ns, and making a stack and going to it 2.3 µs. Starting a task that does nothing and waiting for it takes 0.14 µs, and starting one that sleeps and cancelling it 0.6 µs. `$first` of four tasks takes 0.3 µs and `$timeout` 0.2 µs, with starting a task that does nothing in each.

**A cancelled call goes on at its function's cleanup.** `cancel_calls` walks the frames of the task from where it stopped, and writes over the place each call returns to with the place of its function's cleanup. When the task's turn comes, each function then returns as it always does, which puts back the registers its caller keeps values in, but comes out at the cleanup. Nothing is tested as a call returns, and what a cleanup runs is ordinary code in the function's own frame, so it may call, wait and be walked by the collector.

- Lower writes what a function put off a second time, in blocks of its own that start with `cleanup`, the latest first, and end in `end_cleanup`, which goes on with the caller's. Each block says which of them its calls go on at. It does so only in a program with an `async` in it. What an `errdefer` put off is not among them.
- `waits.ruka` finds the functions a task may wait in: those that reach `switch_stack`, and those that call a function value. Lower's cleanup is taken out of the others.
- Emit takes a call to lead to its block's cleanup as well as to what follows it, so what the cleanup reads is kept where it can be found at each such call. The start of a cleanup has a stack map, as the collector finds the frame by it until the task runs again. A function with nothing to clean up goes on at the last steps of its own return.
- The table `_runtime:cleanups` is after the stack maps, in a program that cancels: how many entries it has, then each as where a call returns to and where it goes on, in four bytes each, as bytes before the table. An entry holds for every call up to the next one's, so calls that go on at one place share it.

Two functions of the runtime are given their bodies by Emit, since Ruka cannot say what they do: `frame_start` gives where the frame of the function that called it starts, and `switch_stack` goes from one stack to another. Each is declared with a body that gives zero or does nothing, since a function has one, and that body is never run. Where the tables, the variables and the values are, the runtime reads with `raw.placed`.

A collection starts when a run or a large block is taken and the bytes taken since the last one reach what was alive after it, as a percentage that `RUKA_GC` sets, 100 when it is not set: the heap grows by as much as was alive, and by 4 MB at the least, scaled by the same percentage. The frames of every stack count as alive beside the blocks, since a collection walks them too: a program with many tasks that wait would otherwise collect as often as one with none, and each collection takes as long as there are tasks. The map of a call, once found in the table, is remembered by where the call returns to, for 1,024 calls, as tasks that wait have mostly stopped in the same few. `RUKA_GC=off` never collects but when the program asks, and a setting that is neither a number nor `off` is taken as 100. `std.memory` gives `collect()` and `in_use()`.

The runtime's variables are given their first values before those of the program's files, since they are what the heap is kept in, and giving another its first value may allocate.

## Tests

Tests are written before the code they cover.

### Writing tests

A test is a `test` block in the file whose code it checks, so it can use that file's private declarations. Its block is the body of a function returning `!void`: `ok` is a pass and an `err` is a fail. The functions of `std.check` return results, and each check is followed by `?`.

```ruka
test "skips a line comment" {
    let tokens = scan("// note\nlet")?

    std.check.equal(tokens.len(), 1)?
    std.check.equal(tokens[0].kind, keyword_let)?
}
```

**Stages are tested through text.** Each stage can print its result as short text, and a test compares that with what it expects. The printers are also what is read when debugging the compiler.

```ruka
test "multiplication binds tighter than addition" {
    std.check.equal(parse.expression("1 + 2 * 3").print(), "(+ 1 (* 2 3))")?
}
```

**Errors are tested like anything else.** An error a stage reports is a value. A test builds the error it expects, runs the stage on input that should produce it, and compares the two. Each stage tests the errors it makes; the stages above it test that those errors reach the caller.

### Sections

A test belongs to the folder its file is in, below the folder searched. Tests in `src/compiler/scan.ruka` are in the `compiler` section, under `scan`. Nothing is written to say so.

A full run goes through every section and prints each test as it runs, with its result and the time it took, and the error of each one that failed. A file is named on one line by its sections, joined by `/`, and its tests are under it; files under another first section are set apart by a blank line. A file's names are padded to its longest, so that the times are in a column. On a terminal, `ok` is green and `FAIL` red, unless `NO_COLOR` is set to something, and the column is made no wider than the terminal leaves: a name that does not fit is cut, and ends with `...`.

```
compiler/scan
    ok    skips a line comment                     0.1 ms
    FAIL  reads a rune escape                      0.2 ms
          expected 'a', found 'b'
          src/compiler/scan.ruka:212
compiler/parse
    ok    multiplication binds tighter             0.1 ms

lsp/server
    ...

212 passed, 1 failed, 0.4 s
```

`ruka test src/compiler` runs the tests under that folder, and `ruka test src/compiler/scan.ruka` those of one file. A path is all the tool takes: it knows no names for parts of a project. A file reached by two paths, as through a link, is one file of the program, since a file is known by where it really is; and a file of the toolchain's own `std` or runtime is known by its name there, however it is reached, so `ruka test` given the folder of a standard library is given the same files the library's users import. This repository's tests are under `src` and `tests`, and also under `std` and `prelude`, which `scripts/test.sh` runs as well.

**On Linux,** `scripts/test-linux.sh target [path]`, for `aarch64-linux` or `x86_64-linux`, runs them in Docker: `bin/ruka` builds the tool for the target into `.ruka/toolchains/` and the target's name, beside links to this source's `std` and runtime, and that tool runs `scripts/test.sh`, or the tests the path names, on glibc 2.35 and on a current glibc. With no path it then builds itself there (see [Building the tool](#building-the-tool)). There is no `ruka test --target`. The tests are the same on every target, and one that depends on the system asks it, as the test of `$target()` asks whether `/proc` is there.

### Language tests

Some tests check the language itself and belong to no file of the tool: that `250 +% 10` is 4 for a `u8`, that a `defer` runs on an early return. They live in `tests/language/`, in files that hold only tests, one file for each area of the reference (`integers.ruka`, `patterns.ruka`, `errors.ruka`). They are the `language` section, and `ruka test tests/language` runs them.

They are how the compiler's output is tested without a program for each case: each is built and run like any other test.

### Keeping test runs light

An earlier attempt at this tool started too many processes from its tests and overwhelmed the machine.

- **One process.** A test run is one process that runs its tests in turn. The compiler builds every test of a run into one test executable. Tests of the compiler call its stages as functions; they do not run the `ruka` binary.
- **Everything stops.** Whatever runs Ruka code has a step limit and a time limit, so a wrong program ends instead of spinning.
- **Nothing runs unasked.** No test runs on file save or in the background.

### How `ruka test` is built

**Built so far** (`src/test/`). `ruka test` lists the Ruka files under `src` and `tests` in the folder it is run in, or under the folder a path names, or takes the one file it names, and loads them all, with the runtime, as one program. The loader is given, for each file it reads, where the file really is, found with `std.files.real_path`, and the name it is known by, so a file reached by two names is read once, and a file of the toolchain is known by its toolchain name, as the checker's rules for `std` and the runtime need.

- **Lower makes each `test` block a function** that gives a result, and says which file each function and each test is in and where it starts.
- **A test that cannot be built is left out, and the rest run.** Emit surveys every function: why it cannot be emitted, if it cannot, and what it calls. A check error, or something Lower does not handle yet, is laid to the function or the test it is in; an error that is in neither, or a file that does not parse, is laid to every function of its file. A function that calls one that cannot be built cannot be built either. A test that ends up so is reported as `FAIL`, through the runtime's `test_not_run`, with `not built:` and the reason, and is not called.
- **`runner.ruka` writes the function the test program starts in**, `runtime.run_tests`, straight in the linear form. Everything known before the tests run is text in it: each file's heading, each test's name and place, and, through `test_column`, how wide the longest name of each file is. For a test it calls the runtime's `test_start`, and where that gives true it calls the test, then `test_passed`, or `test_failed` with the error in a box. The runtime times each test, counts, and prints, fitting each name to its column and to the terminal, which it asks the width of once with `ioctl`, and `tests_end` gives the exit code.
- **Each test runs in a copy of the program.** `test_start` makes the copy with `fork` and gives true in it; the copy runs the test, prints its line, and ends with a code that says whether it passed. The program itself waits, counts the test, and goes on to the next. So a test that panics, or ends the program any other way, ends only its copy: it is reported as `FAIL` with the panic's message, the signal that stopped it, or the exit code it gave, and where the test is. What the copy writes to standard error comes back through a pipe, which is how the message of a panic is told from the rest. A test cannot change what the next one sees.
- **The variables of files are set once, before any test.** `runtime.run_tests` calls `runtime.set_variables` first. Each test then runs in its own copy of the program, so it starts with every variable as it was written, whatever another test did.
- **The program is written to `.ruka/build/tests`** and run with `std.process.run`; the tool ends with its exit code.

`std.check.equal` is an ordinary generic function: it compares with `==`, and a check that fails gives `expected …, found …` and, on a second line, where the check is, from `$caller()`.

What is still missing: what a test prints comes before its line, not after it behind a bar; and there is no limit on a test's steps or time, so a test that never ends holds up the run. Run on this repository, the built tests of the tool and of `std` all pass, in about a second, and the language tests show what the compiler does not handle yet.
