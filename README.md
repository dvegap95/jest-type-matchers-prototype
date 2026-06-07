# jest-type-matchers-prototype

> **Experimental fork of [Jest](https://github.com/jestjs/jest)** exploring **class-scoped (type-based) custom matchers** — a testing model aligned with object-oriented domain semantics rather than generic structural equality alone.

This repository is a **prototype**, not a production fork. It demonstrates how Jest's `expect` layer could natively support matchers registered per class, inherited through the prototype chain, and composed via a first-class `this.baseMatcher` API.

For a **framework-agnostic** alternative (Jest, Vitest, and similar runners), see the companion effort: [`semantic-matchers`](https://github.com/dvegap95/semantic-matchers) *(planned — out of scope for this repo)*.

---

## Table of contents

- [Why this exists](#why-this-exists)
- [The problem with one-size-fits-all matchers](#the-problem-with-one-size-fits-all-matchers)
- [OOP foundations that support type-based matchers](#oop-foundations-that-support-type-based-matchers)
- [What this prototype adds](#what-this-prototype-adds)
- [Quick start](#quick-start)
- [API overview](#api-overview)
- [Design decisions in this prototype](#design-decisions-in-this-prototype)
- [Relationship to upstream Jest](#relationship-to-upstream-jest)
- [Development](#development)
- [License](#license)

---

## Why this exists

Most application code is written in an **object-oriented** style: entities, value objects, aggregates, services, and policies are modeled as **types with behavior**. Equality, comparison, and validation are not universal — they are **defined by the type**.

Yet Jest's matcher model is overwhelmingly **value-centric and global**:

- `expect.extend({ ... })` registers matchers for **every** value.
- Overriding a matcher **replaces** the previous implementation with no supported way to delegate.
- Composing matchers often requires brittle hacks (`require('expect/build/matchers')`, reaching into `globalThis` symbols).

That mismatch makes domain-rich tests harder to read and maintain. You end up with helpers like `expectUserToMatchIdentity(user, expected)` instead of `expect(user).toMatchIdentity(expected)` — or worse, assertions that compare **implementation details** (`createdAt`, internal IDs) because generic matchers know nothing about your type's **semantic contract**.

This prototype asks: **what if matchers were a first-class concern of the type system under test?**

---

## The problem with one-size-fits-all matchers

Consider two `User` instances:

```typescript
class User {
  constructor(
    public readonly id: string,
    public readonly email: string,
    public readonly createdAt: Date,
  ) {}
}
```

For the **persistence layer**, two users with the same `id` may be considered the **same entity**, even if `createdAt` differs (e.g. rehydrated from cache vs. database).

For a **registration API**, you may care about `email` uniqueness, not `id`.

For a **UI snapshot**, you may want a **display representation** that omits internal fields entirely.

A single global `toEqual` cannot express these **contextual equality semantics** without either:

1. Comparing every field (including ones the domain ignores), or
2. Spreading domain logic across test helpers, losing the fluent `expect(...)` readability.

Type-based matchers let each **class** (or layer in the inheritance tree) declare **how it should be asserted**, the same way it declares **how it behaves**.

---

## OOP foundations that support type-based matchers

The idea is not arbitrary sugar — it mirrors established OO concepts:

### 1. Encapsulation

Objects expose **behavior**, not raw data. Matchers attached to a type assert through that type's **public contract** (`toMatchIdentity`, `toHaveValidEmail`) instead of reaching into private fields from tests.

### 2. Polymorphism

Different types need different assertions for the **same syntactic shape**:

```typescript
expect(canvas).toBeEmpty();   // no drawable children
expect(array).toBeEmpty();    // length === 0
expect(email).toBeEmpty();    // whitespace-only / null-safe rules
```

A global `toBeEmpty` overload is awkward; **class-scoped** matchers let each type own its meaning while sharing syntax.

### 3. Inheritance and substitutability

Subtypes **inherit** matchers from supertypes via the prototype chain — analogous to inherited interface contracts:

```typescript
class Entity { id: string }
class User extends Entity { email: string }

expect.extend({ toMatchEntityIdentity(...) }, Entity);
expect.extend({ toHaveEmail(...) }, User);

expect(new User()).toMatchEntityIdentity(expected); // Entity matcher
expect(new User()).toHaveEmail('a@b.c');            // User matcher
```

A `User` **is-an** `Entity` for identity purposes; tests should reflect that structure.

### 4. Semantic equality vs. structural equality

OO systems distinguish:

| Concept | Example |
|--------|---------|
| **Identity** | Same database row (`id`) |
| **Value equality** | Two `Money(10, 'USD')` instances |
| **Representation** | JSON / DTO / display string |

`toEqual` is structural. Domain code often implements `equals()`, `sameIdentityAs()`, or value-object comparison. **Type matchers** are the test-side expression of those domain rules — e.g. two users equal for the system **despite** different `createdAt` timestamps.

### 5. Open/closed principle for test extensions

Libraries can ship matchers scoped to their types **without polluting global `expect`**:

```typescript
// @my-org/domain-testing
expect.extend(domainMatchers, Order);
expect.extend(domainMatchers, LineItem);
```

Consumers get readable tests; global matcher namespace stays clean.

### 6. Composition over duplication (`this.baseMatcher`)

When overriding a matcher, delegating to the previous implementation mirrors **super**-style composition:

```typescript
expect.extend({
  toBeWithinTolerance(received: number, expected: number) {
    if (received < 0) return { pass: false, message: () => '...' };
    return this.baseMatcher!(received, expected);
  },
});
```

This addresses long-standing community requests ([jest#6243](https://github.com/jestjs/jest/issues/6243), [jest#10329](https://github.com/jestjs/jest/issues/10329)) without private imports.

---

## What this prototype adds

Changes are concentrated in `packages/expect`:

| Capability | Description |
|-----------|-------------|
| **`expect.extend(matchers, Class?)`** | Optional second argument binds matchers to a constructor |
| **Prototype-chain resolution** | Instance matchers resolved from `actual.constructor` up the chain |
| **`this.baseMatcher`** | Encapsulated fallback chain when overriding matchers |
| **`this.matchers` / `this.rawMatchers`** | Programmatic access inside custom matchers |
| **`expect.getMatchers(Class?)`** | Typed registry access |
| **`ClassMatchers` TS augmentation** | Module augmentation for type-safe class matchers |
| **`WeakMap` registry** | Constructor-keyed storage (minification-safe vs. `class.name`) |

Implementation files:

- `packages/expect/src/matcherResolvers.ts` — hierarchy resolution & proxy schema
- `packages/expect/src/typeUtils.ts` — TypeScript inference helpers
- `packages/expect/src/jestMatchersObject.ts` — registry & `setMatchers`
- `packages/expect/src/index.ts` — proxy-based `expect()` dispatch

Tests: `packages/expect/src/__tests__/classMatchers.test.ts`

---

## Quick start

```bash
git clone https://github.com/dvegap95/jest-type-matchers-prototype.git
cd jest-type-matchers-prototype
yarn install
node ./scripts/build.mjs expect jest-cli jest-core jest-config
yarn jest packages/expect/src/__tests__/classMatchers.test.ts
```

### Example

```typescript
class Entity {
  id = 'entity-1';
  createdAt = new Date('2020-01-01');
}

class User extends Entity {
  email = 'alice@example.com';
}

declare module 'expect' {
  interface ClassMatchers<R, T> {
    toMatchEntityIdentity(expected: Entity): R;
    toHaveEmail(expected: string): R;
  }
}

expect.extend(
  {
    toMatchEntityIdentity(received: Entity, expected: Entity) {
      // Semantic identity: same id, ignore createdAt
      const pass = received.id === expected.id;
      return {
        pass,
        message: () =>
          pass
            ? `expected different identity than ${expected.id}`
            : `expected identity ${expected.id}, received ${received.id}`,
      };
    },
  },
  Entity,
);

expect.extend(
  {
    toHaveEmail(received: User, expected: string) {
      const pass = received.email === expected;
      return { pass, message: () => `email mismatch` };
    },
  },
  User,
);

const user = new User();
user.id = 'user-42';
user.createdAt = new Date(); // different timestamp — still passes identity

expect(user).toMatchEntityIdentity({ id: 'user-42' } as Entity);
expect(user).toHaveEmail('alice@example.com');
```

---

## API overview

### Register class matchers

```typescript
expect.extend(matchersObject, MyClass);
```

### Override with composition

```typescript
expect.extend({ myMatcher(...) { return this.baseMatcher!(...); } });
```

### Access matchers programmatically

```typescript
const userMatchers = expect.getMatchers(User);
```

### TypeScript augmentation

```typescript
declare module 'expect' {
  interface ClassMatchers<R, T> {
    toMatchWidget(expected: Widget): R;
  }
}
```

`expect(user)` is typed as `ExpectationFor<User>`, merging global matchers with class-scoped matchers registered via `ClassMatchers`.

---

## Design decisions in this prototype

1. **Proxy-based `expect()` with explicit `ExpectPath`** — matchers resolved lazily from `actual.constructor`. Modifier chains (`not`, `resolves`, `rejects`) are tracked as structured path state instead of string parsing.

2. **`WeakMap<Class, Matchers>`** — avoids relying on `Function.name` (minification-safe).

3. **Fallback stack for overrides** — previous global matcher implementations preserved when a new global matcher shares the same name.

4. **Prototype scope only** — this repo intentionally does **not** pursue upstream merge; it exists to validate the model and support the separate [`semantic-matchers`](https://github.com/dvegap95/semantic-matchers) effort.

---

## Relationship to upstream Jest

This is **not** a GitHub-linked fork (`fork: false` on GitHub). It is a **standalone repository** whose history was copied from upstream Jest and then extended locally.

| Remote | URL | Purpose |
|--------|-----|---------|
| `origin` | [dvegap95/jest-type-matchers-prototype](https://github.com/dvegap95/jest-type-matchers-prototype) | This prototype |
| `upstream` | [jestjs/jest](https://github.com/jestjs/jest) | Source project |

**Upstream snapshot:** [`4c3091b`](https://github.com/jestjs/jest/commit/4c3091b4204d703f4ebe343b8ac9d8a28ac4388e) (branch point for prototype commits).

### Syncing with upstream

```bash
git fetch upstream
git merge upstream/main   # or: git rebase upstream/main
# resolve conflicts in packages/expect if Jest changed expect internals
node ./scripts/build.mjs expect jest-cli jest-core jest-config
yarn jest packages/expect/src/__tests__/
```

### Contributing back

You *can* open a cross-repo PR to `jestjs/jest`, but this repo is intentionally a **prototype**. Production intent lives in the companion [`semantic-matchers`](https://github.com/dvegap95/semantic-matchers) library.

- **Upstream:** [jestjs/jest](https://github.com/jestjs/jest)
- **Original Jest README:** [`docs/JEST_UPSTREAM_README.md`](docs/JEST_UPSTREAM_README.md)
- **Not affiliated** with or endorsed by the Jest team

---

## Development

```bash
# Build modified packages
node ./scripts/build.mjs expect

# Run prototype tests
yarn jest packages/expect/src/__tests__/classMatchers.test.ts

# Run existing expect.extend tests (snapshots updated for proxy dispatch)
yarn jest packages/expect/src/__tests__/extend.test.ts
```

---

## License

MIT — same as upstream Jest. See [LICENSE](LICENSE).
