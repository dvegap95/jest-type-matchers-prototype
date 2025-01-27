import jestExpect from '../';
import {resetMatchers} from '../jestMatchersObject';
import type {MatchersObject} from '../types';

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
  override get num() {
    return this._num;
  }
}

const defaultMatchers = jestExpect.getMatchers();

declare module '../types' {
  interface Matchers<R> {
    toHaveFoo: (expected: string) => R;
    toHaveNum: (expected: number) => R;
    toHaveColor: (expected: string) => R;
    toBeMultipleOf: (expected: number) => R;
    toHaveChainMatcher: () => R;
  }
}

const passNum = 1234;
const passColor = 'red';

const matchersA: MatchersObject = {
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

const matchersB: MatchersObject = {
  toHaveFoo: jest.fn((actual: B, expected: string) => {
    return {
      message: () => 'foo2 is not bar2',
      pass: actual.foo2 === expected,
    };
  }),
};

const rawMatchers = {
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
      classMatchers: {},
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
      class D {}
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
      const matchersC: MatchersObject = {
        toHaveNum(actual: C, expected: number) {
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
  });

  it('should use a non-class matcher as a base matcher if no parent has an analog matcher', () => {
    // Given: a custom toBeMultipleOf matcher for C that uses the raw toBeMultipleOf matcher
    const matchersC: MatchersObject = {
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

  // TODO: support use of base matchers in the base matchers (infinite chain and undefined at the end)
  // TODO: linting
});
