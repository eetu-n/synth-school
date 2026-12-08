const lessonModules = import.meta.glob("/src/routes/lessons/**/+page.svelte");
const lessonPaths = Object.keys(lessonModules)
    .map((p) => p.replace("/src/routes", "").replace("/+page.svelte", ""))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" }));

/**
 * Resolves adjacent sibling lesson routes for `pathname`, unless explicitly overridden by `prev` or `next`.
 */
export function resolveLessonNavigation(
    pathname: string,
    prev?: string | null,
    next?: string | null
): { prev: string | null; next: string | null } {
    const currentPath = pathname.replace(/\/$/, "");
    const currentFolder = currentPath.substring(0, currentPath.lastIndexOf("/"));
    const siblings = lessonPaths.filter(
        (p) => p.substring(0, p.lastIndexOf("/")) === currentFolder
    );
    const currentIndex = siblings.indexOf(currentPath);

    return {
        prev: prev !== undefined ? prev : currentIndex > 0 ? siblings[currentIndex - 1] : null,
        next:
            next !== undefined
                ? next
                : currentIndex !== -1 && currentIndex < siblings.length - 1
                  ? siblings[currentIndex + 1]
                  : null
    };
}
