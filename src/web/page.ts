import { BACKENDS, DATABASES, FRONTENDS, PACKAGE_MANAGERS } from "../commands/scaffold-flags";

const escape = (text: string) =>
    text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

const options = (ids: string[], none?: string) =>
    (none ? `<option value="">${none}</option>` : "") +
    ids.map((id) => `<option>${id}</option>`).join("");

/** The whole interface: one form, one log. `token` authorises its requests. */
export function renderPage(token: string, cwd: string, version: string): string {
    return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>CLIuno</title>
<style nonce="${token}">
:root { color-scheme: light dark; font: 16px/1.5 system-ui, sans-serif; }
body { max-width: 44rem; margin: 0 auto; padding: 2rem 1rem; }
h1 { margin: 0; }
form { display: grid; gap: 1rem; grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr)); margin: 1.5rem 0; }
label { display: grid; gap: .25rem; }
label.check { display: flex; align-items: center; gap: .5rem; grid-column: 1 / -1; }
select, button { font: inherit; padding: .5rem; }
.actions { grid-column: 1 / -1; display: flex; gap: .5rem; }
pre { min-height: 12rem; max-height: 28rem; overflow: auto; padding: 1rem; border: 1px solid; white-space: pre-wrap; }
</style>
</head>
<body>
<h1>CLIuno</h1>
<p>Version ${escape(version)}. Projects are created in <code>${escape(cwd)}</code>.</p>
<form id="form">
<label>Backend <select name="backend">${options(Object.keys(BACKENDS), "None")}</select></label>
<label>Frontend <select name="frontend">${options(Object.keys(FRONTENDS), "None")}</select></label>
<label>Database <select name="database">${options(DATABASES)}</select></label>
<label>Package manager <select name="package-manager">${options(PACKAGE_MANAGERS, "Automatic")}</select></label>
<label class="check"><input type="checkbox" name="ci" checked> Keep the GitHub Actions workflows</label>
<div class="actions">
<button type="submit">Create project</button>
<button type="button" id="doctor">Check my tools</button>
</div>
</form>
<p id="status" role="status">Ready.</p>
<pre id="log" tabindex="0" aria-label="Output"></pre>
<script nonce="${token}">
const form = document.getElementById("form");
const log = document.getElementById("log");
const status = document.getElementById("status");
const buttons = document.querySelectorAll("button");
async function run(path, body) {
    buttons.forEach((b) => (b.disabled = true));
    log.textContent = "";
    status.textContent = "Running…";
    let output = "";
    try {
        const res = await fetch(path, {
            method: "POST",
            headers: { "Content-Type": "application/json", "X-CLIuno-Token": "${token}" },
            body: JSON.stringify(body),
        });
        const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
        for (let part; !(part = await reader.read()).done; ) {
            output += part.value;
            log.textContent = output;
            log.scrollTop = log.scrollHeight;
        }
        status.textContent = res.ok && output.trimEnd().endsWith("[exit 0]") ? "Done." : "Failed. See the output below.";
    } catch (error) {
        status.textContent = "Lost the connection to cliuno web.";
    }
    buttons.forEach((b) => (b.disabled = false));
}
form.addEventListener("submit", (event) => {
    event.preventDefault();
    const body = Object.fromEntries([...new FormData(form)].filter(([key, value]) => key !== "ci" && value));
    if (!form.elements.ci.checked) body["no-ci"] = true;
    run("/scaffold", body);
});
document.getElementById("doctor").addEventListener("click", () => run("/doctor", {}));
</script>
</body>
</html>
`;
}
