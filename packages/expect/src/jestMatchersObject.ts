/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 */

import type {Tester} from '@jest/expect-utils';
import {getType} from '@jest/get-type';
import {AsymmetricMatcher} from './asymmetricMatchers';
import type {
  ClassMatchersObject,
  Expect,
  FallbackMatchers,
  MatcherState,
  MatchersObject,
  SyncExpectationResult,
} from './types';

// Global matchers object holds the list of available matchers and
// the state, that can hold matcher specific values that change over time.
const JEST_MATCHERS_OBJECT = Symbol.for('$$jest-matchers-object');

// Notes a built-in/internal Jest matcher.
// Jest may override the stack trace of Errors thrown by internal matchers.
export const INTERNAL_MATCHER_FLAG = Symbol.for('$$jest-internal-matcher');

if (!Object.prototype.hasOwnProperty.call(globalThis, JEST_MATCHERS_OBJECT)) {
  const defaultState: MatcherState = {
    assertionCalls: 0,
    expectedAssertionsNumber: null,
    isExpectingAssertions: false,
    numPassingAsserts: 0,
    suppressedErrors: [], // errors that are not thrown immediately.
  };
  Object.defineProperty(globalThis, JEST_MATCHERS_OBJECT, {
    value: {
      classMatchers: Object.create(null),
      customEqualityTesters: [],
      fallBackMatchers: {},
      matchers: Object.create(null),
      state: defaultState,
    },
  });
}

export const getState = <State extends MatcherState = MatcherState>(): State =>
  (globalThis as any)[JEST_MATCHERS_OBJECT].state;

export const setState = <State extends MatcherState = MatcherState>(
  state: Partial<State>,
): void => {
  Object.assign((globalThis as any)[JEST_MATCHERS_OBJECT].state, state);
};

export const getMatchers = (): MatchersObject =>
  (globalThis as any)[JEST_MATCHERS_OBJECT].matchers;

export const getFallbackMatchers = (): FallbackMatchers =>
  (globalThis as any)[JEST_MATCHERS_OBJECT].fallBackMatchers || {};

export const getClassMatchers = (): ClassMatchersObject =>
  (globalThis as any)[JEST_MATCHERS_OBJECT].classMatchers || {};

const addClassMatchers = (
  classConstructor: new (...args: Array<any>) => any,
  matchers: MatchersObject,
): void => {
  const className = classConstructor.name;
  const jestMatchersObject = (globalThis as any)[JEST_MATCHERS_OBJECT];
  jestMatchersObject.classMatchers = jestMatchersObject.classMatchers || {};
  const classMatchers = jestMatchersObject.classMatchers;

  if (!classMatchers[className]) {
    classMatchers[className] = {
      classConstructor,
      matchers: Object.create(null),
    };
  }

  Object.assign(classMatchers[className].matchers, matchers);
};

export const setMatchers = (
  matchers: MatchersObject,
  isInternal: boolean,
  expect: Expect,
  classConstructor?: new (...args: Array<any>) => any,
): void => {
  for (const key of Object.keys(matchers)) {
    const matcher = matchers[key as keyof MatchersObject];

    if (typeof matcher !== 'function') {
      throw new TypeError(
        `expect.extend: \`${key}\` is not a valid matcher. Must be a function, is "${getType(
          matcher,
        )}"`,
      );
    }

    if (!classConstructor) {
      const jestMatchersObject = (globalThis as any)[JEST_MATCHERS_OBJECT];
      jestMatchersObject.fallBackMatchers =
        jestMatchersObject.fallBackMatchers || {};
      if (jestMatchersObject.matchers[key]) {
        if (!jestMatchersObject.fallBackMatchers[key]) {
          jestMatchersObject.fallBackMatchers[key] = [];
        }
        jestMatchersObject.fallBackMatchers[key].unshift(
          jestMatchersObject.matchers[key],
        );
      }
    }

    Object.defineProperty(matcher, INTERNAL_MATCHER_FLAG, {
      value: isInternal,
    });

    // TODO: consider class specific asymmetric matchers
    if (!isInternal && !classConstructor) {
      // expect is defined

      class CustomMatcher extends AsymmetricMatcher<
        [unknown, ...Array<unknown>]
      > {
        constructor(inverse = false, ...sample: [unknown, ...Array<unknown>]) {
          super(sample, inverse);
        }

        asymmetricMatch(other: unknown) {
          const {pass} = (matcher as any).call(
            this.getMatcherContext(),
            other,
            ...this.sample,
          ) as SyncExpectationResult;

          return this.inverse ? !pass : pass;
        }

        toString() {
          return `${this.inverse ? 'not.' : ''}${key}`;
        }

        override getExpectedType() {
          return 'any';
        }

        override toAsymmetricMatcher() {
          return `${this.toString()}<${this.sample.map(String).join(', ')}>`;
        }
      }

      Object.defineProperty(expect, key, {
        configurable: true,
        enumerable: true,
        value: (...sample: [unknown, ...Array<unknown>]) =>
          new CustomMatcher(false, ...sample),
        writable: true,
      });
      Object.defineProperty(expect.not, key, {
        configurable: true,
        enumerable: true,
        value: (...sample: [unknown, ...Array<unknown>]) =>
          new CustomMatcher(true, ...sample),
        writable: true,
      });
    }
  }

  if (classConstructor) {
    addClassMatchers(classConstructor, matchers);
  } else {
    Object.assign((globalThis as any)[JEST_MATCHERS_OBJECT].matchers, matchers);
  }
};

export const resetMatchers = ({
  matchers,
  classMatchers,
}: {
  matchers: MatchersObject;
  classMatchers: ClassMatchersObject;
}): void => {
  (globalThis as any)[JEST_MATCHERS_OBJECT].matchers = matchers;
  (globalThis as any)[JEST_MATCHERS_OBJECT].classMatchers = classMatchers;
  (globalThis as any)[JEST_MATCHERS_OBJECT].fallBackMatchers = {};
};

export const getCustomEqualityTesters = (): Array<Tester> =>
  (globalThis as any)[JEST_MATCHERS_OBJECT].customEqualityTesters;

export const addCustomEqualityTesters = (newTesters: Array<Tester>): void => {
  if (!Array.isArray(newTesters)) {
    throw new TypeError(
      `expect.customEqualityTesters: Must be set to an array of Testers. Was given "${getType(
        newTesters,
      )}"`,
    );
  }

  (globalThis as any)[JEST_MATCHERS_OBJECT].customEqualityTesters.push(
    ...newTesters,
  );
};
