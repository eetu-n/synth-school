import { LESSON_ROUTES } from "virtual:curriculum-manifest";

const lessonPaths = LESSON_ROUTES.map((entry) => entry.path);

/**
 * Strips trailing slashes from a lesson pathname so route lookups match consistently.
 */
export function normalizeLessonPath(pathname: string): string {
    return pathname.replace(/\/+$/, "") || "/";
}

/**
 * Resolves adjacent sibling lesson routes for `pathname`, unless explicitly overridden by `prev` or `next`.
 */
export function resolveLessonNavigation(
    pathname: string,
    prev?: string | null,
    next?: string | null
): { prev: string | null; next: string | null } {
    const currentPath = normalizeLessonPath(pathname);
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
