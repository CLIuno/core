import { spawnSync } from "node:child_process";
import chalk from "chalk";
import shell from "shelljs";
import { confirm } from "@inquirer/prompts";
import type { ParsedArgv } from "../cli/argv";

export type Manager = "apt" | "winget";

interface Tool {
    /** Binaries that prove the tool is already there; any one is enough. */
    bins: string[];
    /** Debian/Ubuntu packages. */
    apt?: string[];
    /** Vendor installer, for tools whose distro package is missing or too old. Runs without root. */
    script?: string;
    /** winget package id. */
    winget?: string;
    /** Where to go when the platform has no unattended install. */
    url: string;
}

export const TOOLS: Record<string, Tool> = {
    git: { bins: ["git"], apt: ["git"], winget: "Git.Git", url: "https://git-scm.com/downloads" },
    docker: {
        bins: ["docker"],
        apt: ["docker.io"],
        winget: "Docker.DockerDesktop",
        url: "https://docs.docker.com/get-docker/",
    },
    python: {
        bins: ["python3", "python"],
        apt: ["python3", "python3-venv"],
        winget: "Python.Python.3.13",
        url: "https://www.python.org/downloads/",
    },
    uv: {
        bins: ["uv"],
        script: "curl -LsSf https://astral.sh/uv/install.sh | sh",
        winget: "astral-sh.uv",
        url: "https://docs.astral.sh/uv/getting-started/installation/",
    },
    php: {
        bins: ["php"],
        apt: ["php-cli", "php-curl", "php-mbstring", "php-sqlite3", "php-xml", "php-zip", "unzip"],
        winget: "PHP.PHP.8.4",
        url: "https://www.php.net/downloads",
    },
    composer: {
        bins: ["composer"],
        apt: ["composer"],
        url: "https://getcomposer.org/download/",
    },
    rust: {
        bins: ["cargo"],
        script: "curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y",
        winget: "Rustlang.Rustup",
        url: "https://rustup.rs",
    },
    ruby: {
        bins: ["ruby"],
        apt: ["ruby-full", "build-essential", "libyaml-dev"],
        winget: "RubyInstallerTeam.RubyWithDevKit.3.4",
        url: "https://www.ruby-lang.org/en/downloads/",
    },
    java: {
        bins: ["java"],
        apt: ["default-jdk"],
        winget: "Microsoft.OpenJDK.21",
        url: "https://adoptium.net",
    },
    dotnet: {
        bins: ["dotnet"],
        winget: "Microsoft.DotNet.SDK.10",
        url: "https://learn.microsoft.com/dotnet/core/install/linux",
    },
};

export const INSTALL_USAGE = `
Usage: cliuno install [tool…] [options]     install missing prerequisites (Debian/Ubuntu, Windows)

Tools:   ${Object.keys(TOOLS).join(", ")}
Options:
  --yes, -y    do not ask for confirmation
  --dry-run    print the commands, run nothing

Examples:
  cliuno install                    show which tools are missing
  cliuno install docker php rust
`;

export interface Step {
    tools: string[];
    bin: string;
    args: string[];
}

export interface InstallPlan {
    present: string[];
    steps: Step[];
    /** Tools this platform cannot install unattended. */
    manual: string[];
}

export function detectManager(
    platform: NodeJS.Platform = process.platform,
    has = (bin: string) => !!shell.which(bin),
): Manager | undefined {
    if (platform === "win32" && has("winget")) return "winget";
    if (platform === "linux" && has("apt-get")) return "apt";
    return undefined;
}

