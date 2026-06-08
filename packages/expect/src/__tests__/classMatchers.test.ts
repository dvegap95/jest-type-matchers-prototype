import jestExpect from '../';
import {getMatchers, resetMatchers} from '../jestMatchersObject';
import type {ExtendedMatchersForClass} from '../typeUtils';
import type {MatcherContext, MatchersObject, RawMatcherFn} from '../types';

class A {
  foo = 'bar';
  get num() {
    return 1;
  }
}
class B extends A {
  foo2 = 'bar2';
  _num: number;
  constructor(num = 2) {
    super();
    this._num = num;
  }
  override get num() {
    return this._num;
  }
}
class C extends B {
  foo3 = 'bar3';
  override get num() {
    return this._num;
  }
}

class D {
  foo4 = 'bar4';
}

const defaultMatchers = getMatchers();

declare module '../types' {
  interface Matchers<R> {
    toBeMultipleOf: (expected: number) => R;
    toHaveColor: (expected: string) => R;
    toHaveNum: (expected: number) => R;
    toHaveChainMatcher: () => R;
    toHaveOtherProperty: (expected: string) => R;
  }
  interface ClassMatchers<R> {
    A: ExtendedMatchersForClass<
      A,
      R,
      {
        toHaveNum: (expected: number) => R;
        toHaveChainMatcher: () => R;
        testAccessToRawMatchers: () => R;
        testAccessToClassMatchers: () => R;
        testMatcher: (expected: string) => R;
      }
    > & {
      toHaveFoo: (actual: A, expected: string) => R;
    };
    B: ExtendedMatchersForClass<
      B,
      R,
      {
        toHaveNum: (expected: number) => R;
        toHaveFoo: (expected: string) => R;
      }
    >;
    C: ExtendedMatchersForClass<
      C,
      R,
      {
        toBeMultipleOf: (expected: number) => R;
        toHaveNum: (expected: number) => R;
        toHaveOtherProperty: (expected: string) => R;
      }
    >;
    D: ExtendedMatchersForClass<
      D,
      R,
      {
        toHaveOtherProperty: (expected: string) => R;
      }
    >;
  }
}
const passNum = 1234;
const passColor = 'red';

const matchersA: MatchersObject<A> = {
  toHaveFoo: jest.fn((actual: A, expected: string) => {
    return {
      message: () => 'foo is not bar',
      pass: actual.foo === expected,
    };
  }),
  toHaveNum: jest.fn((actual: A, expected: number) => {
    return {
      message: () => 'num is not 1',
      pass: actual.num === expected,
    };
  }),
};

const matchersB: MatchersObject<B> = {
  toHaveFoo: jest.fn((actual: B, expected: string) => {
    return {
      message: () => 'foo2 is not bar2',
      pass: actual.foo2 === expected,
    };
  }),
};

const rawMatchers: MatchersObject = {
  toBeMultipleOf: jest.fn((actual: number, expected: number) => {
    return {
      message: () => `number ${actual} is not a multiple of ${expected}`,
      pass: actual % expected === 0,
    };
  }),
  toHaveColor: jest.fn((_actual: any, expected: string) => {
    return {
      message: () => 'color is not red',
      pass: expected === passColor,
    };
  }),
  toHaveNum: jest.fn((_actual: any, expected: number) => {
    return {
      message: () => 'num is not 1',
      pass: expected === passNum,
    };
  }),
};

