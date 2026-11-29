# Vize LSP: route-name completion missing for typed `<RouterLink>`

Minimal Vite + Vue + vue-router reproduction for a bug in the `vize lsp --stdio`
server (the same server the `ubugeeei.vize` VS Code extension uses). No Nuxt
involved.

With vue-router "typed routes" enabled, `<RouterLink :to="{ name: '...' }">`
gets correct **diagnostics** for the `name` field (it's narrowed to the set
of declared route names), but `textDocument/completion` at that same
position returns no completion items at all.

This was verified by talking directly to `vize lsp --stdio` over raw LSP
JSON-RPC (stdio), bypassing any editor entirely — so this is not an
editor-config issue, it's in the LSP server itself.

## Project setup

Two routes are declared via `vue-router/vite`'s file-based router,
`src/pages/index.vue` (`/`) and `src/pages/about.vue` (`/about`).
`src/App.vue` contains the reproduction case:

```vue
<RouterLink :to="{ name: '' }">broken link</RouterLink>
```

`tsconfig.json` has `vueCompilerOptions.plugins: ["vue-router/volar/sfc-typed-router"]`
and `types: ["vue-router/auto-routes"]`, which is what wires typed routes up
for the LSP (see [vizejs.dev/guide/experimental-router-types](https://vizejs.dev/guide/experimental-router-types/)).

## Reproduction

```sh
pnpm install
pnpm build               # generates typed-router.d.ts
pnpm test:diagnostics    # sanity check: diagnostics DO work
pnpm test:completion     # the bug: completion does NOT work
```

Both scripts (`scripts/lsp-diagnostics-test.mjs`,
`scripts/lsp-completion-test.mjs`) spawn `vize lsp --stdio` and speak raw
LSP (Content-Length-framed JSON-RPC) over stdio directly — no editor
involved.

### 1. Diagnostics work (positive control)

`pnpm test:diagnostics` opens `src/App.vue` and prints the
`textDocument/publishDiagnostics` notification the server sends back.
Captured output:

```
NOTIFICATION {"jsonrpc":"2.0","method":"textDocument/publishDiagnostics","params":{"diagnostics":[{"code":2322,"message":"Type '{ name: \"\"; }' is not assignable to type 'RouteLocationAsPathTyped<RouteNamedMap, \"/\"> | ...'.\n  Types of property 'name' are incompatible.\n    Type '\"\"' is not assignable to type '\"/\" | \"/about\" | undefined'.", ...}],"uri":"file:///.../src/App.vue","version":1}}
```

`code: 2322` (`TS2322`) correctly narrows `name` to `"/" | "/about"` and
flags `""` as invalid. This proves typed routes are wired up correctly in
this project and the type information is available to the server.

### 2. Completion does not work (the bug)

`pnpm test:completion` requests `textDocument/completion` at the cursor
position right after `name: '` in the same file (i.e. inside the empty
string, where `/` and `/about` should be offered). Captured output:

```
COMPLETION_RESULT {"jsonrpc":"2.0","result":null,"id":2}
```

The server returns `null` — no completion items, not even an empty list.
Since the diagnostics pass above proves the route-name type information is
available to the server at this exact location, the completion provider is
simply not consulting it.

## Versions

- `vize`, `@vizejs/vite-plugin`, `oxlint-plugin-vize`: 0.815.0
- `tsrs`, `@tsrs/darwin-arm64`: 7.1.0-beta.tsrs5
- `typescript`: 7.1.0-dev.20261127.1 (native preview)
- `vue`: 3.5.46, `vue-router`: 5.5.3
- Tested on macOS (arm64), Node v26.13.1

## Notes on `vite.config.ts`

`tsrsPath` must be a literal relative path string
(`"./node_modules/@tsrs/darwin-arm64/tsrs"`), not a dynamically computed
path (e.g. via `require.resolve(...)`) — dynamic resolution there breaks
Vize's own config loader. `@tsrs/darwin-arm64` must be a direct
`devDependency` (not just a transitive one) for that relative path to
exist.
