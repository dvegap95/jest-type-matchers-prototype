import {getMatchers} from './jestMatchersObject';
import type {RawMatcherFn} from './types';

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

export function resolveMatcher(name: string): RawMatcherFn {
  return getMatchers()[name];
}
