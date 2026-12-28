import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { flutter } from "./flutter";
import { buildNames } from "../names";
import { parseFields } from "../fields";

function componentFor(pubspec: string): string {
    const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "cliuno-flutter-"));
    try {
        fs.writeFileSync(path.join(cwd, "pubspec.yaml"), pubspec);
        return flutter.commands.component!.files!({
            cwd,
            names: buildNames("Badge"),
            fields: parseFields(undefined),
            force: false,
            dryRun: true,
        })[0]!.content;
    } finally {
        fs.rmSync(cwd, { recursive: true, force: true });
    }
}

test("the Material import follows the project's dependencies", () => {
    assert.match(
        componentFor("dependencies:\n  material_ui: ^1.14.0\n"),
        /^import 'package:material_ui\/material_ui\.dart';/,
    );
    assert.match(
        componentFor("dependencies:\n  dio: ^5.11.1\n"),
        /^import 'package:flutter\/material\.dart';/,
    );
});
