/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 */

import {
  getClassMatchers,
  getFallbackMatchers,
  getMatchers,
} from './jestMatchersObject';
import type {AllMatchersObject, ClassConstructor, RawMatcherFn} from './types';

export type ExpectPromise = 'resolves' | 'rejects';

export type ExpectPath = {
  negated: boolean;
  promise: ExpectPromise | null;
};

export const EMPTY_EXPECT_PATH: ExpectPath = {
  negated: false,
  promise: null,
};

export type ExpectPathSegment = ExpectPromise | 'not';

const EXPECT_PATH_SEGMENTS = new Set<string>(['not', 'resolves', 'rejects']);

export function appendExpectPath(
  path: ExpectPath,
  segment: ExpectPathSegment,
): ExpectPath {
  if (segment === 'not') {
    return {...path, negated: !path.negated};
  }

  return {...path, promise: segment};
}

export type MatcherResolver = (path: ExpectPath, name: string) => unknown;

export function createExpectationProxy(
  resolveMatcher: MatcherResolver,
  path: ExpectPath = EMPTY_EXPECT_PATH,
): unknown {
  return new Proxy(
    {},
    {
      get(_target, prop) {
        if (typeof prop === 'symbol') {
          return undefined;
        }

        if (EXPECT_PATH_SEGMENTS.has(prop)) {
          return createExpectationProxy(
            resolveMatcher,
            appendExpectPath(path, prop as ExpectPathSegment),
          );
        }

        return resolveMatcher(path, prop);
      },
    },
  );
}

export function resolveActiveMatcher(
  name: string,
  classConstructor?: ClassConstructor,
): RawMatcherFn | undefined {
  return resolveActiveMatcherForClass(name, classConstructor);
}

export const resolveAllMatchersForClass = <
  T extends ClassConstructor | undefined,
>(
  classConstructor?: T,
): AllMatchersObject<T extends ClassConstructor ? InstanceType<T> : any> =>
  new Proxy(
    {},
    {
      get(_, prop) {
        if (typeof prop === 'symbol') {
          return undefined;
        }
        return resolveActiveMatcherForClass(prop, classConstructor);
      },
    },
  ) as AllMatchersObject<T extends ClassConstructor ? InstanceType<T> : any>;

export function* resolveMatcherHierarchyForClass(
  name: string,
  classConstructor?: ClassConstructor,
): Generator<RawMatcherFn, void, unknown> {
  const fallbackMatchersArray = getFallbackMatchers()[name];
  const firstMatcher = getMatchers()[name];
  let currentClass = classConstructor;
  const allClassMatchers = getClassMatchers();

  while (currentClass && currentClass !== Function.prototype) {
    const classMatchers = allClassMatchers.get(currentClass);
    if (classMatchers?.[name]) {
      yield classMatchers[name]!;
    }
    currentClass = Object.getPrototypeOf(currentClass) as ClassConstructor;
  }

  if (firstMatcher) {
    yield firstMatcher;
  }

  if (fallbackMatchersArray) {
    for (const matcher of fallbackMatchersArray) {
      yield matcher;
    }
  }
}

export const resolveActiveMatcherForClass = (
  name: string,
  classConstructor?: ClassConstructor,
): RawMatcherFn | undefined => {
  const matchers = resolveMatcherHierarchyForClass(name, classConstructor);
  return matchers.next().value;
};

export const resolveEncapsulatedFallbackMatcherForClass = (
  matcherName: string,
  classConstructor?: ClassConstructor,
  parentMatcherIndex = 0,
  matchersArray: Array<RawMatcherFn> = [
    ...resolveMatcherHierarchyForClass(matcherName, classConstructor),
  ],
): RawMatcherFn | undefined => {
  const baseMatcher = matchersArray[++parentMatcherIndex];
  if (!baseMatcher) {
    return undefined;
  }

  return function (...args) {
    const index = this.parentMatcherIndex
      ? this.parentMatcherIndex + 1
      : parentMatcherIndex;
    const context = {
      ...this,
      baseMatcher: resolveEncapsulatedFallbackMatcherForClass(
        matcherName,
        classConstructor,
        index,
        matchersArray,
      ),
      parentMatcherIndex: index,
    };
    return baseMatcher.call(context, ...args);
  };
};
