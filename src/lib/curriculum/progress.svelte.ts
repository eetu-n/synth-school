import { browser } from "$app/environment";
import { LESSON_ROUTES, QUIZ_PATHS } from "virtual:curriculum-manifest";
import { CURRICULUM_MODULES, getModuleLessons } from "$lib/curriculum/lessons";
import { normalizeLessonPath } from "$lib/curriculum/lessonNavigation";
import type { PatchMap } from "$lib/modular/types";

const STORAGE_KEY = "synth-school:progress";
const CURRENT_VERSION = 1;

interface StoredProgressV1 {
    version: 1;
    visitedLessons: string[];
    completedQuizzes: string[];
    patches: PatchMap;
}

export interface ModuleProgress {
    visitedLessons: number;
    totalLessons: number;
    completedQuizzes: number;
    totalQuizzes: number;
    completed: boolean;
}

const KNOWN_LESSON_PATHS = new Set(LESSON_ROUTES.map((entry) => entry.path));
const KNOWN_QUIZ_PATHS = new Set(QUIZ_PATHS);
const MODULE_BY_ID = new Map(CURRICULUM_MODULES.map((mod) => [mod.id, mod]));

function sanitizePatches(raw: unknown): PatchMap {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};

    const clean: PatchMap = {};
    const usedOutputs = new Set<string>();

    for (const [targetId, value] of Object.entries(raw)) {
        if (!value || typeof value !== "object") continue;
        const { sourceId, outputIndex } = value as { sourceId?: unknown; outputIndex?: unknown };
        if (typeof sourceId !== "string" || typeof outputIndex !== "number") continue;
        if (!Number.isInteger(outputIndex) || outputIndex < 0) continue;

        const sourceNode = MODULE_BY_ID.get(sourceId);
        if (!sourceNode?.targets?.includes(targetId)) continue;
        if (outputIndex >= sourceNode.targets.length) continue;

        const outputKey = `${sourceId}:${outputIndex}`;
        if (usedOutputs.has(outputKey)) continue;
        usedOutputs.add(outputKey);

        clean[targetId] = { sourceId, outputIndex };
    }

    return clean;
}

class StudentProgressState {
    visitedLessons = $state.raw<ReadonlySet<string>>(new Set());
    completedQuizzes = $state.raw<ReadonlySet<string>>(new Set());
    patches = $state.raw<PatchMap>({});
    private initialized = false;

    completedModuleIds = $derived.by<ReadonlySet<string>>(() => {
        const completed = new Set<string>();
        for (const mod of CURRICULUM_MODULES) {
            if (this.isModuleCompleted(mod.id)) {
                completed.add(mod.id);
            }
        }
        return completed;
    });

    init(): void {
        if (!browser || this.initialized) return;
        this.initialized = true;

        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (!raw) return;

            const parsed = JSON.parse(raw) as Partial<StoredProgressV1>;
            if (parsed.version !== CURRENT_VERSION) return;

            if (Array.isArray(parsed.visitedLessons)) {
                const visited = parsed.visitedLessons
                    .filter((item): item is string => typeof item === "string")
                    .map(normalizeLessonPath)
                    .filter((path) => KNOWN_LESSON_PATHS.has(path));
                this.visitedLessons = new Set(visited);
            }

            if (Array.isArray(parsed.completedQuizzes)) {
                const completed = parsed.completedQuizzes
                    .filter((item): item is string => typeof item === "string")
                    .map(normalizeLessonPath)
                    .filter((path) => KNOWN_QUIZ_PATHS.has(path));
                this.completedQuizzes = new Set(completed);
            }

            this.patches = sanitizePatches(parsed.patches);
        } catch {
            // Ignore malformed storage or access restrictions
        }
    }

    private save(): void {
        if (!browser) return;

        const payload: StoredProgressV1 = {
            version: CURRENT_VERSION,
            visitedLessons: Array.from(this.visitedLessons),
            completedQuizzes: Array.from(this.completedQuizzes),
            patches: this.patches
        };

        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
        } catch {
            // TODO: Check if something should be done here
        }
    }

    markLessonVisited(pathname: string): void {
        if (!browser) return;
        this.init();

        const path = normalizeLessonPath(pathname);
        if (!KNOWN_LESSON_PATHS.has(path) || this.visitedLessons.has(path)) return;

        const next = new Set(this.visitedLessons);
        next.add(path);
        this.visitedLessons = next;
        this.save();
    }

    markQuizCompleted(pathname: string): void {
        if (!browser) return;
        this.init();

        const path = normalizeLessonPath(pathname);
        const alreadyCompleted = this.completedQuizzes.has(path);
        const shouldRecordVisit = KNOWN_LESSON_PATHS.has(path) && !this.visitedLessons.has(path);
        if (alreadyCompleted && !shouldRecordVisit) return;

        if (!alreadyCompleted) {
            const nextQuizzes = new Set(this.completedQuizzes);
            nextQuizzes.add(path);
            this.completedQuizzes = nextQuizzes;
        }

        if (shouldRecordVisit) {
            const nextVisited = new Set(this.visitedLessons);
            nextVisited.add(path);
            this.visitedLessons = nextVisited;
        }

        this.save();
    }

    isLessonVisited(pathname: string): boolean {
        return this.visitedLessons.has(normalizeLessonPath(pathname));
    }

    isQuizCompleted(pathname: string): boolean {
        return this.completedQuizzes.has(normalizeLessonPath(pathname));
    }

    setPatches(nextPatches: PatchMap): void {
        if (!browser) return;
        this.init();

        this.patches = sanitizePatches(nextPatches);
        this.save();
    }

    isModuleCompleted(moduleId: string): boolean {
        const lessons = getModuleLessons(moduleId);
        if (lessons.length === 0) return false;

        return lessons.every(
            (entry) =>
                this.visitedLessons.has(entry.path) &&
                (!entry.isQuiz || this.completedQuizzes.has(entry.path))
        );
    }

    getModuleProgress(moduleId: string): ModuleProgress {
        const lessons = getModuleLessons(moduleId);
        let visitedLessons = 0;
        let totalQuizzes = 0;
        let completedQuizzes = 0;

        for (const entry of lessons) {
            if (this.visitedLessons.has(entry.path)) {
                visitedLessons += 1;
            }
            if (entry.isQuiz) {
                totalQuizzes += 1;
                if (this.completedQuizzes.has(entry.path)) {
                    completedQuizzes += 1;
                }
            }
        }

        const completed =
            lessons.length > 0 &&
            visitedLessons === lessons.length &&
            completedQuizzes === totalQuizzes;

        return {
            visitedLessons,
            totalLessons: lessons.length,
            completedQuizzes,
            totalQuizzes,
            completed
        };
    }

    reset(): void {
        this.visitedLessons = new Set();
        this.completedQuizzes = new Set();
        this.patches = {};
        if (!browser) return;

        try {
            localStorage.removeItem(STORAGE_KEY);
        } catch {
            // TODO: Check if something should be done here
        }
    }
}

export const studentProgress = new StudentProgressState();
