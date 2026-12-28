#!/usr/bin/env node
"use strict";

import { parseArgv } from "./cli/argv";
import { runDoctor } from "./utils/doctor";
import { banner, runScaffold } from "./commands/scaffold";
import { runScaffoldFlags, SCAFFOLD_USAGE } from "./commands/scaffold-flags";
import { runMake, MAKE_USAGE } from "./commands/make";
import { runSkills, SKILLS_USAGE } from "./commands/skills";
import { runWeb, WEB_USAGE } from "./commands/web";
import { runInstall, INSTALL_USAGE } from "./commands/install";
import { version } from "../package.json";

const HELP = `
Usage: cliuno [command] [options]

Commands:
  (none)                      interactive scaffolder: pick a backend / frontend / mobile template
  make                        list the generators available in the current project
  make:<kind> <Name>          generate a resource, controller, model, … in the current project
  skills status|install       check / install the CLIuno Claude skills (.claude/skills/)

  web [--port 4321]           the scaffolder as a local web page
  install [tool…]             install missing prerequisites (docker, php, rust, …)

Options:
  --help, -h       Show this help message
  --version, -v    Show the current version
  --doctor         Run system diagnostics
${SCAFFOLD_USAGE}${MAKE_USAGE}${SKILLS_USAGE}${INSTALL_USAGE}${WEB_USAGE}`;

const parsed = parseArgv(process.argv.slice(2));

switch (parsed.command) {
    case "help":
        console.log(HELP);
        process.exit(0);
        break;
    case "version":
        console.log(version);
        process.exit(0);
        break;
    case "doctor":
        banner(version);
        runDoctor();
        break;
    case "make":
        process.exit(await runMake(parsed));
        break;
    case "skills":
        process.exit(await runSkills(parsed));
        break;
    case "web":
        process.exit(await runWeb(parsed, version));
        break;
    case "install":
        process.exit(await runInstall(parsed));
        break;
    default:
        banner(version);
        process.exit(
            Object.keys(parsed.flags).length > 0
                ? runScaffoldFlags(parsed.flags)
                : await runScaffold(),
        );
}
