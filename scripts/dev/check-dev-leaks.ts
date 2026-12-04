// Checks that a build has none of the dev server's tools in it: src/game/dev/ is only loaded behind
// import.meta.env.DEV, which a build replaces with false, so its code must not be anywhere in
// dist/. A URL flag can't turn on what isn't there. Run it after a build:
//
//   bun run build && bun run tsx scripts/dev/check-dev-leaks.ts [dist]
//
// Exits 1, naming the file, if any of the dev tools' text or source paths turn up.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

// Text only the dev tools have: their on-screen words, and their source paths (which a source map
// names for every module that went into a chunk)
const MARKERS = [
    "scripts/game/",
    "src/game/dev/",
    "dev-menu-switch",
    "devMode.report()",
    "Flow arrows, collision circles",
];

function files(dir: string): string[] {
    return readdirSync(dir).flatMap((name) => {
        const path = join(dir, name);
        return statSync(path).isDirectory() ? files(path) : [path];
    });
}

const dist = process.argv[2] ?? "dist";
const found: string[] = [];
let scanned = 0;
for (const path of files(dist)) {
    if (!/\.(js|mjs|map|html)$/.test(path)) {
        continue;
    }
    scanned++;
    const text = readFileSync(path, "utf8");
    for (const marker of MARKERS) {
        if (text.includes(marker)) {
            found.push(`${relative(".", path)}: "${marker}"`);
        }
    }
}
if (scanned === 0) {
    console.error(`No built files in ${dist}: run bun run build first.`);
    process.exit(2);
}
if (found.length > 0) {
    console.error("Dev tools got into the build:\n  " + found.join("\n  "));
    process.exit(1);
}
console.log(`No dev tools in ${dist} (${scanned} files checked).`);
