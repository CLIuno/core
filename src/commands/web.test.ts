import { test } from "node:test";
import assert from "node:assert/strict";
import { parseArgv } from "../cli/argv";
import { runWeb } from "./web";

test("refuses a missing, empty or invalid port", async () => {
    for (const args of [["--port"], ["--port="], ["--port", "abc"], ["--port", "70000"]])
        assert.equal(await runWeb(parseArgv(["web", ...args]), "0.0.0"), 1, args.join(" "));
});
