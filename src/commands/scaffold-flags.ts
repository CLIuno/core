import chalk from "chalk";
import shell from "shelljs";
import { installTemplate, projectDir } from "../utils/GitHandler";
import { goodBye } from "../utils/messages";

type Flags = Record<string, string | boolean>;

/** CLI id → template name in utils/links.ts. */
export const FRONTENDS: Record<string, string> = {
    vue: "VueJs",
    nuxt: "NuxtJs",
    react: "ReactJs",
    next: "NextJs",
    angular: "Angular",
    svelte: "Svelte",
    solid: "SolidJs",
    flutter: "Flutter",
    "react-native": "ReactNative",
};

export const BACKENDS: Record<string, string> = {
    express: "ExpressJs",
    nest: "NestJs",
    adonis: "AdonisJs",
    fastify: "Fastify",
    django: "Django",
    fastapi: "FastAPI",
    rails: "Rails",
    laravel: "Laravel",
    tallstack: "TallStack",
    spring: "Spring Boot",
    aspnet: "ASP.NET",
    drogon: "Drogon",
    axum: "Axum",
};

export const DATABASES = ["sqlite"];
export const PACKAGE_MANAGERS = ["npm", "yarn", "pnpm", "bun", "deno"];

const KNOWN = new Set([
    "frontend",
    "backend",
    "database",
    "package-manager",
    "no-frontend",
    "no-backend",
    "no-database",
    "no-ci",
]);

export const SCAFFOLD_USAGE = `
Usage: cliuno -f <frontend> -b <backend> [options]     scaffold without prompts

  -f, --frontend <id>          ${Object.keys(FRONTENDS).join(", ")}
  -b, --backend <id>           ${Object.keys(BACKENDS).join(", ")}
  -d, --database <id>          ${DATABASES.join(", ")} (the default)
  -p, --package-manager <id>   ${PACKAGE_MANAGERS.join(", ")} (default: pnpm if installed, else npm)
  --no-frontend, --no-backend  leave that half out (same as omitting its flag)
  --no-ci                      drop the template's .github folder

Example:
  cliuno -f vue -b laravel -d sqlite
`;

export interface ScaffoldPlan {
    /** Template names, backend first. */
    templates: string[];
    packageManager: string;
    keepCi: boolean;
}

function pick(flags: Flags, name: string, ids: string[]): string | undefined {
    const value = flags[name];
    if (value === undefined) return undefined;
    if (typeof value !== "string" || !ids.includes(value.toLowerCase())) {
        const got = typeof value === "string" ? `unknown value "${value}"` : "needs a value";
        throw new Error(`--${name}: ${got}. Choose one of: ${ids.join(", ")}`);
    }
    return value.toLowerCase();
}

/** Turns flags into a plan; throws with a usable message on anything it does not understand. */
export function planScaffold(flags: Flags, hasPnpm = () => !!shell.which("pnpm")): ScaffoldPlan {
    const unknown = Object.keys(flags).filter((name) => !KNOWN.has(name));
    if (unknown.length > 0) {
        const shown = unknown.map((name) => (name.length === 1 ? `-${name}` : `--${name}`));
        throw new Error(`Unknown option: ${shown.join(", ")}`);
    }
    for (const [name, value] of Object.entries(flags)) {
        if (name.startsWith("no-") && typeof value !== "boolean")
            throw new Error(`--${name} does not take a value`);
    }
    if (flags["no-database"]) {
        throw new Error(
            "--no-database is not supported: every backend template needs its SQLite database",
        );
    }

    const frontend = pick(flags, "frontend", Object.keys(FRONTENDS));
    const backend = pick(flags, "backend", Object.keys(BACKENDS));
    pick(flags, "database", DATABASES);
    if (frontend && flags["no-frontend"])
        throw new Error("--frontend conflicts with --no-frontend");
    if (backend && flags["no-backend"]) throw new Error("--backend conflicts with --no-backend");
    if (!frontend && !backend)
        throw new Error("Nothing to scaffold: pass --frontend, --backend or both");

    return {
        templates: [backend && BACKENDS[backend], frontend && FRONTENDS[frontend]].filter(
            (name): name is string => !!name,
        ),
        packageManager:
            pick(flags, "package-manager", PACKAGE_MANAGERS) ?? (hasPnpm() ? "pnpm" : "npm"),
        keepCi: !flags["no-ci"],
    };
}

export function runScaffoldFlags(flags: Flags): number {
    let plan: ScaffoldPlan;
    try {
        plan = planScaffold(flags);
    } catch (error) {
        console.error(chalk.red(`✘ ${(error as Error).message}`));
        console.error(chalk.gray("Run cliuno --help for the options."));
        return 1;
    }

    const failures: string[] = [];
    for (const template of plan.templates) {
        try {
            for (const command of installTemplate(template, plan.packageManager, plan.keepCi))
                failures.push(`${projectDir(template)}: "${command}" failed`);
        } catch (error) {
            failures.push((error as Error).message);
        }
    }
    if (failures.length > 0) {
        for (const failure of failures) console.error(chalk.red(`✘ ${failure}`));
        return 1;
    }
    goodBye();
    return 0;
}
