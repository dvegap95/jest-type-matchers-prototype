import {
  getClassMatchers,
  getFallbackMatchers,
  getMatchers,
} from './jestMatchersObject';
import type {MatcherContext, MatchersObject, RawMatcherFn} from './types';

export type ProxySchemaResolver = (
  target: object,
  prop: string,
  propChain: string,
) => void;
export type ProxySchema = {[key: string]: ProxySchema | ProxySchemaResolver} & {
  default?: ProxySchemaResolver;
};

function isResolver(
  value: ProxySchema | ProxySchemaResolver,
): value is ProxySchemaResolver {
  return typeof value === 'function';
}

export function createProxyFromSchema(
  schema: ProxySchema,
  target: object = {},
  base = '',
): any {
  return new Proxy(target, {
    get(target, prop: string) {
      if (prop in schema) {
        const value = schema[prop];
        if (isResolver(value)) {
          // If it's a function, call it as a resolver
          return createProxyFromSchema(
            {default: value} as ProxySchema,
            target,
            `${base}.${prop}`,
          );
        } else if (typeof value === 'object') {
          // If it's an object, create a nested proxy
          return createProxyFromSchema(
            value as ProxySchema,
            target,
            `${base}.${prop}`,
          );
        }
      }
      // Always fall back to the default resolver if it exists
      if (schema.default) {
        return schema.default!(target, prop, `${base}`);
      }
      // If no default resolver is provided, return a no-op function
      return undefined;
    },
  });
}

export function resolveActiveMatcher(
  name: string,
  classConstructor?: new (...args: Array<any>) => any,
): RawMatcherFn | undefined {
  return resolveActiveMatcherForClass(name, classConstructor);
}

export const resolveAllMatchersForClass = (
  classConstructor?: new (...args: Array<any>) => any,
): MatchersObject => {
  const matchers = {...getMatchers()};
  let currentClass = classConstructor;
  while (currentClass && currentClass !== Function.prototype) {
    const classMatchers = getClassMatchers()[currentClass.name];
    if (classMatchers) {
      for (const key in classMatchers.matchers) {
        if (!(key in matchers)) {
          matchers[key] = classMatchers.matchers[key];
        }
      }
    }
    currentClass = Object.getPrototypeOf(currentClass);
  }
  return matchers;
};

export function* resolveMatcherHierarchyForClass(
  name: string,
  classConstructor?: new (...args: Array<any>) => any,
): Generator<RawMatcherFn, void, unknown> {
  const fallbackMatchersArray = getFallbackMatchers()[name];
  const firstMatcher = getMatchers()[name];
  let currentClass = classConstructor;
  const allClassMatchers = getClassMatchers();
  while (currentClass && currentClass !== Function.prototype) {
    const classMatchers = allClassMatchers[currentClass.name];
    if (classMatchers) {
      const classMatcher = classMatchers.matchers[name];
      if (classMatcher) {
        yield classMatcher;
      }
    }
    currentClass = Object.getPrototypeOf(currentClass);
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
  classConstructor?: new (...args: Array<any>) => any,
): RawMatcherFn | undefined => {
  const matchers = resolveMatcherHierarchyForClass(name, classConstructor);
  return matchers.next().value || undefined;
};

export const resolveEncapsulatedFallbackMatcherForClass = (
  matcherName: string,
  classConstructor?: new (...args: Array<any>) => any,
  parentMatcherIndex = 0,
  matchersArray: Array<RawMatcherFn> = [
    ...resolveMatcherHierarchyForClass(matcherName, classConstructor),
  ],
): RawMatcherFn | undefined => {
  const baseMatcher = matchersArray[++parentMatcherIndex];
  if (!baseMatcher) {
    return undefined;
  }
  return function (
    this: MatcherContext & {parentMatcherIndex: number},
    ...args: Parameters<RawMatcherFn>
  ): ReturnType<RawMatcherFn> {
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
    return baseMatcher?.call(context, ...args);
  } as RawMatcherFn;
};
