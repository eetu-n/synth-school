import fs from "node:fs";
import path from "node:path";
import type { Plugin } from "vite";

const VIRTUAL_MODULE_ID = "virtual:curriculum-manifest";
const RESOLVED_VIRTUAL_MODULE_ID = `\0${VIRTUAL_MODULE_ID}`;
const RESOLVE_EXTENSIONS = ["", ".svelte", ".ts", ".js", ".svelte.ts", "/index.ts", "/index.js"] as const;

interface DiscoveredLesson {
    path: string;
    isQuiz: boolean;
}

function stripScriptComments(source: string): string {
    return source.replace(
        /\/\*[\s\S]*?\*\/|(["'])(?:\\[\s\S]|(?!\1)[\s\S])*\1|\/\/[^\n\r]*/g,
        (match, quote) => (quote ? match : " ")
    );
}

function extractSourceForImportScan(filePath: string): string {
    const raw = fs.readFileSync(filePath, "utf-8");
    if (!filePath.endsWith(".svelte")) {
        return stripScriptComments(raw);
    }

    const scripts: string[] = [];
    const scriptRegex = /<script\b[^>]*>([\s\S]*?)<\/script>/gi;
    let match: RegExpExecArray | null;
    while ((match = scriptRegex.exec(raw)) !== null) {
        scripts.push(match[1]);
    }
    return stripScriptComments(scripts.join("\n"));
}

function extractStaticImportSpecifiers(code: string): string[] {
    const specifiers: string[] = [];
    const importRegex =
        /\b(?:import|export)\s+(?!type\b)(?:(?:\*\s+as\s+[a-zA-Z_$][\w$]*|\*|[a-zA-Z_$][\w$]*(?:\s*,\s*(?:\{[^}]*\}|\*\s+as\s+[a-zA-Z_$][\w$]*))?|\{[^}]*\})\s+from\s+)?["']([^"']+)["']/g;

    let match: RegExpExecArray | null;
    while ((match = importRegex.exec(code)) !== null) {
        specifiers.push(match[1]);
    }
    return specifiers;
}

function resolveImportPath(root: string, fromFile: string, specifier: string): string | null {
    let basePath: string;
    if (specifier.startsWith("$lib/")) {
        basePath = path.resolve(root, "src/lib", specifier.slice(5));
    } else if (specifier.startsWith("./") || specifier.startsWith("../")) {
        basePath = path.resolve(path.dirname(fromFile), specifier);
    } else {
        return null;
    }

    for (const ext of RESOLVE_EXTENSIONS) {
        const candidate = `${basePath}${ext}`;
        if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
            return path.resolve(candidate);
        }
    }
    return null;
}

function collectLessonPages(dir: string, pages: string[] = []): string[] {
    if (!fs.existsSync(dir)) return pages;

    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            collectLessonPages(fullPath, pages);
        } else if (entry.isFile() && entry.name === "+page.svelte") {
            pages.push(path.resolve(fullPath));
        }
    }
    return pages;
}

function buildCurriculumManifest(root: string): string {
    const routesRoot = path.resolve(root, "src/routes");
    const lessonsDir = path.resolve(routesRoot, "lessons");
    const quizComponentPath = path.resolve(root, "src/lib/components/quiz/Quiz.svelte");

    const memo = new Map<string, boolean>();
    const visiting = new Set<string>();

    function usesQuizComponent(filePath: string): boolean {
        const normalized = path.resolve(filePath);
        if (normalized === quizComponentPath) return true;
        const cached = memo.get(normalized);
        if (cached !== undefined) return cached;
        if (visiting.has(normalized)) return false;

        visiting.add(normalized);
        let found = false;
        try {
            const code = extractSourceForImportScan(normalized);
            for (const specifier of extractStaticImportSpecifiers(code)) {
                const resolved = resolveImportPath(root, normalized, specifier);
                if (resolved && usesQuizComponent(resolved)) {
                    found = true;
                    break;
                }
            }
        } catch {
            found = false;
        } finally {
            visiting.delete(normalized);
        }

        memo.set(normalized, found);
        return found;
    }

    const lessons: DiscoveredLesson[] = collectLessonPages(lessonsDir)
        .map((filePath) => {
            const rel = path.relative(routesRoot, filePath).split(path.sep).join("/");
            const routePath = `/${rel.replace(/\/?\+page\.svelte$/, "")}`;
            return {
                path: routePath,
                isQuiz: usesQuizComponent(filePath)
            };
        })
        .sort((a, b) => a.path.localeCompare(b.path, undefined, { numeric: true, sensitivity: "base" }));

    const quizPaths = lessons.filter((entry) => entry.isQuiz).map((entry) => entry.path);

    return [
        `export const LESSON_ROUTES = ${JSON.stringify(lessons)};`,
        `export const QUIZ_PATHS = ${JSON.stringify(quizPaths)};`
    ].join("\n");
}

/**
 * Vite plugin exposing `virtual:curriculum-manifest` with sorted lesson routes and build-time discovered quiz routes.
 */
export function curriculumPlugin(): Plugin {
    let root = process.cwd();

    return {
        name: "vite-plugin-curriculum",
        configResolved(config) {
            root = config.root;
        },
        resolveId(id) {
            if (id === VIRTUAL_MODULE_ID) {
                return RESOLVED_VIRTUAL_MODULE_ID;
            }
            return null;
        },
        load(id) {
            if (id === RESOLVED_VIRTUAL_MODULE_ID) {
                return buildCurriculumManifest(root);
            }
            return null;
        },
        configureServer(server) {
            const lessonsDir = path.resolve(root, "src/routes/lessons");
            const quizDir = path.resolve(root, "src/lib/components/quiz");
            server.watcher.add([lessonsDir, quizDir]);

            const invalidateIfRelevant = (changedPath: string) => {
                const resolved = path.resolve(changedPath);
                const isUnderWatched =
                    resolved.startsWith(lessonsDir + path.sep) ||
                    resolved === lessonsDir ||
                    resolved.startsWith(quizDir + path.sep) ||
                    resolved === quizDir;
                if (!isUnderWatched) return;
                if (!resolved.endsWith(".svelte") && !resolved.endsWith(".ts") && !fs.existsSync(resolved)) {
                    // Deletion of a watched file/folder still warrants invalidation
                } else if (
                    fs.existsSync(resolved) &&
                    fs.statSync(resolved).isFile() &&
                    !resolved.endsWith(".svelte") &&
                    !resolved.endsWith(".ts")
                ) {
                    return;
                }

                const mod = server.moduleGraph.getModuleById(RESOLVED_VIRTUAL_MODULE_ID);
                if (mod) {
                    server.moduleGraph.invalidateModule(mod);
                    server.ws.send({ type: "full-reload" });
                }
            };

            server.watcher.on("add", invalidateIfRelevant);
            server.watcher.on("unlink", invalidateIfRelevant);
            server.watcher.on("change", invalidateIfRelevant);
        }
    };
}