export function planInstall(
    names: string[],
    manager: Manager,
    env: { has: (bin: string) => boolean; root: boolean },
): InstallPlan {
    const unknown = names.filter((name) => !(name in TOOLS));
    if (unknown.length > 0)
        throw new Error(
            `Unknown tool: ${unknown.join(", ")}. Choose from: ${Object.keys(TOOLS).join(", ")}`,
        );

    const wanted = [...new Set(names)];
    const present = wanted.filter((name) => TOOLS[name]!.bins.some(env.has));
    const missing = wanted.filter((name) => !present.includes(name));
    const manual: string[] = [];
    const steps: Step[] = [];

    if (manager === "winget") {
        for (const name of missing) {
            const id = TOOLS[name]!.winget;
            if (!id) {
                manual.push(name);
                continue;
            }
            steps.push({
                tools: [name],
                bin: "winget",
                args: [
                    "install",
                    "--id",
                    id,
                    "--exact",
                    "--silent",
                    "--disable-interactivity",
                    "--accept-package-agreements",
                    "--accept-source-agreements",
                ],
            });
        }
        return { present, steps, manual };
    }

    const viaApt = missing.filter((name) => TOOLS[name]!.apt);
    const viaScript = missing.filter((name) => TOOLS[name]!.script);
    manual.push(...missing.filter((name) => !viaApt.includes(name) && !viaScript.includes(name)));

    const packages = viaApt.flatMap((name) => TOOLS[name]!.apt!);
    if (viaScript.length > 0 && !env.has("curl")) packages.push("curl", "ca-certificates");
    if (packages.length > 0) {
        const asRoot = (args: string[]): Step =>
            env.root
                ? { tools: viaApt, bin: "env", args }
                : { tools: viaApt, bin: "sudo", args: ["env", ...args] };
        const apt = ["DEBIAN_FRONTEND=noninteractive", "apt-get"];
        steps.push(asRoot([...apt, "update"]));
        steps.push(asRoot([...apt, "install", "-y", ...packages]));
    }
    for (const name of viaScript)
        steps.push({ tools: [name], bin: "sh", args: ["-c", TOOLS[name]!.script!] });
    return { present, steps, manual };
}

const show = (step: Step) =>
    step.bin === "sh" ? step.args[1]! : [step.bin, ...step.args].join(" ");

function listTools(has: (bin: string) => boolean): number {
    for (const [name, tool] of Object.entries(TOOLS))
        console.log(tool.bins.some(has) ? chalk.green(`  ✔ ${name}`) : chalk.red(`  ✘ ${name}`));
    console.log(INSTALL_USAGE);
    return 0;
}

export async function runInstall(parsed: ParsedArgv): Promise<number> {
    const has = (bin: string) => !!shell.which(bin);
    if (parsed.positional.length === 0) return listTools(has);

    const manager = detectManager();
    if (!manager) {
        console.error(chalk.red("cliuno install needs apt (Debian, Ubuntu) or winget (Windows)."));
        return 1;
    }

    let plan: InstallPlan;
    try {
        plan = planInstall(parsed.positional, manager, { has, root: process.getuid?.() === 0 });
    } catch (error) {
        console.error(chalk.red((error as Error).message));
        return 1;
    }

    for (const name of plan.present) console.log(chalk.green(`  ✔ ${name} is already installed`));
    for (const name of plan.manual)
        console.log(chalk.yellow(`  ! ${name} needs a manual install: ${TOOLS[name]!.url}`));
    const leftover = plan.manual.length > 0 ? 1 : 0;
    if (plan.steps.length === 0) return leftover;

    console.log("\nThis will run:");
    for (const step of plan.steps) console.log(chalk.yellow(`  $ ${show(step)}`));
    if (parsed.flags["dry-run"]) return leftover;

    if (!parsed.flags.yes && !parsed.flags.y) {
        if (!process.stdin.isTTY) {
            console.error(chalk.red("Pass --yes to install without a prompt."));
            return 1;
        }
        const ok = await confirm({ message: "Continue?", default: false }).catch(() => false);
        if (!ok) return 1;
    }

    for (const step of plan.steps) {
        const { status } = spawnSync(step.bin, step.args, { stdio: "inherit" });
        if (status !== 0) {
            console.error(chalk.red(`✘ failed: ${show(step)}`));
            return 1;
        }
    }
    console.log(chalk.green("\nDone. Open a new terminal so PATH changes take effect."));
    if (manager === "apt" && plan.steps.some((step) => step.tools.includes("docker")))
        console.log(
            chalk.gray(
                'To use docker without sudo: sudo usermod -aG docker "$USER", then log in again.',
            ),
        );
    return leftover;
}
