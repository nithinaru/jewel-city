#!/usr/bin/env bash
# the gate. claude can't stop until this passes. don't edit it to make things pass.
set -o pipefail
cd "$(dirname "$0")/.."
fail=0
step() { printf "\n== %s\n" "$1"; }

step "typecheck"; npx tsc --noEmit || fail=1
if ls eslint.config.* .eslintrc* >/dev/null 2>&1; then step "lint"; npx eslint . || fail=1; fi
step "build";     npm run build --silent >/dev/null || { npm run build; fail=1; }
step "browser tests (desktop + mobile, screenshots, video)"
# only test what's done + the one feature being built (first not-passing one).
# later features stay unbuilt, so running their tests would block every stop.
tests=$(node -e '
const f=require("./features.json"); const fs=require("fs");
const out=fs.readdirSync("tests").filter(n=>/^smoke/.test(n)).map(n=>"tests/"+n);
let cur=false;
for (const x of f.features) {
  if (x.passes) { if (x.test) out.push(x.test); }
  else if (!cur) { cur=true; if (x.test) out.push(x.test); }
}
console.log(out.filter(t=>fs.existsSync(t)).join(" "))')
echo "testing: $tests"
npx playwright test $tests --reporter=line || fail=1

# every feature marked passing must have its test file
step "features.json honesty"
node -e '
const f=require("./features.json"); const fs=require("fs"); let bad=0;
for (const x of f.features) { if (x.passes && x.test && !fs.existsSync(x.test)) { console.log("passes but no test:", x.id); bad=1; } }
process.exit(bad)' || fail=1

[ $fail -eq 0 ] && echo -e "\nALL CHECKS PASSED" || echo -e "\nCHECKS FAILED"
exit $fail
