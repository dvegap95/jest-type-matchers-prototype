/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 */

import jestExpect from '../';

class Entity {
  id = 'entity-1';
  createdAt = new Date('2020-01-01');
}

class User extends Entity {
  email = 'alice@example.com';
}

class Order {
  total = 100;
}

declare module '../types' {
  interface ClassMatchers<R, T> {
    toMatchEntityIdentity(expected: Entity): R;
    toHaveEmail(expected: string): R;
  }
}

jestExpect.extend(
  {
    toMatchEntityIdentity(received: Entity, expected: Entity) {
      const pass = received.id === expected.id;

      return {
        message: () =>
          pass
            ? `expected entities not to share identity ${expected.id}`
            : `expected entity identity ${expected.id}, received ${received.id}`,
        pass,
      };
    },
  },
  Entity,
);

jestExpect.extend(
  {
    toHaveEmail(received: User, expected: string) {
      const pass = received.email === expected;
      return {
        message: () =>
          pass
            ? `expected user not to have email ${expected}`
            : `expected user to have email ${expected}, received ${received.email}`,
        pass,
      };
    },
  },
  User,
);

jestExpect.extend({
  toEqualOrderTotal(received: Order, expected: number) {
    const pass = received.total === expected;
    return {
      message: () =>
        pass
          ? `expected order total not to be ${expected}`
          : `expected order total ${expected}, received ${received.total}`,
      pass,
    };
  },
});

it('resolves class-scoped matchers from the instance constructor', () => {
  const user = new User();
  user.id = 'user-42';

  const expected = new User();
  expected.id = 'user-42';

  jestExpect(user).toMatchEntityIdentity(expected);
  jestExpect(user).toHaveEmail('alice@example.com');
});

it('walks the prototype chain for inherited class matchers', () => {
  const user = new User();
  user.id = 'shared-id';
  const expected = new Entity();
  expected.id = 'shared-id';

  jestExpect(user).toMatchEntityIdentity(expected);
});

it('falls back to global matchers when no class matcher exists', () => {
  jestExpect(new Order()).toEqualOrderTotal(100);
});

it('exposes baseMatcher for composing with previous implementations', () => {
  jestExpect.extend({
    toBeWithinTolerance(received: number, expected: number) {
      return {
        message: () => '',
        pass: Math.abs(received - expected) < 0.001,
      };
    },
  });

  jestExpect.extend({
    toBeWithinTolerance(received: number, expected: number) {
      if (received < 0) {
        return {
          message: () => 'expected a non-negative value',
          pass: false,
        };
      }

      return this.baseMatcher!(received, expected);
    },
  });

  jestExpect(1.0001).toBeWithinTolerance(1);
  jestExpect(-1).not.toBeWithinTolerance(1);
});

it('exposes matchers on the matcher context', () => {
  jestExpect.extend(
    {
      toUseContextMatchers(received: User) {
        expect(typeof this.matchers.toHaveEmail).toBe('function');
        expect(typeof this.rawMatchers.toBe).toBe('function');
        return {message: () => '', pass: received instanceof User};
      },
    },
    User,
  );

  jestExpect(new User()).toUseContextMatchers();
});

it('registers matchers by constructor reference (minification-safe)', () => {
  const MinifiedLike = class {
    value = 1;
  };

  jestExpect.extend(
    {
      toHaveValue(received: InstanceType<typeof MinifiedLike>, expected: number) {
        return {
          message: () => '',
          pass: received.value === expected,
        };
      },
    },
    MinifiedLike,
  );

  jestExpect(new MinifiedLike()).toHaveValue(1);
});

it('provides expect.getMatchers for programmatic access', () => {
  const matchers = jestExpect.getMatchers(User);
  expect(typeof matchers.toHaveEmail).toBe('function');
  expect(typeof matchers.toMatchEntityIdentity).toBe('function');
});

declare module '../types' {
  interface ClassMatchers<R, T> {
    toEqualOrderTotal(expected: number): R;
    toUseContextMatchers(): R;
    toHaveValue(expected: number): R;
  }
  interface Matchers<R> {
    toEqualOrderTotal(expected: number): R;
    toBeWithinTolerance(expected: number): R;
  }
}
