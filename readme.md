# `Ruka`

[![Test](https://github.com/ruka-lang/ruka/actions/workflows/test.yml/badge.svg?event=pull_request)](https://github.com/ruka-lang/ruka/actions/workflows/test.yml) |
[![License: APACHE](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](https://opensource.org/licenses/Apache-2.0) |
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

The command line tool for the `Ruka` programming language: compiling, testing, package management, and a langauge server.

# Brief Overview

`Ruka` is a programming language with a focus on simplicity and ease of use while still providing type safety and performance. Compiled, statically typed, garbage collected.

# Installation

Ruka is released for macOS on Apple silicon, and for Linux on aarch64 and x86-64 with glibc 2.35 or newer. This installs it, and asks which version you want and whether to put `ruka` on your `PATH`:

```sh
curl -fsSL https://raw.githubusercontent.com/ruka-lang/ruka/main/install.sh | sh
```

Everything goes under `~/.ruka`, or the folder `RUKA_HOME` names. After that, `ruka` installs its own versions:

| Command | Does |
| --- | --- |
| `ruka self update` | installs the newest version and uses it |
| `ruka self install` | lists the versions you can install |
| `ruka self install <version>` | installs a version |
| `ruka self use <version>` | makes an installed version the one in use |
| `ruka self list` | shows the installed versions |
| `ruka self remove <version>` | removes an installed version |

To take Ruka off a machine, delete `~/.ruka` and the `PATH` line.

To build from source instead, clone the repository and run `scripts/build.sh`, which writes `bin/ruka`.

# Documentation

- [Read the docs](https://www.ruka-lang.org)
- [Language Reference](https://www.ruka-lang.org/reference) — Full reference covering all language features with examples
- [Language Grammar](https://www.ruka-lang.org/grammar) — EBNF formal grammar describing Ruka syntax

# License

`Ruka` is distributed under the terms of both the MIT license and the Apache License (Version 2.0). See license-apache and license-mit for details
