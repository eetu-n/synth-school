import { LESSON_ROUTES, type LessonRouteEntry } from "virtual:curriculum-manifest";
import { normalizeLessonPath } from "$lib/curriculum/lessonNavigation";
import type { ModuleNode } from "$lib/learningPath/types";

export const CURRICULUM_MODULES: ModuleNode[] = [
    {
        id: "oscillators",
        phase: 1,
        title: "Oscillators",
        description: "Learn about the parts of a synthesizer that create the sound",
        href: "/lessons/oscillators/1-intro",
        targets: ["filters"]
    },
    {
        id: "filters",
        phase: 2,
        title: "Filters",
        description: "Learn how to affect the sound created from an oscillator",
        href: "/lessons/filters/1-intro",
        targets: ["envelopes", "lfos"]
    },
    {
        id: "envelopes",
        phase: 3,
        title: "Envelopes",
        description: "A type of automation that ",
        href: "/lessons/envelopes/1-intro",
        targets: ["synthQuiz"]
    },
    {
        id: "lfos",
        phase: 3,
        title: "LFOs",
        description: "TODO",
        href: "/lessons/lfo/1-intro",
        targets: ["synthQuiz"]
    },
    {
        id: "synthQuiz",
        phase: 4,
        title: "Synth Match",
        description: "TODO",
        href: "/lessons/synthQuiz",
        targets: []
    }
];

function getModuleBasePath(href: string): string {
    const normalized = normalizeLessonPath(href);
    const segments = normalized.split("/").filter(Boolean);
    return segments.length >= 3 ? `/${segments[0]}/${segments[1]}` : normalized;
}

const MODULE_LESSONS = new Map<string, readonly LessonRouteEntry[]>(
    CURRICULUM_MODULES.map((mod) => {
        const basePath = getModuleBasePath(mod.href);
        const matches = LESSON_ROUTES.filter(
            (entry) => entry.path === basePath || entry.path.startsWith(`${basePath}/`)
        );
        return [mod.id, matches];
    })
);

/**
 * Returns the ordered lesson and quiz route entries belonging to `moduleId`.
 */
export function getModuleLessons(moduleId: string): readonly LessonRouteEntry[] {
    return MODULE_LESSONS.get(moduleId) ?? [];
}

/**
 * Returns the quiz route paths discovered within `moduleId`.
 */
export function getModuleQuizzes(moduleId: string): readonly string[] {
    return getModuleLessons(moduleId)
        .filter((entry) => entry.isQuiz)
        .map((entry) => entry.path);
}

/**
 * Returns the curriculum module matching `pathname`, if any.
 */
export function findModuleByPath(pathname: string): ModuleNode | undefined {
    const normalized = normalizeLessonPath(pathname);
    return CURRICULUM_MODULES.find((mod) => {
        const basePath = getModuleBasePath(mod.href);
        return normalized === basePath || normalized.startsWith(`${basePath}/`);
    });
}
