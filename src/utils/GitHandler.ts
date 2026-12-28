import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import shell from "shelljs";
import chalk from "chalk";
import * as messages from "./messages";
import { links } from "./links";

const installCommand: { [key: string]: string } = {
    npm: "npm i",
    yarn: "yarn",
    pnpm: "pnpm i",
    bun: "bun i",
    deno: "deno install",
};

export function getInstallCmd(packageManager: string): string {
    return installCommand[packageManager] || "npm i";
}

function getBackendCommands(packageManager: string): { [key: string]: string[] } {
    const install = getInstallCmd(packageManager);
    return {
        Fastify: [install],
        ExpressJs: [install],
        NestJs: [install],
        AdonisJs: [install],
        Laravel: ["composer install", install],
        Django: ["uv sync"],
        FastAPI: ["uv sync"],
        Rails: ["bundle install"],
        "Spring Boot": ["./mvnw -q -DskipTests package"], // the template ships the Maven wrapper
        "ASP.NET": [],
        Drogon: [], // builds with CMake/Docker — see the template README
        Axum: ["cargo build"],
    };
}

function runCommands(commands: string[]) {
    commands.forEach((command) => shell.exec(command));
}

/** Clones and installs one template without prompting. Returns the install commands that failed. */
export function installTemplate(
    frameworkName: string,
    packageManager: string,
    keepCi: boolean,
): string[] {
    const install = getInstallCmd(packageManager);
    const commands: { [key: string]: string[] } = {
        ...getBackendCommands(packageManager),
        TallStack: ["composer install", install],
        Flutter: ["flutter pub get"],
    };
    mkdirAndClone(frameworkName);
    const failed = (commands[frameworkName] ?? [install]).filter(
        (command) => shell.exec(command).code !== 0,
    );
    cleaner(keepCi);
    return failed;
}

/** Folder a template is cloned into; spaces ("Spring Boot") would split the shell command. */
export function projectDir(frameworkName: string): string {
    return `${frameworkName.replace(/\s+/g, "-")}_project`;
}

/**
 * Clones a template and moves into it. Throws when that fails, so callers never go on to
 * install into, or run cleaner() on, the directory the user started from.
 */
export function mkdirAndClone(
    frameworkName: string,
    source = links.get(frameworkName),
    cwd = process.cwd(),
) {
    if (!source) throw new Error(`No template is registered for "${frameworkName}"`);
    const target = path.join(cwd, projectDir(frameworkName));
    if (existsSync(target)) throw new Error(`${target} already exists`);

    console.log(chalk.green(`cloning ${frameworkName} from The Repo 🚀`));
    const { status } = spawnSync("git", ["clone", source, target], { stdio: "inherit" });
    if (status !== 0) throw new Error(`Could not clone ${source}`);

    process.chdir(target); // unlike shell.cd, throws when it fails
    console.log(chalk.green("🚀 Installing dependencies"));
}

export function cleaner(keepCi = false) {
    shell.rm("-rf", ".git");
    if (!keepCi) shell.rm("-rf", ".github");
    shell.cd(`..`);
}

export function backendInstaller(frameworkName: string, packageManager: string = "npm") {
    const backendCommands = getBackendCommands(packageManager);
    if (backendCommands[frameworkName]) {
        mkdirAndClone(frameworkName);
        runCommands(backendCommands[frameworkName]);
        cleaner();
    } else {
        console.log(chalk.yellow("You look like you have a backend framework installed already"));
    }
}

export function frontEndInstaller(frameworkName: string, packageManager: string = "npm") {
    mkdirAndClone(frameworkName);
    shell.exec(getInstallCmd(packageManager));
    messages.goodBye();
    cleaner();
}

export function mobileInstaller(frameworkName: string) {
    mkdirAndClone(frameworkName);
    messages.goodBye();
    cleaner();
}
