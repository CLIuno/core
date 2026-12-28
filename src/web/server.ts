import { spawn } from "node:child_process";
import http from "node:http";
import { stripVTControlCharacters } from "node:util";
import { planScaffold } from "../commands/scaffold-flags";
import { renderPage } from "./page";

const MAX_BODY = 10_000;

type Flags = Record<string, string | boolean>;

export interface WebOptions {
    cwd: string;
    version: string;
    /** Command that re-runs this CLI, e.g. [node, dist/app.js]. */
    cli: string[];
    /** Per-launch secret; only the link printed in the terminal carries it. */
    token: string;
}

/** Validated flags → argv. Values come from planScaffold's allow-lists, never free text. */
export function toArgv(flags: Flags): string[] {
    planScaffold(flags);
    return Object.entries(flags)
        .filter(([, value]) => value !== false)
        .flatMap(([name, value]) => (value === true ? [`--${name}`] : [`--${name}`, `${value}`]));
}

async function readFlags(req: http.IncomingMessage): Promise<Flags> {
    let body = "";
    for await (const chunk of req) {
        body += chunk;
        if (body.length > MAX_BODY) throw new Error("Request too large");
    }
    const parsed: unknown = JSON.parse(body || "{}");
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed))
        throw new Error("Expected a JSON object");
    return parsed as Flags;
}

/**
 * Local web interface. It can run installs, so it only answers requests addressed to
 * localhost (no DNS rebinding) that carry the per-launch token (no cross-site requests, no other
 * users of this machine).
 */
export function createWebServer(options: WebOptions): http.Server {
    const { token } = options;
    let busy = false;

    const reply = (res: http.ServerResponse, code: number, text: string) => {
        res.writeHead(code, { "Content-Type": "text/plain; charset=utf-8" });
        res.end(text);
    };

    const run = (res: http.ServerResponse, args: string[]) => {
        busy = true;
        const [bin, ...prefix] = options.cli;
        res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
        const child = spawn(bin!, [...prefix, ...args], {
            cwd: options.cwd,
            stdio: ["ignore", "pipe", "pipe"],
        });
        const forward = (text: string) => res.write(stripVTControlCharacters(text));
        // setEncoding keeps characters that straddle two chunks intact.
        child.stdout.setEncoding("utf8").on("data", forward);
        child.stderr.setEncoding("utf8").on("data", forward);
        child.on("error", (error) => res.write(`${error.message}\n`));
        child.on("close", (code) => {
            busy = false;
            res.end(`\n[exit ${code ?? 1}]\n`);
        });
    };

    return http.createServer(async (req, res) => {
        const host = (req.headers.host ?? "").replace(/:\d+$/, "");
        if (host !== "127.0.0.1" && host !== "localhost") return reply(res, 403, "Forbidden");

        const url = new URL(req.url ?? "/", "http://localhost");
        if (req.method === "GET" && url.pathname === "/") {
            if (url.searchParams.get("token") !== token)
                return reply(res, 403, "Open the link that cliuno web printed in the terminal.");
            res.writeHead(200, {
                "Content-Type": "text/html; charset=utf-8",
                "Cache-Control": "no-store",
                "Referrer-Policy": "no-referrer",
                "Content-Security-Policy": `default-src 'none'; connect-src 'self'; script-src 'nonce-${token}'; style-src 'nonce-${token}'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'`,
            });
            return res.end(renderPage(token, options.cwd, options.version));
        }

        const action = req.url === "/scaffold" || req.url === "/doctor" ? req.url : undefined;
        if (req.method !== "POST" || !action) return reply(res, 404, "Not found");
        if (req.headers["x-cliuno-token"] !== token) return reply(res, 403, "Forbidden");

        let args = ["--doctor"];
        try {
            const flags = await readFlags(req);
            if (action === "/scaffold") args = toArgv(flags);
        } catch (error) {
            return reply(res, 400, (error as Error).message);
        }
        if (busy) return reply(res, 409, "Another command is still running");
        run(res, args);
    });
}
