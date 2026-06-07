/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 */

import {alignedAnsiStyleSerializer} from '@jest/test-utils';
import jestExpect from '../';

expect.addSnapshotSerializer(alignedAnsiStyleSerializer);

class Entity {
  id = 'entity-1';
  createdAt = new Date('2020-01-01');
}

class User extends Entity {
  email = 'alice@example.com';
}

class Admin extends User {
  role = 'admin';
}

class Order {
  total = 100;
}

declare module '../types' {
  interface ClassMatchers<R, T> {
    toMatchEntityIdentity(expected: Entity): R;
    toHaveEmail(expected: string): R;
    toHaveAdminRole(expected: string): R;
    toUseContextMatchers(): R;
    toHaveValue(expected: number): R;
    toEqualSemantically(expected: Order): R;
  }
  interface Matchers<R> {
    toEqualOrderTotal(expected: number): R;
    toBeWithinTolerance(expected: number): R;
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

jestExpect.extend(
  {
    toHaveAdminRole(received: Admin, expected: string) {
      const pass = received.role === expected;
      return {
        message: () =>
          pass
            ? `expected admin not to have role ${expected}`
            : `expected admin role ${expected}, received ${received.role}`,
        pass,
      };
    },
  },
  Admin,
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

jestExpect.extend(
  {
    toEqualSemantically(received: Order, expected: Order) {
      const pass = received.total === expected.total;
      return {
        message: () =>
          pass
            ? `expected orders not to share total ${expected.total}`
            : `expected order total ${expected.total}, received ${received.total}`,
        pass,
      };
    },
  },
  Order,
);

it('is available on instances of the registered class', () => {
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

it('resolves matchers from the most specific class in the hierarchy', () => {
  const admin = new Admin();
  admin.id = 'admin-1';
  admin.role = 'admin';

  jestExpect(admin).toMatchEntityIdentity(admin);
  jestExpect(admin).toHaveEmail('alice@example.com');
  jestExpect(admin).toHaveAdminRole('admin');
});

it('falls back to global matchers when no class matcher exists', () => {
  jestExpect(new Order()).toEqualOrderTotal(100);
});

it('prefers a class-scoped matcher over a global matcher with the same name', () => {
  jestExpect.extend({
    toEqual(received: unknown, expected: unknown) {
      return {
        message: () => 'global structural equality',
        pass: received === expected,
      };
    },
  });

  jestExpect.extend(
    {
      toEqual(received: Order, expected: Order) {
        return {
          message: () => 'semantic order equality by total',
          pass: received.total === expected.total,
        };
      },
    },
    Order,
  );

  const left = new Order();
  left.total = 50;
  const right = new Order();
  right.total = 50;

  jestExpect(left).toEqual(right);
  jestExpect(left).toEqualSemantically({total: 50} as Order);

  expect(() => jestExpect(left).toEqual({total: 99} as Order)).toThrow(
    'semantic order equality by total',
  );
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

it('uses global matchers for null and primitive values', () => {
  jestExpect(null).toBeNull();
  jestExpect(5).toBeGreaterThan(3);
  jestExpect('hello').toMatch(/ell/);
});

it('resolves class matchers on fulfilled promises', async () => {
  const user = new User();
  user.id = 'async-user';
  user.email = 'async@example.com';

  await jestExpect(Promise.resolve(user)).resolves.toMatchEntityIdentity(user);
  await jestExpect(Promise.resolve(user)).resolves.toHaveEmail('async@example.com');
});

it('negates class matchers on fulfilled promises', async () => {
  const user = new User();
  user.email = 'other@example.com';

  await jestExpect(Promise.resolve(user)).resolves.not.toHaveEmail(
    'alice@example.com',
  );
});

it('resolves class matchers on rejected promises', async () => {
  const error = new User();
  error.email = 'rejected@example.com';

  await jestExpect(Promise.reject(error)).rejects.toHaveEmail(
    'rejected@example.com',
  );
});

it('throws when identity does not match', () => {
  const user = new User();
  user.id = 'one';

  const expected = new User();
  expected.id = 'two';

  expect(() => jestExpect(user).toMatchEntityIdentity(expected)).toThrow(
    'expected entity identity two, received one',
  );
});

it('throws when an unknown matcher is accessed', () => {
  expect(() =>
    // @ts-expect-error: testing runtime resolution
    jestExpect(new User()).toBeTotallyUnknownMatcher(),
  ).toThrow('Matcher toBeTotallyUnknownMatcher not found');
});

it('throws descriptive errors for invalid class matcher registration', () => {
  expect(() =>
    jestExpect.extend(
      {
        // @ts-expect-error: testing runtime error
        broken: undefined,
      },
      User,
    ),
  ).toThrow(
    'expect.extend: `broken` is not a valid matcher. Must be a function, is "undefined"',
  );
});

it('prints a useful message when class identity fails', () => {
  const user = new User();
  user.id = 'actual-id';

  const expected = new User();
  expected.id = 'expected-id';

  expect(() => jestExpect(user).toMatchEntityIdentity(expected)).toThrowErrorMatchingSnapshot();
});

it('prints a useful message when email does not match', () => {
  const user = new User();
  user.email = 'wrong@example.com';

  expect(() => jestExpect(user).toHaveEmail('right@example.com')).toThrowErrorMatchingSnapshot();
});