describe('class matchers', () => {
  beforeEach(() => {
    jestExpect.extend(matchersA, A);
    jestExpect.extend(matchersB, B);
    jestExpect.extend(rawMatchers);
  });

  afterEach(() => {
    resetMatchers({
      classMatchers: new WeakMap(),
      matchers: defaultMatchers,
    });
  });

  describe('extending for classes', () => {
    it('should use custom matchers defined for a class', () => {
      const a = new A();
      jestExpect(a).toHaveFoo('bar');
      jestExpect(matchersA.toHaveFoo).toHaveBeenCalledWith(a, 'bar');
    });
    it('should fallback to the default matcher if was not defined for a class', () => {
      const a = new A();
      jestExpect(a).toHaveColor(passColor);
      jestExpect(rawMatchers.toHaveColor).toHaveBeenCalledWith(a, passColor);
    });
    it('should fallback to the default matcher if the argument is not a class', () => {
      jestExpect(passNum).toHaveNum(passNum);
      jestExpect(rawMatchers.toHaveNum).toHaveBeenCalledWith(passNum, passNum);
    });
    it('should fallback to the default matcher if the argument is a class but not registered', () => {
      const d = new D();
      jestExpect(d).toHaveNum(passNum);
      jestExpect(rawMatchers.toHaveNum).toHaveBeenCalledWith(d, passNum);
    });
    it('should use base class matcher if the matcher is registered for it but not for the current class', () => {
      const b = new B();
      jestExpect(b).toHaveNum(2);
      jestExpect(matchersA.toHaveNum).toHaveBeenCalledWith(b, 2);
    });
  });

  describe('base matcher utils', () => {
    it('should expose the analog matcher of the parent class in the current matcher definition', () => {
      // Given: a custom toHaveNum matcher for C that extends the base matcher but also checks if the number is an integer
      const matchersC: MatchersObject<C> = {
        toHaveNum(actual, expected) {
          const {baseMatcher} = this;
          const isInt = actual.num % 1 === 0;
          if (!isInt) {
            return {
              message: () => 'number is not an integer',
              pass: false,
            };
          }
          return baseMatcher!.call(this, actual, expected);
        },
      };
      const toHaveNumCSpy = jest.spyOn(matchersC, 'toHaveNum');
      jestExpect.extend(matchersC, C);

      // Then: a toHaveNum assertion over C passes for an integer
      const c1 = new C(123);
      jestExpect(c1).toHaveNum(123);
      // And: the matcher of the base class is called with the correct arguments
      jestExpect(toHaveNumCSpy).toHaveBeenLastCalledWith(c1, 123);

      const c2 = new C(123.5);
      // And: a toHaveNum assertion over the child class fails for a non-integer
      jestExpect(c2).not.toHaveNum(123.5);
      // And: the matcher of the base class is called with the correct arguments
      jestExpect(toHaveNumCSpy).toHaveBeenLastCalledWith(c2, 123.5);

      // And: a toHaveNum assertion over the parent class passes for a non-integer
      jestExpect(new B(123.5)).toHaveNum(123.5);
    });

    it('should use a non-class matcher as a base matcher if no parent has an analog matcher', () => {
      // Given: a custom toBeMultipleOf matcher for C that uses the raw toBeMultipleOf matcher
      const matchersC: MatchersObject<C> = {
        toBeMultipleOf(actual: C, expected: number) {
          const {baseMatcher} = this;
          return baseMatcher!.call(this, actual.num, expected);
        },
      };
      const toBeMultipleOfCSpy = jest.spyOn(matchersC, 'toBeMultipleOf');
      jestExpect.extend(matchersC, C);

      const c = new C(123);
      // When: a toBeMultipleOf assertion is made over C
      jestExpect(c).toBeMultipleOf(3);
      // Then: the custom matcher for C is called with the correct arguments
      jestExpect(toBeMultipleOfCSpy).toHaveBeenCalledWith(c, 3);
      // And: the raw matcher is called with the correct arguments
      jestExpect(rawMatchers.toBeMultipleOf).toHaveBeenCalledWith(123, 3);
    });

    it('should keep a falback matcher for non-class overrides', () => {
      const rawMatchers: MatchersObject = {
        toHaveColor(actual: any, expected: string) {
          return this.baseMatcher!.call(this, actual, expected);
        },
      };
      const toHaveColor2Spy = jest.spyOn(rawMatchers, 'toHaveColor');
      jestExpect.extend(rawMatchers);
      jestExpect(1).toHaveColor('red');
      jestExpect(toHaveColor2Spy).toHaveBeenCalledWith(1, 'red');
      jestExpect(rawMatchers.toHaveColor).toHaveBeenCalledWith(1, 'red');
    });
  });

  const fallbackResult = {
    message: () => 'End of the chain',
    pass: true,
  };

  function callBaseMatcherOnce(
    this: MatcherContext,
    ...args: Parameters<RawMatcherFn>
  ) {
    return this.baseMatcher?.(this, ...args) || fallbackResult;
  }

  function callBaseMatcherTwice(
    this: MatcherContext,
    ...args: Parameters<RawMatcherFn>
  ) {
    this.baseMatcher?.(this, ...args);
    return this.baseMatcher?.(this, ...args) || fallbackResult;
  }

  const extendMatcherObjectWithSpy = (
    name: string,
    handler: RawMatcherFn,
    classConstructor?: new (...args: Array<any>) => any,
  ) => {
    const matchers = {
      [name]: handler,
    };
    const spy = jest.spyOn(matchers, name);
    jestExpect.extend(matchers, classConstructor);
    return spy;
  };

  it('should allow nesting base matchers in more that one level of depth after reaching the actual non-class matcher', () => {
    // Given: a matcher extended all the way down to the class hierarchy and 2 levels further
    // And: all the levels of depth calling their respective base matchers once
    const matcherName = 'toHaveChainMatcher';
    const handler = callBaseMatcherOnce;
    const spyRaw2 = extendMatcherObjectWithSpy(matcherName, handler);
    const spyRaw = extendMatcherObjectWithSpy(matcherName, handler); // raw overrides raw 2
    const spyA = extendMatcherObjectWithSpy(matcherName, handler, A);
    const spyB = extendMatcherObjectWithSpy(matcherName, handler, B);
    const spyC = extendMatcherObjectWithSpy(matcherName, handler, C);

    // When the head matcher of the chain is called
    jestExpect(new C()).toHaveChainMatcher();

    // Then: all the matchers should have been called only once
    jestExpect(spyC).toHaveBeenCalledTimes(1);
    jestExpect(spyB).toHaveBeenCalledTimes(1);
    jestExpect(spyA).toHaveBeenCalledTimes(1);
    jestExpect(spyRaw).toHaveBeenCalledTimes(1);
    jestExpect(spyRaw2).toHaveBeenCalledTimes(1);
  });

  it('sould call nested levels of base matchers without mixing them', () => {
    // Given: a matcher extended all the way down to the class hierarchy and 2 levels further
    // And: all the levels of depth calling their respective base matchers twice recursively
    const matcherName = 'toHaveChainMatcher';
    const handler = callBaseMatcherTwice;
    const spyRaw2 = extendMatcherObjectWithSpy(matcherName, handler);
    const spyRaw = extendMatcherObjectWithSpy(matcherName, handler); // raw overrides (shifts) raw 2
    const spyA = extendMatcherObjectWithSpy(matcherName, handler, A); // class matchers don't override raw
    const spyB = extendMatcherObjectWithSpy(matcherName, handler, B); // class matchers don't override themselves
    const spyC = extendMatcherObjectWithSpy(matcherName, handler, C); // class matchers don't override raw

    // When: the head matcher of the chain is called
    jestExpect(new C()).toHaveChainMatcher();

    // Then: all the matchers should have been called on powers of 2 given the recursive calls
    jestExpect(spyC).toHaveBeenCalledTimes(1);
    jestExpect(spyB).toHaveBeenCalledTimes(2);
    jestExpect(spyA).toHaveBeenCalledTimes(4);
    jestExpect(spyRaw).toHaveBeenCalledTimes(8);
    jestExpect(spyRaw2).toHaveBeenCalledTimes(16);
  });

  it('should allow more than 2 levels of base matchers depth for non-class matchers', () => {
    // Given: a matcher is extended 10 levels deep
    // And: each handler calls it's base matcher once
    const reverseMatcherSpies = Array.from({length: 10}, () =>
      extendMatcherObjectWithSpy('toHaveChainMatcher', callBaseMatcherOnce),
    );
    const matcherSpies = reverseMatcherSpies.reverse();

    // When: the matcher is called
    jestExpect(1).toHaveChainMatcher();

    // Then: all the matchers should have been called only once
    jestExpect(matcherSpies[0]).toHaveBeenCalledTimes(1);
    jestExpect(matcherSpies[1]).toHaveBeenCalledTimes(1);
    jestExpect(matcherSpies[2]).toHaveBeenCalledTimes(1);
    jestExpect(matcherSpies[3]).toHaveBeenCalledTimes(1);
    jestExpect(matcherSpies[4]).toHaveBeenCalledTimes(1);
    jestExpect(matcherSpies[5]).toHaveBeenCalledTimes(1);
    jestExpect(matcherSpies[6]).toHaveBeenCalledTimes(1);
    jestExpect(matcherSpies[7]).toHaveBeenCalledTimes(1);
    jestExpect(matcherSpies[8]).toHaveBeenCalledTimes(1);
    jestExpect(matcherSpies[9]).toHaveBeenCalledTimes(1);
  });

  describe('access to active matchers', () => {
    let spyRaw: jest.Mock;
    let spyA: jest.Mock;

    beforeEach(() => {
      const rawMatchers: MatchersObject = {
        testMatcher(_: any) {
          return {
            message: () => 'test matcher',
            pass: true,
          };
        },
      };
      const matchersA: MatchersObject<A> = {
        testAccessToClassMatchers(actual) {
          this.matchers.testMatcher.call(this, actual, 'test');
          return {
            message: () => 'accessed class matchers',
            pass: true,
          };
        },
        testAccessToRawMatchers(actual) {
          this.rawMatchers.testMatcher.call(this, actual, 'test');
          return {
            message: () => 'accessed raw matchers',
            pass: true,
          };
        },
        testMatcher(_actual, _expected) {
          return {
            message: () => 'test matcher',
            pass: true,
          };
        },
      };
      spyRaw = jest.spyOn(rawMatchers, 'testMatcher') as jest.Mock;
      spyA = jest.spyOn(matchersA, 'testMatcher') as jest.Mock;

      jestExpect.extend(matchersA, A);
      jestExpect.extend(rawMatchers);
    });

    it('should provide access to matchers within the matchers context', () => {
      const a = new A();
      jestExpect(a).testAccessToRawMatchers();

      jestExpect(spyRaw).toHaveBeenCalledWith(a, 'test');
      jestExpect(spyA).not.toHaveBeenCalled();
    });

    it('should provide access to raw matchers within the matchers context', () => {
      const a = new A();
      jestExpect(a).testAccessToClassMatchers();

      jestExpect(spyA).toHaveBeenCalledWith(a, 'test');
      jestExpect(spyRaw).not.toHaveBeenCalled();
    });

    it('should provide access to raw matchers from expect', () => {
      jestExpect.getMatchers().testMatcher.call({} as any, 1, 'test');

      expect(spyRaw).toHaveBeenCalledWith(1, 'test');
      expect(spyA).not.toHaveBeenCalled();
    });

    it('should provide access to class matchers from expect', () => {
      const a = new A();
      jestExpect.getMatchers(A).testMatcher.call({} as any, a, 'test');

      expect(spyA).toHaveBeenCalledWith(a, 'test');
      expect(spyRaw).not.toHaveBeenCalled();
      expect(jestExpect.getMatchers(A).toHaveFoo).toBeDefined();
      expect(jestExpect.getMatchers(A).toHaveNum).toBeDefined();
      expect(jestExpect.getMatchers(A).toBeTruthy).toBeDefined();
      expect(jestExpect.getMatchers(A).toBe).toBeDefined();
    });
  });

  describe('async class matchers', () => {
    beforeEach(() => {
      jestExpect.extend(matchersA, A);
      jestExpect.extend(matchersB, B);
    });

    it('resolves class matchers on fulfilled promises', async () => {
      const b = new B(42);
      await jestExpect(Promise.resolve(b)).resolves.toHaveNum(42);
      jestExpect(matchersA.toHaveNum).toHaveBeenCalledWith(b, 42);
    });

    it('negates class matchers on fulfilled promises', async () => {
      const b = new B(99);
      await jestExpect(Promise.resolve(b)).resolves.not.toHaveNum(42);
    });

    it('resolves class matchers on rejected promises', async () => {
      const b = new B(7);
      await jestExpect(Promise.reject(b)).rejects.toHaveNum(7);
    });
  });
});
