/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 */

import type {ClassMatchers, Matchers} from './types';

export type Values<T> = T[keyof T];

type SpreadInKeys<T, K extends string> = {
  [P in K]: P extends keyof T
    ? T[P] extends (actual: infer A, ...args: Array<any>) => any
      ? T[P] & {_param: A}
      : never
    : never;
};

type FunctionWithActual<T, F extends (...args: Array<any>) => any> = (
  actual: T,
  ...rest: Parameters<F>
) => ReturnType<F>;

export type MatchersWithActual<R extends void | Promise<void>, T> = {
  [key in keyof Matchers<R, T>]: FunctionWithActual<T, Matchers<R, T>[key]>;
};

type CustomClassMatchers<R extends void | Promise<void>, T> = {
  [key: string]: (...args: Array<any>) => any;
} & {
  [key in keyof Matchers<R, T>]?: Matchers<R, T>[key];
};

export type ExtendedMatchersForClass<
  T,
  R extends void | Promise<void>,
  Extended extends CustomClassMatchers<R, T>,
  Existent extends keyof Matchers<R, T> = never,
> = {
  [key in Existent]: FunctionWithActual<T, Matchers<R, T>[key]>;
} & {
  [key in keyof Extended]: FunctionWithActual<T, Extended[key]>;
};

export type ExtendedRawMatchersForClass<
  T,
  R extends void | Promise<void>,
  Existent extends keyof Matchers<R, T> = never,
> = ExtendedMatchersForClass<T, R, Record<never, never>, Existent>;

type UnionToIntersection<U> = (
  U extends any ? (k: U) => void : never
) extends (k: infer I) => void
  ? I
  : never;

export type ClassMatchersObject = Omit<
  {
    [key in keyof ClassMatchers<void, any>]: ClassMatchers<void, any>[key];
  },
  '_unusedT'
>;

type AllClassMatchersIntersection = UnionToIntersection<
  Values<ClassMatchersObject>
>;

type AllClassMatcherKeys = keyof AllClassMatchersIntersection;

type SpreadNestedObject<U, M extends string> = U extends any
  ? SpreadInKeys<U, M>
  : never;

type SpreadClassMatchersObject = SpreadNestedObject<
  Values<ClassMatchersObject>,
  AllClassMatcherKeys
>;

type AllParams = {
  [k in keyof SpreadClassMatchersObject]: SpreadClassMatchersObject[k]['_param'];
};

type AllClassMatchers = {
  [k in AllClassMatcherKeys]: AllClassMatchersIntersection[k] extends (
    actual: any,
    ...args: infer P
  ) => infer R
    ? (actual: AllParams[k], ...args: P) => R
    : never;
};

export type ClassMatchersForClass<T> = {
  [k in AllClassMatcherKeys]: AllClassMatchers[k] extends (
    actual: infer A,
    ...args: infer P
  ) => infer R
    ? T extends A
      ? (actual: T, ...args: P) => R
      : never
    : never;
};

export type AllMatcherKeys = Exclude<
  AllClassMatcherKeys | keyof Matchers<any, any>,
  '_unusedT'
>;

export type AllMatcherFunctions<
  T = unknown,
  R extends void | Promise<void> = void,
> = ClassMatchersForClass<T> extends infer CM
  ? {
      [k in AllMatcherKeys]: k extends keyof CM
        ? CM[k]
        : k extends keyof Matchers<R, any>
          ? MatchersWithActual<R, T>[k]
          : never;
    }
  : never;

type Parents<T, U> = U extends any ? (T extends U ? U : never) : never;

type FirstParent<T, U> = Parents<T, U> extends never
  ? never
  : Exclude<Parents<T, U>, T> extends infer S
    ? S extends never
      ? never
      : UnionToIntersection<S>
    : never;

export type BaseMatcherForClass<T, M extends AllMatcherKeys> = M extends keyof AllClassMatchers
  ? AllClassMatchers[M] extends (actual: infer A, ...args: infer P) => infer R
    ? FirstParent<T, A> extends never
      ? M extends keyof Matchers<any, any>
        ? MatchersWithActual<any, unknown>[M]
        : never
      : (actual: FirstParent<T, A>, ...args: P) => R
    : never
  : M extends keyof Matchers<any, any>
    ? MatchersWithActual<any, unknown>[M]
    : undefined;

export type AllMatcherDefinitions<
  R extends void | Promise<void> = void,
  T = any,
> = {
  [k in AllMatcherKeys]: AllMatcherFunctions<T, R>[k] extends (
    actual: any,
    ...args: infer P
  ) => infer Result
    ? (...args: P) => Result
    : never;
};
