// Example programs for the landing page. There is no Ruka implementation in
// the browser, so each example carries its expected output as text. Keep the
// sources in step with docs/reference.md and the output in step with what the
// program would print.

export type Example = {
	id: string;
	label: string;
	source: string;
	output: string;
};

export const examples: Example[] = [
	{
		id: "hello-world",
		label: "Hello world",
		source: `\
const main = () {
    let name = "Ruka"
    println("Hello, {name}!")

    for i in 1..=3 => println("count: {i}")
}`,
		output: `\
Hello, Ruka!
count: 1
count: 2
count: 3`
	},
	{
		id: "fibonacci",
		label: "Fibonacci",
		source: `\
const fib = (n: int): int =>
    if n < 2 => n else => fib(n - 1) + fib(n - 2)

const main = () {
    var numbers: [..]int = .{}
    for i in 0..10 => numbers.push(fib(i))

    println("{numbers}")
}`,
		output: `.{0, 1, 1, 2, 3, 5, 8, 13, 21, 34}`
	},
	{
		id: "shapes",
		label: "Shapes",
		source: `\
const shape = variant {
    circle: f64
    rect: record { w: f64, h: f64 }
    empty
}

const area (self) = (): f64 => match self {
    circle(r) => 3.14159 * r * r
    rect(.{w, h}) => w * h
    empty => 0.0
}

const main = () {
    let shapes = .{
        shape.circle(1.0)
        shape.rect(.{w = 2.0, h = 3.0})
        shape.empty
    }

    for s in shapes => println("{s} has area {s.area()}")
}`,
		output: `\
circle(1.0) has area 3.14159
rect(.{w = 2.0, h = 3.0}) has area 6.0
empty has area 0.0`
	},
	{
		id: "errors",
		label: "Errors",
		source: `\
const parse_port = (text: string): !u16 {
    let n = text.parse_int() catch => return err("not a number: {text}")
    if n < 1 or n > 65535 => return err("port out of range: {n}")
    ok(@cast(n))
}

const main = () {
    for text in .{"8080", "70000", "http"} {
        let message = match parse_port(text) {
            ok(port) => "port {port}"
            err(e) => "error: {e}"
        }
        println(message)
    }
}`,
		output: `\
port 8080
error: port out of range: 70000
error: not a number: http`
	}
];
