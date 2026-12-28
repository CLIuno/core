import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { mkdirAndClone, projectDir } from "./GitHandler";

const start = process.cwd();
let dir: string;

beforeEach(() => {
    dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "cliuno-clone-")));
    process.chdir(dir);
});
afterEach(() => {
    process.chdir(start);
    fs.rmSync(dir, { recursive: true, force: true });
});

test("project folders never contain spaces", () => {
    assert.equal(projectDir("Spring Boot"), "Spring-Boot_project");
    assert.equal(projectDir("ASP.NET"), "ASP.NET_project");
});

test("a failed clone throws and stays in the starting directory", () => {
    assert.throws(() => mkdirAndClone("Django", path.join(dir, "missing")), /Could not clone/);
    assert.equal(process.cwd(), dir);
});

test("an existing project folder is refused, not reused", () => {
    fs.mkdirSync(path.join(dir, "Django_project", ".git"), { recursive: true });
    assert.throws(() => mkdirAndClone("Django", dir), /already exists/);
    assert.ok(fs.existsSync(path.join(dir, "Django_project", ".git")));
    assert.equal(process.cwd(), dir);
});

test("clones a framework whose name has a space", () => {
    const repo = path.join(dir, "template");
    execFileSync("git", ["init", "-q", repo]);
    mkdirAndClone("Spring Boot", repo);
    assert.equal(process.cwd(), path.join(dir, "Spring-Boot_project"));
});
