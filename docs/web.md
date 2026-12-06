# Bloom

Bloom is Ruka's web framework: HTML-like components written in Ruka, in the style of Svelte. It is a compiler extension, not a library. A package that enables it gets markup syntax, scoped CSS, file-based routing, and server functions, and the compiler builds both the browser code and the server.

This page describes the design with examples. It is not a detailed specification; the base language is described in the [reference](./reference.md).

## Enabling Bloom

Extensions are opt-in per package, in the `package.ruka` manifest. Every file in the package can then use Bloom's syntax and its additions to the prelude. Nothing of Bloom lives in `std`.

```ruka
{
    name = "todo-app",
    version = "0.1.0",
    extensions = {"bloom"}
}
```

## Components

A component is a function that returns a `view`. Markup tags are Ruka expressions, and `{…}` holes inside them take any expression. A block whose result is a `view` collects each tag it contains, one per line, so a component may return several elements without a wrapper.

```ruka
const greeting = (name: string): view {
    <p>Hello, {name}!</p>
}
```

Parameters are the component's props. A tag fills them by name from its attributes; tags have no positional form. Quoted attribute values are strings with interpolation, and braces take any expression. `<badge {label} />` is shorthand for `label={label}`.

```ruka
const badge = (label: string, ~tone: ?string): view {
    <span class="badge {tone or "plain"}">{label}</span>
}

const header = (user: string): view {
    let label = "admin"

    <header>
        <greeting name={user} />
        <badge {label} tone="warning" />
    </header>
}
```

As in ordinary calls, an optional `?T` parameter may be left out and is then `none`.

## State and reactivity

A component body runs once, to build its part of the page. Afterwards only the markup that depends on changed state updates; there is no virtual DOM and no re-running of the whole component.

Every `var` in a component body is state. Bloom tracks changes through the mutations Ruka already makes visible: assignments, `var self` method calls, and `var` arguments. State needs no wrapper type.

```ruka
const counter = (): view {
    var count = 0

    <button onclick={() { count = count + 1 }}>
        clicked {count} times
    </button>
}
```

A component-level `let` that reads state is derived: it recomputes when that state changes.

```ruka
const cart = (): view {
    var items: [..]item = {}
    let total = sum(items.map() (i) { i.price })

    <p>{items.len()} items, total {total}</p>
}
```

`@effect() () { … }` runs side effects: it takes a function, usually written as a trailing function. It reruns whenever the state it reads changes; its dependencies are inferred. A function it returns runs as cleanup before the next run and when the component is removed.

```ruka
const inbox = (): view {
    var unread = 0
    var width = @window.inner_width

    @effect() () {
        @document.title = "{unread} unread"
    }

    @effect() () {
        let listener = @window.add_event_listener("resize") () {
            width = @window.inner_width
        }

        () { listener.remove() }
    }

    <p>{unread} unread, window is {width}px wide</p>
}
```

### Shared state

State shared between components is a `ref(T)`; Bloom tracks changes through it the same way. For deep trees, an ancestor offers a value with `@provide(value)` and a descendant receives it with `@context(T)`.

```ruka
const app = (): view {
    var current = ref(theme.light)
    @provide(current)

    <dashboard />
}

const theme_toggle = (): view {
    var current = @context(ref(theme))

    <button onclick={() { current.toggle() }}>{current.name()}</button>
}
```

## Props, events, and binding

Events are ordinary function props. HTML elements take their HTML attribute names (`onclick`, `oninput`); components declare callback parameters and call them.

```ruka
const stepper = (value: int, ~on_change: ?(int) -> void): view {
    let change = (by: int) {
        if (some(notify) = on_change) {
            notify(value + by)
        }
    }

    <div>
        <button onclick={() { change(-1) }}>-</button>
        {value}
        <button onclick={() { change(1) }}>+</button>
    </div>
}
```

Two-way binding reuses Ruka's call-site `var` marker. On an element, `value={var name}` keeps the element and the variable in sync. A component that takes a `var` parameter can update its caller's state directly.

```ruka
const slider = (var value: int, max: int): view {
    <input type="range" {max} value={var value} />
}

const mixer = (): view {
    var name = ""
    var volume = 50

    <form>
        <input value={var name} />
        <slider value={var volume} max={100} />
        <p>{name} at {volume}%</p>
    </form>
}
```

## Children

Content between a component's tags is its `children: view` parameter, rendered with `{children}`. Content that needs data from the component is a function, and other named sections are view-typed props.

```ruka
const card = (title: string, children: view, ~footer: ?view): view {
    <section class="card">
        <h2>{title}</h2>
        {children}
        {footer}
    </section>
}

const item_list = (const t: type, items: []t, children: (t) -> view): view {
    <ul>
        {for (item in items) <li>{children(item)}</li>}
    </ul>
}

const page = (todos: []todo): view {
    <card title="Today" footer={<p>{todos.len()} left</p>}>
        <item_list items={todos}>
            {(todo) { <span>{todo.text}</span> }}
        </item_list>
    </card>
}
```

## Control flow in markup

Holes take ordinary Ruka `if`, `for`, and `match` expressions. A keyed list names its key in the loop header with `by`, so Bloom can move existing elements instead of rebuilding them.

```ruka
const todo_list = (todos: []todo, filter: filter): view {
    <ul>
        {for (todo in todos by todo.id) <li>{todo.text}</li>}
    </ul>

    {match (filter) {
        all => <p>Showing everything</p>,
        done => <p>Showing finished items</p>,
        open => <p>Showing open items</p>
    }}
}
```

