# Vize LSP: route-name completion missing for typed `<NuxtLink>`

Minimal Nuxt + Vize reproduction for a bug in the `vize lsp --stdio` server
(the same server the `ubugeeei.vize` VS Code extension uses):

With Vue Router "typed routes" enabled, `<NuxtLink :to="{ name: '...' }">`
gets correct **diagnostics** for the `name` field (it's narrowed to the set
of declared route names), but `textDocument/completion` at that same
position returns no completion items at all.

This was verified by talking directly to `vize lsp --stdio` over raw LSP
JSON-RPC (stdio), bypassing VS Code/any editor entirely — so this is not an
editor-config issue, it's in the LSP server itself.

## Project setup (typed routes)

Typed routes require two things in `nuxt.config.ts` (see
[vizejs.dev/guide/experimental-router-types](https://vizejs.dev/guide/experimental-router-types/)):

```ts
export default defineNuxtConfig({
  modules: ["@vizejs/nuxt"],
  future: {
    compatibilityVersion: 5, // required: without this Nuxt never wires up
                              // the vue-router/volar/sfc-typed-router plugin
  },
  typescript: {
    tsConfig: {
      compilerOptions: {
        types: ["vue-router/auto-routes"],
      },
    },
  },
});
```

Without `future.compatibilityVersion: 5`, Nuxt doesn't add the
`vue-router/volar/sfc-typed-router` plugin at all, and neither diagnostics
nor completion work. With it (as in this repro), diagnostics work and
completion still doesn't — that gap is the bug.

Two routes are declared, `app/pages/index.vue` and `app/pages/about.vue`
("index" and "about"). `app/app.vue` contains the reproduction case:

```vue
<NuxtLink :to="{ name: '' }">broken link</NuxtLink>
```

## Reproduction

```sh
pnpm install
pnpm test:diagnostics   # sanity check: diagnostics DO work
pnpm test:completion    # the bug: completion does NOT work
```

Both scripts (`scripts/lsp-diagnostics-test.mjs`,
`scripts/lsp-completion-test.mjs`) spawn `vize lsp --stdio` and speak raw
LSP (Content-Length-framed JSON-RPC) over stdio directly — no editor
involved.

### 1. Diagnostics work (positive control)

`pnpm test:diagnostics` opens `app/app.vue` and prints the
`textDocument/publishDiagnostics` notification the server sends back.
Captured output:

```
NOTIFICATION {"jsonrpc":"2.0","method":"textDocument/publishDiagnostics","params":{"diagnostics":[{"code":2322,"message":"Type '{ name: \"\"; }' is not assignable to type 'RouteLocationRaw | undefined'.\n  Types of property 'name' are incompatible.\n    Type '\"\"' is not assignable to type '\"about\" | \"index\" | undefined'.","range":{"end":{"character":17,"line":3},"start":{"character":15,"line":3}},"severity":1,"source":"vize/types"}],"uri":"file:///.../app/app.vue","version":1}}
```

`code: 2322` (`TS2322`) correctly narrows `name` to `"about" | "index"` and
flags `""` as invalid. This proves typed routes are wired up correctly in
this project and the type information is available to the server.

### 2. Completion does not work (the bug)

`pnpm test:completion` requests `textDocument/completion` at the cursor
position right after `name: '` in the same file (i.e. inside the empty
string, where "about" and "index" should be offered). Captured output:

```
COMPLETION_RESULT {"jsonrpc":"2.0","result":null,"id":2}
```

The server returns `null` — no completion items, not even an empty list.
Since the diagnostics pass above proves the route-name type information is
available to the server at this exact location, the completion provider
is simply not consulting it.

## Versions

- `vize`, `@vizejs/nuxt`, `@vizejs/vite-plugin`, `oxlint-plugin-vize`: 0.815.0
- `tsrs`, `@tsrs/darwin-arm64`: 7.1.0-beta.tsrs5
- `typescript`: 7.1.0-dev.20261127.1 (native preview)
- `nuxt`: 4.7.0, `vue-router`: 5.5.3
- Tested on macOS (arm64), Node v26.13.1

## Notes on `vite.config.ts`

`tsrsPath` must be a literal relative path string
(`"./node_modules/@tsrs/darwin-arm64/tsrs"`), not a dynamically computed
path (e.g. via `require.resolve(...)`) — dynamic resolution there breaks
Vize's own config loader. `@tsrs/darwin-arm64` must be a direct
`devDependency` (not just a transitive one) for that relative path to
exist.
