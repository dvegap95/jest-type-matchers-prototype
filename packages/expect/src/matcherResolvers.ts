import {
  getClassMatchers,
  getFallbackMatchers,
  getMatchers,
} from './jestMatchersObject';
import type {
  ClassConstructor,
  FallbackMatchers,
  MatcherContext,
  MatcherFunctionsObject,
  MatchersObject,
  RawMatcherFn,
} from './types';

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
  classConstructor?: ClassConstructor,
): RawMatcherFn | undefined {
  return resolveActiveMatcherForClass(name, classConstructor);
}

export const resolveAllMatchersForClass = <
  T extends ClassConstructor | undefined,
>(
  classConstructor?: T,
): MatcherFunctionsObject<
  T extends ClassConstructor ? InstanceType<T> : any
> => {
  return new Proxy(
    {},
    {
      get(_, prop: string) {
        return resolveActiveMatcherForClass(prop, classConstructor);
      },
    },
  ) as MatcherFunctionsObject<
    T extends ClassConstructor ? InstanceType<T> : any
  >;
};

export function* resolveMatcherHierarchyForClass(
  name: string,
  classConstructor?: ClassConstructor,
): Generator<RawMatcherFn, void, unknown> {
  const fallbackMatchersArray =
    getFallbackMatchers()[name as keyof FallbackMatchers];
  const firstMatcher = getMatchers()[name as keyof MatchersObject];
  let currentClass = classConstructor;
  const allClassMatchers = getClassMatchers();
  while (currentClass && currentClass !== Function.prototype) {
    const classMatchers = allClassMatchers[currentClass.name];
    if (classMatchers) {
      const classMatcher = classMatchers.matchers[name as keyof MatchersObject];
      if (classMatcher) {
        yield classMatcher as RawMatcherFn;
      }
    }
    currentClass = Object.getPrototypeOf(currentClass);
  }
  if (firstMatcher) {
    yield firstMatcher as RawMatcherFn;
  }
  if (fallbackMatchersArray) {
    for (const matcher of fallbackMatchersArray) {
      yield matcher as RawMatcherFn;
    }
  }
}

export const resolveActiveMatcherForClass = (
  name: string,
  classConstructor?: ClassConstructor,
): RawMatcherFn | undefined => {
  const matchers = resolveMatcherHierarchyForClass(name, classConstructor);
  return matchers.next().value || undefined;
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
