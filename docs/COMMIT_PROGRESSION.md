# Prototype commit progression

This repository replays the type-based matchers experiment as a **linear story** on top of Jest @ [`4c3091b`](https://github.com/jestjs/jest/commit/4c3091b4204d703f4ebe343b8ac9d8a28ac4388e).

The order mirrors how the original prototype evolved (registry → resolution → dispatch → types → tests → docs → hardening).

| Commit | Summary |
|--------|---------|
| `feat(expect): add class-scoped matcher registry and extend(Class) API` | `expect.extend(matchers, Class)`, fallback stack when overriding globals, registry keyed by `class.name` (first approach) |
| `feat(expect): resolve matchers through the class prototype chain` | `matcherResolvers.ts` — walk constructors, pick most specific matcher |
| `feat(expect): dispatch assertions via proxy and expose matcher context` | Proxy `expect()`, `this.baseMatcher`, `this.matchers`, TypeScript utilities |
| `test(expect): add class-scoped matcher regression tests` | Initial `classMatchers.test.ts` |
| `docs: document type-based matchers prototype and upstream relationship` | README, upstream docs, prototype notice |
| `refactor(expect): key class matchers by constructor via WeakMap` | Minification-safe registry (replaces `class.name` keys) |
| `refactor(expect): use structured ExpectPath for modifier chains` | Explicit `{ promise, negated }` instead of string path parsing |
| `feat(expect): add ExpectationFor typing and broaden class matcher coverage` | Call-site types, promise tests, snapshot refresh |

## Replaying locally

```powershell
git tag prototype-final HEAD   # optional safety tag before rewrite
./scripts/replay-prototype-history.ps1
```

## Syncing with upstream Jest later

```bash
git fetch upstream
git rebase upstream/main
# resolve packages/expect conflicts, then:
node ./scripts/build.mjs expect jest-cli jest-core jest-config
yarn jest packages/expect/src/__tests__/
```

After rebasing onto newer Jest, you can re-run the replay script from the updated branch point or cherry-pick the eight prototype commits above.
