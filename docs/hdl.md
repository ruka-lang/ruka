# Root

Root is Ruka's hardware description extension. Logic blocks are written in Ruka and composed the way [Bloom](./web.md) composes components. Software then loads them onto an FPGA and uses their inputs and outputs like a record's fields. The compiler and synthesis tools handle placement, memory-mapped registers, DMA, and interrupts. The first targets are boards that pair a CPU with an FPGA, such as the Xilinx Zynq.

This page describes the design with examples. It is not a detailed specification; the base language is described in the [reference](./reference.md).

## Enabling Root

Root is a compiler extension, enabled per package in the `package.ruka` manifest. The manifest also names the board, whose definition provides its pins and resources.

```ruka
{
    name = "blinky",
    version = "0.1.0",
    extensions = {"root"},
    root = {board = "zybo-z7-20"}
}
```

## Blocks

A block is a function that returns `block(T)`. Its parameters are input ports, and `T` is its output (a record for several outputs). The body describes what happens in one clock cycle.

```ruka
const add = (a: u8, b: u8): block(u9) {
    let wide: u9 = a

    wide + b
}
```

Clock and reset are implicit: each block has one clock domain and one reset. A block that needs several clocks declares them as named `~clock` parameters.

### Registers

`reg` declares state that survives from one cycle to the next. A register starts at its initial value and returns to it on reset. Assigning to a register sets its value for the *next* cycle; everything else in the body is combinational wiring.

```ruka
const counter = (enable: bool): block(u8) {
    reg count: u8 = 0

    let current = count

    if (enable) {
        count = count +% 1
    }

    current
}
```

Three rules keep the timing visible in the code:

- A register cannot be read after it has been assigned on the same path, so outputs are computed before registers are updated.
- A register is assigned at most once per path in a cycle. Defaults are written as `else` branches.
- A register that is not assigned on a path keeps its value.

### State machines

A state machine is a register holding a variant, and a `match` on it.

```ruka
const phase = variant { idle, busy, done }

const controller = (start: bool, finished: bool): block(record { busy: bool, count: u8 }) {
    reg state: phase = idle
    reg count: u8 = 0

    let outputs = {busy = state == busy, count}

    match (state) {
        idle => {
            if (start) {
                state = busy
            }
        },
        busy => {
            count = count +% 1

            if (finished) {
                state = done
            }
        },
        done => {
            state = idle
        }
    }

    outputs
}
```

### Loops and temporaries

A `for` loop in a block needs compile-time bounds. It is unrolled into parallel hardware, and `var` locals are temporaries within one cycle.

```ruka
const sum8 = (inputs: [8]u8): block(u11) {
    var sum: u11 = 0

    // eight adders, all in one cycle
    for (i in 0..8) {
        sum = sum + inputs[i]
    }

    sum
}
```

## Types

Blocks use fixed-size types: `bool`, integers of any width (`u3`, `i17`), fixed arrays (buses and memories; large ones become block RAM), records (bundles of signals), and variants (states, optionally with tag values). Dynamic arrays, strings, and `ref` are not available in hardware.

For numbers, Root adds a fixed-point type, such as `fixed(8, 8)` with eight integer and eight fractional bits. `f32` and `f64` also work, mapped to the vendor's floating-point cores, which are much larger and take several cycles.

### Overflow

Hardware cannot panic, so overflow works differently in blocks than in software. Plain `+`, `-`, and `*` are allowed only where the compiler can prove they never overflow. Everywhere else, wrapping is written explicitly with `+%`, `-%`, and `*%`. In `sum8` above, eight `u8` values always fit in a `u11`, so plain `+` is accepted. In `counter`, `count + 1` could overflow, so it must be `count +% 1`.

### Bits

Integers index like arrays of bits: `value[15]` is a `u1`, and `instruction[26..32]` is a `u6`. `@concat(high, low)` joins integers into a wider one.

```ruka
const decode = (instruction: u32): block(record { opcode: u6, rs: u5, imm: u16 }) {
    {
        opcode = instruction[26..32],
        rs = instruction[21..26],
        imm = instruction[0..16]
    }
}

const swap_bytes = (word: u16): block(u16) {
    @concat(word[0..8], word[8..16])
}
```

### Generic widths

Blocks can be generic over widths using compile-time parameters and the prelude functions `@uint(width)` and `@int(width)`.

```ruka
const adder = (const width: uint, a: @uint(width), b: @uint(width)): block(@uint(width + 1)) {
    let wide: @uint(width + 1) = a

    wide + b
}
```

## Composition

Blocks compose with tags, the same syntax Bloom uses for components. A tag creates an instance and evaluates to its outputs.

```ruka
const multiply_accumulate = (a: u16, b: u16, clear: bool): block(u40) {
    reg total: u40 = 0

    let product = <multiply {a} {b} />
    let current = total

    if (clear) {
        total = 0
    } else {
        total = total +% product
    }

    current
}
```

An unrolled `for` creates one instance per iteration:

