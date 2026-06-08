# Class-based matchers prototype

Fork of [Jest](https://github.com/jestjs/jest) exploring **class-scoped custom matchers** via `expect.extend(matchers, Class)`.

## Branch

**`feat/class-based-matchers`** — active development branch.

| Tag | Points to |
|-----|-----------|
| `class-matchers-original` | Your pre-upstream-sync implementation (`cc2e1ad`, Feb 2025) |
| `archive/recovery-replay` | Earlier recovery replay history (superseded) |

## Your commits (original timeline preserved)

```
2025-01-26 Switching to proxy resolved matchers
2025-01-27 Implementing matchers hierarchy simple nesting
2025-01-28 Complex recursive nesting + multiple fallback levels
2025-01-29 matchers / rawMatchers on context
2025-01-30 Type resolution without covering Actual
2025-02-11 Refactor type definitions
2025-02-14 Documentation
2025-02-24 Type fixes
```

## Hardening commits (2026)

After merging latest upstream Jest:

- `ExpectPath` proxy dispatch (replaces string `basePropChain`)
- `WeakMap` class registry (minification-safe)
- Promise settlement uses **value constructor**, not `Promise`
- Async class-matcher tests added to the original A/B/C/D suite

## Tests

```bash
yarn jest packages/expect/src/__tests__/classMatchers.test.ts
```

## Related

- Companion extraction: [semantic-matchers](https://github.com/dvegap95/semantic-matchers) (framework-agnostic package, planned from this fork)

## Upstream

```bash
git fetch upstream
git merge upstream/main   # when syncing
```

This is a **prototype**, not intended for upstream Jest merge as-is.
