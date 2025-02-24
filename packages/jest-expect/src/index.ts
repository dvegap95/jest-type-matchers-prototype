/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

import {expect} from 'expect';
import {
  addSerializer,
  toMatchInlineSnapshot,
  toMatchSnapshot,
  toThrowErrorMatchingInlineSnapshot,
  toThrowErrorMatchingSnapshot,
} from 'jest-snapshot';
import type {JestExpect} from './types';

export type {
  AsymmetricMatchers,
  Matchers,
  ClassMatchers,
  MatchersObject,
  MatcherContext,
  MatcherFunction,
  MatcherFunctionWithContext,
  MatcherState,
  MatcherUtils,
} from 'expect';
export type {JestExpect} from './types';

declare module 'expect' {
  interface Matchers<R> {
    toMatchInlineSnapshot(
      propertiesOrSnapshot?: object | string,
      inlineSnapshot?: string,
    ): R;
    toMatchSnapshot(propertiesOrSnapshot?: object | string, hint?: string): R;
    toThrowErrorMatchingInlineSnapshot(
      inlineSnapshot?: string,
      fromPromise?: boolean,
    ): R;
    toThrowErrorMatchingSnapshot(hint?: string, promise?: boolean): R;
  }
}

function createJestExpect(): JestExpect {
  expect.extend({
    toMatchInlineSnapshot,
    toMatchSnapshot,
    toThrowErrorMatchingInlineSnapshot,
    toThrowErrorMatchingSnapshot,
  });

  expect.addSnapshotSerializer = addSerializer;

  return expect as JestExpect;
}

export const jestExpect = createJestExpect();