```ruka
const filter_bank = (samples: [4]i16): block([4]i16) {
    var smoothed: [4]i16 = {0, 0, 0, 0}

    for (i in 0..4) {
        smoothed[i] = <smoother sample={samples[i]} />
    }

    smoothed
}
```

A block body is a set of connections rather than a sequence of steps, so a name may be used before its `let`. This is how instances feed each other:

```ruka
const ring = (start: bool): block(u8) {
    let first = <stage input={second.out} {start} />
    let second = <stage input={first.out} start={false} />

    first.out
}
```

## Multi-cycle sequences

Some hardware is easier to describe as steps over time than cycle by cycle. A block may use `.await` from the base language's [asynchronous code](./reference.md#asynchronous-code) to wait across cycles, and the compiler turns the body into a state machine. Root's prelude provides the waits: `@until(condition)` waits until a condition holds, and `@cycles(n)` waits `n` cycles.

A sequential block names its output record in its signature and sets its fields over time. Each output keeps its last value until it is set again, and `var` locals that live across waits become registers. When the body reaches its end, the block signals that it is done and starts again from the top.

```ruka
const uart_send = (data: u8, start: bool, const divider: uint): block(line: record { tx: u1, busy: bool }) {
    line.tx = 1
    line.busy = false
    @until(start).await

    line.busy = true

    // start bit
    line.tx = 0
    @cycles(divider).await

    for (i in 0..8) {
        line.tx = data[i]
        @cycles(divider).await
    }

    // stop bit
    line.tx = 1
    @cycles(divider).await
}
```

## Using blocks from software

Software running on the board's CPU loads a block onto the FPGA with `@load`, which returns a handle or an error. A block's compile-time parameters are passed as a record. Blocks are loaded and unloaded at runtime using partial reconfiguration, so a program uses FPGA space only for what it currently needs.

Every instance exposes its ports as fields. Writing an input writes a memory-mapped register; reading an output reads one.

```ruka
const pwm = (duty: u8): block(record { high: bool }) {
    reg phase: u8 = 0

    let outputs = {high = phase < duty}
    phase = phase +% 1

    outputs
}

const main = (): !void {
    var led = @load(pwm, pins = {high = @board.leds[0]})?

    // a quarter brightness
    led.duty = 64
    ...
}
```

A sequential block can also be called as a task. `run` writes its inputs (arrays by DMA), starts it, and waits for its done interrupt, so the CPU is free for other tasks in the meantime.

```ruka
const dot = (a: [256]i16, b: [256]i16): block(out: record { sum: i40 }) {
    var total: i40 = 0

    for (i in 0..256) {
        let x: i40 = a[i]
        total = total +% x * b[i]
        @cycles(1).await
    }

    out.sum = total
}

const similarity = (xs: [256]i16, ys: [256]i16): !i40 {
    let unit = @load(dot)?
    let result = unit.run({a = xs, b = ys}).await

    ok(result.sum)
}
```

A loaded block is unloaded when the code block that loaded it exits, like a task. To keep it longer, return or move the handle.

### Pins

`@board` in Root's prelude describes the manifest's board, with typed pins. Ports are bound to pins when a block is loaded, with the named argument `pins`. The mapping is dynamic: the toolchain builds a pin switch into the static part of the design, so different blocks can use the same pins at different times, and `@load` fails if a pin is already in use.

For a fixed mapping, a constraints file is loaded into a `const` at compile time and passed as `pins`, and the compiler checks it completely.

```ruka
const blink = (const period: uint): block(record { led: bool }) { ... }

const fixed_pins = @constraints(@embed("blink.pins"))

const main = (): !void {
    let blinker = @load(blink, {period = 50_000_000}, pins = fixed_pins)?

    ...
}
```

## Simulation and tests

In test builds, `@load` returns a simulated instance with the same fields and `run`, so code under test is the same code that runs on the board. Test builds add `step(n)` to advance the clock.

```ruka
test "counter counts while enabled" {
    var c = @load(controller)!

    c.start = true
    c.step(1)

    c.start = false
    c.step(3)

    std.testing.expect_eq(c.count, 3)?
}
```

## Toolchain

`ruka build` generates a hardware description for each block and synthesizes it with the open-source Yosys and nextpnr flow, producing a static design (bus interfaces, DMA, the pin switch) plus a partial bitstream per block. A synthesis tool written in Ruka is a long-term goal.

## Prelude additions

Root adds the types `block(T)` and `fixed(integer_bits, fraction_bits)`, the `reg` declaration, and the functions and values below to the prelude.

| Name | Purpose |
| --- | --- |
| `@load(block, params, ~pins)` | Load a block onto the FPGA (simulated in test builds) and return a handle. |
| `@concat(high, low)` | Join integers into a wider one. |
| `@until(condition)` | In a sequential block, wait until the condition holds. |
| `@cycles(n)` | In a sequential block, wait `n` clock cycles. |
| `fixed(integer_bits, fraction_bits)` | A fixed-point number type. |
| `@board` | The manifest's board: its pins and resources. |
| `@constraints(text)` | Parse a constraints file at compile time into a fixed pin mapping. |
