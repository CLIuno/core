import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { createWebServer, toArgv } from "./server";

// Stands in for the CLI: echoes the arguments it was given.
const cli = [process.execPath, "-e", "console.log(JSON.stringify(process.argv.slice(1)))", "--"];
const server = createWebServer({ cwd: process.cwd(), version: "0.0.0", cli, token: "secret" });
let port: number;

before(async () => {
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    port = (server.address() as AddressInfo).port;
});
after(() => server.close());

function request(method: string, path: string, headers: http.OutgoingHttpHeaders = {}, body = "") {
    return new Promise<{ status: number; text: string }>((resolve, reject) => {
        const req = http.request({ host: "127.0.0.1", port, method, path, headers }, (res) => {
            let text = "";
            res.on("data", (chunk) => (text += chunk));
            res.on("end", () => resolve({ status: res.statusCode!, text }));
        });
        req.on("error", reject);
        req.end(body);
    });
}
const auth = { "X-CLIuno-Token": "secret" };

test("serves the form", async () => {
    const { status, text } = await request("GET", "/?token=secret");
    assert.equal(status, 200);
    assert.match(text, /<option>laravel<\/option>/);
});

test("refuses other hosts and requests without the token", async () => {
    assert.equal((await request("GET", "/?token=secret", { Host: "evil.example" })).status, 403);
    assert.equal((await request("GET", "/")).status, 403);
    assert.equal((await request("POST", "/scaffold", {}, "{}")).status, 403);
    assert.equal((await request("GET", "/scaffold")).status, 404);
});

test("runs the CLI with the chosen flags", async () => {
    const body = JSON.stringify({ backend: "express", "no-ci": true });
    const { status, text } = await request("POST", "/scaffold", auth, body);
    assert.equal(status, 200);
    assert.match(text, /\["--backend","express","--no-ci"\]/);
    assert.match(text, /\[exit 0\]/);
});

test("rejects anything outside the allow-lists before spawning", async () => {
    for (const body of [
        '{"backend":"express; rm -rf ~"}',
        '{"backend":"express","no-ci":"--version"}',
        '{"exec":"x"}',
        "[]",
        "not json",
    ])
        assert.equal((await request("POST", "/scaffold", auth, body)).status, 400, body);
    assert.throws(() => toArgv({}), /Nothing to scaffold/);
    assert.deepEqual(toArgv({ backend: "express", "no-ci": false }), ["--backend", "express"]);
});
