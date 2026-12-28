export interface ParsedArgv {
    command: "scaffold" | "make" | "skills" | "install" | "web" | "doctor" | "help" | "version";
    kind?: string;
    name?: string;
    sub?: string;
    flags: Record<string, string | boolean>;
    positional: string[];
}

/** Flags that take a value; every other flag is boolean so it can never swallow the resource name. */
const VALUE_FLAGS = new Set(["fields"]);

/** Short and long scaffolding flags that take a value → canonical name. */
const SCAFFOLD_VALUE_FLAGS: Record<string, string> = {
    f: "frontend",
    frontend: "frontend",
    b: "backend",
    backend: "backend",
    d: "database",
    database: "database",
    p: "package-manager",
    "package-manager": "package-manager",
};

function flagName(raw: string): string {
    return raw.replace(/^--?/, "");
}

export function parseArgv(argv: string[]): ParsedArgv {
    const flags: Record<string, string | boolean> = {};
    const positional: string[] = [];
    // `-f`, `-b`… only mean something to the scaffolder; sub-commands keep them boolean.
    const scaffolding = !argv.some((arg) => /^(make(:.*)?|skills|install|web)$/.test(arg));
    const canonical = (name: string) => (scaffolding && SCAFFOLD_VALUE_FLAGS[name]) || name;
    const takesValue = (name: string) =>
        VALUE_FLAGS.has(name) ||
        (scaffolding && name in SCAFFOLD_VALUE_FLAGS) ||
        (argv[0] === "web" && name === "port");

    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i] as string;
        if (!arg.startsWith("-")) {
            positional.push(arg);
            continue;
        }
        const eq = arg.indexOf("=");
        if (eq !== -1) {
            flags[canonical(flagName(arg.slice(0, eq)))] = arg.slice(eq + 1);
            continue;
        }
        const name = flagName(arg);
        const next = argv[i + 1];
        if (!takesValue(name) || next === undefined || next.startsWith("-")) {
            flags[canonical(name)] = true;
        } else {
            flags[canonical(name)] = next;
            i++;
        }
    }

    const first = positional[0];
    if (flags.help || flags.h) return { command: "help", flags, positional };
    if (flags.version || flags.v) return { command: "version", flags, positional };
    if (flags.doctor) return { command: "doctor", flags, positional };

    if (first === "make" || first?.startsWith("make:")) {
        const kind = first === "make" ? undefined : first.slice("make:".length);
        return {
            command: "make",
            kind,
            name: positional[1],
            flags,
            positional: positional.slice(2),
        };
    }
    if (first === "skills") {
        return { command: "skills", sub: positional[1], flags, positional: positional.slice(2) };
    }
    if (first === "web") return { command: "web", flags, positional: positional.slice(1) };
    if (first === "install") {
        return { command: "install", flags, positional: positional.slice(1) };
    }
    return { command: "scaffold", flags, positional };
}

export function flagString(
    flags: Record<string, string | boolean>,
    name: string,
): string | undefined {
    const value = flags[name];
    return typeof value === "string" ? value : undefined;
}

export function flagBool(flags: Record<string, string | boolean>, name: string): boolean {
    return flags[name] === true || flags[name] === "true";
}
