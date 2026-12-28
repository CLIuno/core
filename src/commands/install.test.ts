import { test } from "node:test";
import assert from "node:assert/strict";
import { detectManager, planInstall, TOOLS } from "./install";

const nothing = { has: () => false, root: false };
const commands = (plan: ReturnType<typeof planInstall>) =>
    plan.steps.map((step) => [step.bin, ...step.args].join(" "));

test("detects apt on linux and winget on windows only", () => {
    assert.equal(
        detectManager("linux", (bin) => bin === "apt-get"),
        "apt",
    );
    assert.equal(
        detectManager("win32", (bin) => bin === "winget"),
        "winget",
    );
    assert.equal(
        detectManager("linux", () => false),
        undefined,
    );
    assert.equal(
        detectManager("darwin", () => true),
        undefined,
    );
});

test("apt batches packages into one unattended install through sudo", () => {
    const plan = planInstall(["docker", "python"], "apt", nothing);
    assert.deepEqual(commands(plan), [
        "sudo env DEBIAN_FRONTEND=noninteractive apt-get update",
        "sudo env DEBIAN_FRONTEND=noninteractive apt-get install -y docker.io python3 python3-venv",
    ]);
});

test("root does not need sudo", () => {
    const plan = planInstall(["git"], "apt", { has: () => false, root: true });
    assert.ok(plan.steps.every((step) => step.bin === "env"));
});

test("vendor scripts run without root and bring curl along when it is missing", () => {
    const plan = planInstall(["rust"], "apt", nothing);
    assert.match(commands(plan)[1]!, /install -y curl ca-certificates$/);
    assert.equal(plan.steps.at(-1)!.bin, "sh");
    const withCurl = planInstall(["rust"], "apt", { has: (bin) => bin === "curl", root: false });
    assert.equal(withCurl.steps.length, 1);
});

test("winget installs silently by exact id", () => {
    const [step] = planInstall(["docker"], "winget", nothing).steps;
    assert.equal(step!.bin, "winget");
    for (const arg of [
        "Docker.DockerDesktop",
        "--exact",
        "--silent",
        "--accept-package-agreements",
    ])
        assert.ok(step!.args.includes(arg), arg);
});

test("skips what is installed, reports what it cannot install, rejects typos", () => {
    const plan = planInstall(["php", "composer"], "winget", {
        has: (bin) => bin === "php",
        root: false,
    });
    assert.deepEqual(plan, { present: ["php"], steps: [], manual: ["composer"] });
    assert.deepEqual(planInstall(["dotnet"], "apt", nothing).manual, ["dotnet"]);
    assert.throws(() => planInstall(["dokcer"], "apt", nothing), /Unknown tool: dokcer/);
});

test("every tool is installable somewhere", () => {
    for (const [name, tool] of Object.entries(TOOLS))
        assert.ok(tool.apt || tool.script || tool.winget, name);
});
