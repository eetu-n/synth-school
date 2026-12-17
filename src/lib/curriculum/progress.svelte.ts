import { browser } from "$app/environment";
import { LESSON_ROUTES, QUIZ_PATHS } from "virtual:curriculum-manifest";
import { CURRICULUM_MODULES, findModuleByPath, getModuleLessons } from "$lib/curriculum/lessons";
import { normalizeLessonPath } from "$lib/curriculum/lessonNavigation";
import type { PatchMap } from "$lib/learningPath/types";

const STORAGE_KEY = "synth-school:progress";
const CURRENT_VERSION = 1;

interface StoredProgressV1 {
    version: 1;
    visitedLessons: string[];
    completedQuizzes: string[];
    patches: PatchMap;
    lastCompletedModuleId?: string | null;
}

export interface PendingModuleReveal {
    fromModuleId: string | null;
    toModuleId: string;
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
    lastCompletedModuleId = $state<string | null>(null);
    private pendingReveal: PendingModuleReveal | null = null;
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

            if (
                typeof parsed.lastCompletedModuleId === "string" &&
                MODULE_BY_ID.has(parsed.lastCompletedModuleId) &&
                this.isModuleCompleted(parsed.lastCompletedModuleId)
            ) {
                this.lastCompletedModuleId = parsed.lastCompletedModuleId;
            } else {
                this.lastCompletedModuleId = null;
            }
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
            patches: this.patches,
            lastCompletedModuleId: this.lastCompletedModuleId
        };

        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
        } catch {
            // TODO: Check if something should be done here
        }
    }

    private getFocusCompletedModuleId(): string | null {
        if (this.lastCompletedModuleId && this.isModuleCompleted(this.lastCompletedModuleId)) {
            return this.lastCompletedModuleId;
        }
        let bestId: string | null = null;
        let bestPhase = -Infinity;
        for (const mod of CURRICULUM_MODULES) {
            if (this.isModuleCompleted(mod.id) && mod.phase >= bestPhase) {
                bestPhase = mod.phase;
                bestId = mod.id;
            }
        }
        return bestId;
    }

    private recordCompletionTransition(
        moduleId: string | undefined,
        wasCompleted: boolean,
        prevAnchor: string | null
    ): void {
        if (!moduleId || wasCompleted || !this.isModuleCompleted(moduleId)) return;
        const fromModuleId = this.pendingReveal ? this.pendingReveal.fromModuleId : prevAnchor;
        this.lastCompletedModuleId = moduleId;
        this.pendingReveal = { fromModuleId, toModuleId: moduleId };
    }

    markLessonVisited(pathname: string): void {
        if (!browser) return;
        this.init();

        const path = normalizeLessonPath(pathname);
        if (!KNOWN_LESSON_PATHS.has(path) || this.visitedLessons.has(path)) return;

        const mod = findModuleByPath(path);
        const wasCompleted = mod ? this.isModuleCompleted(mod.id) : false;
        const prevAnchor = this.getFocusCompletedModuleId();

        const next = new Set(this.visitedLessons);
        next.add(path);
        this.visitedLessons = next;
        this.recordCompletionTransition(mod?.id, wasCompleted, prevAnchor);
        this.save();
    }

    markQuizCompleted(pathname: string): void {
        if (!browser) return;
        this.init();

        const path = normalizeLessonPath(pathname);
        const alreadyCompleted = this.completedQuizzes.has(path);
        const shouldRecordVisit = KNOWN_LESSON_PATHS.has(path) && !this.visitedLessons.has(path);
        if (alreadyCompleted && !shouldRecordVisit) return;

        const mod = findModuleByPath(path);
        const wasCompleted = mod ? this.isModuleCompleted(mod.id) : false;
        const prevAnchor = this.getFocusCompletedModuleId();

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

        this.recordCompletionTransition(mod?.id, wasCompleted, prevAnchor);
        this.save();
    }

    consumePendingReveal(): PendingModuleReveal | null {
        const reveal = this.pendingReveal;
        this.pendingReveal = null;
        return reveal;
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
        this.lastCompletedModuleId = null;
        this.pendingReveal = null;
        if (!browser) return;

        try {
            localStorage.removeItem(STORAGE_KEY);
        } catch {
            // TODO: Check if something should be done here
        }
    }
}

export const studentProgress = new StudentProgressState();