A hole renders nothing for `void` (an `if` without `else`) and for `none`, and renders the payload of `some(view)`, so an optional section is simply `{footer}`. There is no fragment syntax: inside markup, a block body collects each tag it contains as a child, one per line.

```ruka
{if (signed_in) {
    <avatar user={user} />
    <logout />
}}
```

## Styling

A component's CSS goes in a `<style>` element in its markup and is written as plain CSS. It is scoped to the component: the compiler adds a generated class to the component's elements and rewrites the selectors. `:global(…)` opts a selector out of scoping.

CSS property values may contain `{expr}` holes that read component state and update with it. They are compiled to CSS custom properties.

```ruka
const progress = (percent: u8): view {
    <div class="track">
        <div class="bar" />
    </div>

    <style>
        .track { background: #eee; border-radius: 4px; }
        .bar { width: {percent}%; height: 8px; background: rebeccapurple; }
        :global(body.dark) .track { background: #333; }
    </style>
}
```

`class` takes a list of strings. Conditional entries use `if`, and entries that are `void` or `none` drop out.

```ruka
<li class={{"item", if (todo.done) "done"}}>{todo.text}</li>
```

App-wide stylesheets (resets, fonts, theme variables) are plain `.css` files, included with `@stylesheet("app.css")`, usually in the root layout.

## Asynchronous work

Bloom uses the base language's tasks (see [Asynchronous code](./reference.md#asynchronous-code)). `async f(x)` starts a call as a `task(T)`, and markup shows a task with an `{await (task) { … }}` hole, shaped like `match`. Its arms are `pending` and patterns on the task's result, separated by commas like `match` arms, and it re-renders when the task finishes.

```ruka
const todos = @import("todos.server.ruka")

const todo_page = (): view {
    let loading = async todos.list_todos()

    {await (loading) {
        pending => <spinner />,
        ok(items) => <todo_list todos={items} filter={all} />,
        err(e) => <p class="error">Could not load: {e}</p>
    }}
}
```

A task started in a component belongs to it: if the component is removed before the task finishes, the task is cancelled.

## Application structure

### Routing

Routes are files. The compiler reads `src/routes/` at compile time and generates the router:

```
src/routes/
    layout.ruka              wraps every page below it
    page.ruka                /
    blog/
        page.ruka            /blog
        blog.server.ruka     server-only code for the blog routes
        [slug]/
            page.ruka        /blog/:slug
```

A `page.ruka` declares `page`, a component. A `layout.ruka` declares `layout`, a component that receives the page as its children. Path parameters such as `[slug]` fill parameters of the same name on the page and on its `load` function.

```ruka
// src/routes/layout.ruka
const layout = (children: view): view {
    @stylesheet("app.css")

    <nav><a href="/">Home</a> <a href="/blog">Blog</a></nav>
    <main>{children}</main>
}
```

### Server code

Everything in a `*.server.ruka` file is server-only and never ships to the browser. Browser code imports such a file as usual, and calls to its functions become typed network requests. Database access and secrets therefore live only in server files. Because a request can fail, a server function called from the browser returns a result (`!T`), and network failures arrive as its `err`.

```ruka
// src/routes/blog/blog.server.ruka
const db = @import("../../db.server.ruka")

const find_post = (slug: string): !post {
    db.posts.find(slug)
}

const add_comment = (slug: string, text: string): !void {
    db.comments.insert(slug, text)
}
```

### Loading data

A route may declare a `load` function. It runs before the page renders, and its result is passed to the page as its `data` parameter. Components may also call server functions directly wherever they need data.

```ruka
// src/routes/blog/[slug]/page.ruka
const blog = @import("../blog.server.ruka")

const load = (slug: string): !post {
    blog.find_post(slug)
}

const page = (data: post): view {
    var comment = ""
    var status = ""

    let send = () {
        blog.add_comment(data.slug, comment) catch (e) {
            status = "Could not send: {e}"
        }
    }

    <article>
        <h1>{data.title}</h1>
        {data.body}

        <textarea value={var comment} />
        <button onclick={send}>Comment</button>
        <p>{status}</p>
    </article>
}
```

## Compilation and runtime

- **Browser:** components compile to WebAssembly, using the browser's built-in garbage collector, plus a small JavaScript runtime for DOM access. A JavaScript target is also available.
- **Server:** server code compiles to a native Ruka server binary. Pages render to HTML on the server and then hydrate in the browser, so the first load is fast and works before the WebAssembly arrives. A route can opt out to render only in the browser.
- **Browser APIs:** Bloom's prelude has typed bindings generated from the browser's WebIDL descriptions, such as `@window.inner_width` and `@local_storage.set("theme", "dark")`. Like every prelude value, they are written with `@`. There is no raw JavaScript escape hatch; APIs that are missing are added to the bindings.

## Prelude additions

Bloom adds the type `view` and the functions and values below to the prelude.

| Name | Purpose |
| --- | --- |
| `@effect() () { … }` | Run a side effect, again whenever the state it reads changes. |
| `@provide(value)` | Offer a value to every descendant component. |
| `@context(T)` | Receive the nearest provided value of type `T`. |
| `@stylesheet(path)` | Include a plain CSS file. |
| `@window`, `@document`, `@local_storage`, … | Typed bindings to the browser's APIs. |
