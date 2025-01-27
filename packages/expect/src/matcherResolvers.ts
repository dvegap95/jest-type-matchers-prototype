import {
  getClassMatchers,
  getFallbackMatchers,
  getMatchers,
} from './jestMatchersObject';
import type {MatchersObject, RawMatcherFn} from './types';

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

export const resolveMatcherHierarchyForClass = (
  name: string,
  classConstructor?: new (...args: Array<any>) => any,
): Array<RawMatcherFn> => {
  const matchers: Array<RawMatcherFn> = [];
  const fallbackMatcher = getFallbackMatchers()[name];
  const firstMatcher = getMatchers()[name];
  let currentClass = classConstructor;
  const allClassMatchers = getClassMatchers();
  while (currentClass && currentClass !== Function.prototype) {
    const classMatchers = allClassMatchers[currentClass.name];
    if (classMatchers) {
      const classMatcher = classMatchers.matchers[name];
      if (classMatcher) {
        matchers.push(classMatcher);
      }
    }
    currentClass = Object.getPrototypeOf(currentClass);
  }
  if (firstMatcher) {
    matchers.push(firstMatcher);
  }
  if (fallbackMatcher) {
    matchers.push(fallbackMatcher);
  }
  return matchers;
};

export const resolveActiveMatcherForClass = (
  name: string,
  classConstructor?: new (...args: Array<any>) => any,
): RawMatcherFn | undefined => {
  const matchers = resolveMatcherHierarchyForClass(name, classConstructor);
  return matchers.at(0);
};

export const resolveFallbackMatcherForClass = (
  name: string,
  classConstructor?: new (...args: Array<any>) => any,
): RawMatcherFn | undefined => {
  const matchers = resolveMatcherHierarchyForClass(name, classConstructor);
  return matchers.at(1);
};
