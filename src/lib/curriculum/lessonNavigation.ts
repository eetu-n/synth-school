import { LESSON_ROUTES } from "virtual:curriculum-manifest";

const lessonPaths = LESSON_ROUTES.map((entry) => entry.path);

/**
 * Strips trailing slashes from a lesson pathname so route lookups match consistently.
 */
export function normalizeLessonPath(pathname: string): string {
    return pathname.replace(/\/+$/, "") || "/";
}

export interface LessonNavigationResult {
    prev: string | null;
    next: string | null;
    isLast: boolean;
}

/**
 * Resolves adjacent sibling lesson routes for `pathname`, unless explicitly overridden by `prev` or `next`.
 * The final lesson in a module resolves `next` to `"/"` with `isLast: true` unless overridden.
 */
export function resolveLessonNavigation(
    pathname: string,
    prev?: string | null,
    next?: string | null
): LessonNavigationResult {
    const currentPath = normalizeLessonPath(pathname);
    const currentFolder = currentPath.substring(0, currentPath.lastIndexOf("/"));
    const siblings =
        currentFolder === "/lessons"
            ? lessonPaths.includes(currentPath)
                ? [currentPath]
                : []
            : lessonPaths.filter((p) => p.substring(0, p.lastIndexOf("/")) === currentFolder);
    const currentIndex = siblings.indexOf(currentPath);
    const isLastInModule = currentIndex !== -1 && currentIndex === siblings.length - 1;
    const defaultNext =
        currentIndex === -1 ? null : isLastInModule ? "/" : siblings[currentIndex + 1];

    return {
        prev: prev !== undefined ? prev : currentIndex > 0 ? siblings[currentIndex - 1] : null,
        next: next !== undefined ? next : defaultNext,
        isLast: next !== undefined ? next === "/" : isLastInModule
    };
}
