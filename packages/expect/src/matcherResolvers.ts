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

export type ProxySchemaResolver = (
  target: object,
  prop: string,
  propChain: string,
) => unknown;

export type ProxySchema = {
  [key: string]: ProxySchema | ProxySchemaResolver;
} & {
  default?: ProxySchemaResolver;
};

function isResolver(value: unknown): value is ProxySchemaResolver {
  return typeof value === 'function';
}

export function createProxyFromSchema(
  schema: ProxySchema,
  target: object = {},
  base = '',
): unknown {
  return new Proxy(target, {
    get(_target, prop) {
      if (typeof prop === 'symbol') {
        return undefined;
      }

      if (prop in schema) {
        const value = schema[prop];
        if (isResolver(value)) {
          return createProxyFromSchema({default: value}, target, `${base}.${prop}`);
        }
        if (typeof value === 'object') {
          return createProxyFromSchema(value, target, `${base}.${prop}`);
        }
      }

      if (schema.default) {
        return schema.default(target, prop, base);
      }

      return undefined;
    },
  });
}

export function resolveActiveMatcher(
  name: string,
  classConstructor?: ClassConstructor,
): RawMatcherFn | undefined {
  return resolveActiveMatcherForClass(name, classConstructor);
}

export const resolveAllMatchersForClass = <T extends ClassConstructor | undefined>(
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
        const entry = allClassMatchers[currentClass.name];
    if (entry?.matchers[name]) {
      yield entry.matchers[name]!;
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
    const index = this.parentMatcherIndex ? this.parentMatcherIndex + 1 : parentMatcherIndex;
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

