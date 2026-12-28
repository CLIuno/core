import { randomBytes } from "node:crypto";
import chalk from "chalk";
import type { ParsedArgv } from "../cli/argv";
import { createWebServer } from "../web/server";

export const WEB_USAGE = `
Usage: cliuno web [--port 4321]     pick a stack in the browser; projects land in this folder
`;

/** Resolves only when the server cannot start or stops. */
export function runWeb(parsed: ParsedArgv, version: string): Promise<number> {
    const value = parsed.flags.port ?? "4321";
    const port = Number(value);
    if (typeof value !== "string" || !/^\d+$/.test(value) || port > 65535) {
        console.error(chalk.red("--port must be a number between 0 and 65535"));
        return Promise.resolve(1);
    }
    const token = randomBytes(24).toString("hex");
    const server = createWebServer({
        token,
        cwd: process.cwd(),
        version,
        cli: [process.execPath, ...process.execArgv, process.argv[1]!],
    });
    return new Promise((resolve) => {
        server.on("error", (error) => {
            console.error(chalk.red(`✘ ${error.message}`));
            resolve(1);
        });
        server.on("close", () => resolve(0));
        server.listen(port, "127.0.0.1", () => {
            const address = server.address();
            const actual = typeof address === "object" && address ? address.port : port;
            console.log(
                chalk.green(`CLIuno is running at http://localhost:${actual}/?token=${token}`),
            );
            console.log(chalk.gray("Press Ctrl+C to stop."));
        });
    });
}
