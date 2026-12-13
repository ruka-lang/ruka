# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Engineering approach

Approach problems with test driven development. That means writing tests first and then changing code until the tests pass, not writing code then changing tests until they pass. Always consult the documents for langauge functionality.

## Repository layout

This repo holds the `ruka` tool and the language spec. Sibling folders in `../` hold the website and editor support. Knowing which one you are touching is the most important orientation step.

- `docs/reference.md`, `docs/grammar.md` — **Source of truth for the language.** Plain-markdown spec; the toolchain (`ruka/`), the website (`../ruka-lang.org`), and the editor plugins (`../tree-sitter-ruka`, `../ruka.nvim`, `../zed-ruka`) follow these. When language semantics or syntax come up, these files win over any code or rendered page.
- `docs/toolchain.md` — **Plan for the `ruka` tool** (compiler with its own aarch64-macos backend, package management, testing, language server). Read it before changing the tool. It settles the tool's commands, the package manifest and the language server's features.
- `docs/roadmap.md` — **The releases from 0.1.0 to 1.0.0** and the order they come in. Pick the next piece of work from it.
- `src/` — **The tool, written in Ruka**, one folder per job (`compiler/`, `package/`, `test/`, `lsp/`). The tool builds itself: `scripts/build.sh` rebuilds `bin/ruka` from the `bin/ruka` already there (see "Building the tool" in `docs/toolchain.md`), and `bin/ruka test [path]` runs the tests under `src` and `tests`, or under a folder or in a file; `scripts/test.sh` runs every test of the repository, `std`, `runtime` and `rukaup` included. `std/` is the standard library.
- `../ruka-lang.org/` — The website, in its own folder with its own CLAUDE.md. Its reference/grammar routes are generated from this repo's `docs/`.
- `../tree-sitter-ruka/` — Tree-sitter grammar and highlight queries, shared by the editor plugins. Update it when `docs/grammar.md` changes.

## Style conventions

Follow `docs/styling-guide.md` for all code, Ruka and TypeScript alike: file headers, doc comments, whole-word names, blank lines between steps, no trailing comments, no trailing commas. The points below are a summary.

- **Indentation:** Ruka uses 4 spaces; TS and Svelte use tabs.
- Add empty lines with fuctions to break apart different steps of a functions. Code is meant to be read, it doesn't need to be as compact as possible. Make code readable.
- Descriptive identifiers — fields, params, locals. Prefer clarity over brevity.
- Comments explain **why** (constraints, invariants, non-obvious choices). Don't restate what well-named code already says.
- Keep code simple and direct. Don't add abstractions, fallbacks, or compatibility shims that aren't required by an actual caller.
