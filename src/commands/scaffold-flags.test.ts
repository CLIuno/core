import { test } from "node:test";
import assert from "node:assert/strict";
import { links } from "../utils/links";
import { BACKENDS, FRONTENDS, planScaffold } from "./scaffold-flags";

const noPnpm = () => false;

test("plans the pair from the issue, backend first", () => {
    const plan = planScaffold({ frontend: "vue", backend: "laravel", database: "sqlite" }, noPnpm);
    assert.deepEqual(plan, {
        templates: ["Laravel", "VueJs"],
        packageManager: "npm",
        keepCi: true,
    });
});

test("one half, --no-ci and an explicit package manager", () => {
    const plan = planScaffold({
        backend: "Express",
        "no-frontend": true,
        "no-ci": true,
        "package-manager": "bun",
    });
    assert.deepEqual(plan, { templates: ["ExpressJs"], packageManager: "bun", keepCi: false });
});

test("prefers pnpm when it is installed", () => {
    assert.equal(planScaffold({ backend: "nest" }, () => true).packageManager, "pnpm");
});

test("every id maps to a template repo", () => {
    for (const name of [...Object.values(FRONTENDS), ...Object.values(BACKENDS)])
        assert.ok(links.has(name), name);
});

test("rejects what it cannot honour", () => {
    const cases: [Record<string, string | boolean>, RegExp][] = [
        [{ frontend: "ember" }, /unknown value "ember"/],
        [{ frontend: true }, /needs a value/],
        [{ backend: "express", database: "mongodb" }, /Choose one of: sqlite/],
        [{ backend: "express", "no-database": true }, /not supported/],
        [{ frontend: "vue", "no-frontend": true }, /conflicts/],
        [{ backend: "express", "no-backend": true }, /conflicts/],
        [{ "no-ci": true }, /Nothing to scaffold/],
        [{ backend: "express", x: true }, /Unknown option: -x/],
    ];
    for (const [flags, message] of cases) assert.throws(() => planScaffold(flags), message);
});

test("--no-* options refuse a value", () => {
    assert.throws(
        () => planScaffold({ backend: "express", "no-ci": "--version" }),
        /--no-ci does not take/,
    );
    assert.equal(planScaffold({ backend: "express", "no-ci": false }, () => true).keepCi, true);
});
