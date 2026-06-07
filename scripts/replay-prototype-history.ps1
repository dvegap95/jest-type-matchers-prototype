# Replays prototype work as a logical commit progression on top of the Jest branch point.
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot\..

$Base = "4c3091b4204d703f4ebe343b8ac9d8a28ac4388e"
$First = "6fd8761"
$Final = "prototype-final"

function Commit($Message) {
    git add -A
    git commit -m $Message
}

git checkout main
git reset --hard $Base

# 1 — registry + extend(Class), name-keyed (original prototype approach)
git checkout $First -- packages/expect/src/jestMatchersObject.ts
# downgrade WeakMap -> class.name registry for historical accuracy
$jm = Get-Content packages/expect/src/jestMatchersObject.ts -Raw
$jm = $jm -replace 'ClassMatchersRegistry', 'ClassMatchersRegistryName'
$jm = $jm -replace 'classMatchers: new WeakMap<ClassConstructor, MatchersObject>\(\)', 'classMatchers: Object.create(null) as ClassMatchersRegistryName'
$jm = $jm -replace 'const registry = getClassMatchers\(\);\s+const existing = registry\.get\(classConstructor\) \?\? Object\.create\(null\);\s+Object\.assign\(existing, matchers\);\s+registry\.set\(classConstructor, existing\);', @'
  const className = classConstructor.name;
  const registry = getClassMatchers();
  if (!registry[className]) {
    registry[className] = {
      classConstructor,
      matchers: Object.create(null),
    };
  }
  Object.assign(registry[className].matchers, matchers);
'@
Set-Content packages/expect/src/jestMatchersObject.ts $jm -NoNewline

# minimal types + extend wiring
git show ${Base}:packages/expect/src/types.ts | Set-Content packages/expect/src/types.ts
git show ${Base}:packages/expect/src/index.ts | Set-Content packages/expect/src/index.ts

$typesPatch = @'

export type ClassConstructor<T = any> = new (...args: Array<any>) => T;

export type ClassMatchersRegistryName = {
  [className: string]: {
    classConstructor: ClassConstructor;
    matchers: MatchersObject;
  };
};

export type FallbackMatchers = {
  [name: string]: Array<RawMatcherFn>;
};
'@

$types = Get-Content packages/expect/src/types.ts -Raw
$types = $types -replace 'export type MatchersObject = \{', ($typesPatch + "`nexport type MatchersObject = {")
$types = $types -replace 'extend\(matchers: MatchersObject\): void;', 'extend(matchers: MatchersObject, classConstructor?: ClassConstructor): void;'
Set-Content packages/expect/src/types.ts $types

$index = Get-Content packages/expect/src/index.ts -Raw
$index = $index -replace 'expect\.extend = \(matchers: MatchersObject\) =>\s+setMatchers\(matchers, false, expect\);', 'expect.extend = (matchers, classConstructor) => setMatchers(matchers, false, expect, classConstructor);'
Set-Content packages/expect/src/index.ts $index

# fix jestMatchersObject import type name
$jm2 = Get-Content packages/expect/src/jestMatchersObject.ts -Raw
$jm2 = $jm2 -replace 'ClassMatchersRegistry', 'ClassMatchersRegistryName'
Set-Content packages/expect/src/jestMatchersObject.ts $jm2

Commit "feat(expect): add class-scoped matcher registry and extend(Class) API"

# 2 — hierarchy resolution (name-keyed)
git checkout $First -- packages/expect/src/matcherResolvers.ts
$res = Get-Content packages/expect/src/matcherResolvers.ts -Raw
$res = $res -replace 'const classMatchers = allClassMatchers\.get\(currentClass\);\s+if \(classMatchers\?\.\[name\]\) \{\s+yield classMatchers\[name\]!;\s+\}', @'
    const entry = allClassMatchers[currentClass.name];
    if (entry?.matchers[name]) {
      yield entry.matchers[name]!;
    }
'@
Set-Content packages/expect/src/matcherResolvers.ts $res
Commit "feat(expect): resolve matchers through the class prototype chain"

# 3 — proxy dispatch + matcher context (first integrated expect)
git checkout $First -- packages/expect/src/index.ts packages/expect/src/types.ts packages/expect/src/typeUtils.ts packages/jest-expect/src/index.ts
Commit "feat(expect): dispatch assertions via proxy and expose matcher context"

# 4 — initial tests
git checkout $First -- packages/expect/src/__tests__/classMatchers.test.ts
Commit "test(expect): add class-scoped matcher regression tests"

# 5 — prototype documentation
git checkout $Final -- README.md docs/JEST_UPSTREAM_README.md docs/PROTOTYPE.md
Commit "docs: document type-based matchers prototype and upstream relationship"

# 6 — WeakMap registry (minification-safe)
git checkout $Final -- packages/expect/src/jestMatchersObject.ts
# restore ClassMatchersRegistry type name in types if needed
$typesFinal = git show "${Final}:packages/expect/src/types.ts"
$typesFinal | Set-Content packages/expect/src/types.ts
$resFinal = git show "${Final}:packages/expect/src/matcherResolvers.ts"
$resFinal | Set-Content packages/expect/src/matcherResolvers.ts
Commit "refactor(expect): key class matchers by constructor via WeakMap"

# 7 — ExpectPath proxy + promise settlement fix
git checkout $Final -- packages/expect/src/index.ts packages/expect/src/matcherResolvers.ts
Commit "refactor(expect): use structured ExpectPath for modifier chains"

# 8 — call-site typing + expanded tests + snapshots
git checkout $Final -- packages/expect/src/types.ts packages/expect/src/__tests__/classMatchers.test.ts packages/expect/src/__tests__/__snapshots__
Commit "feat(expect): add ExpectationFor typing and broaden class matcher coverage"

Write-Output "Replay complete. Log:"
git log --oneline -12
