import type {
    MatchEvaluation,
    ParameterMatchResult,
    ParameterSpec
} from "$lib/quiz/types";

/**
 * Returns a new Fisher-Yates shuffled copy of `items`.
 */
export function shuffleItems<T>(items: readonly T[]): T[] {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
}

/**
 * Maps a zero-based option index to `"A"`..`"Z"`, falling back to 1-based numbers past 25.
 */
export function optionLabel(index: number): string {
    if (index >= 0 && index < 26) {
        return String.fromCharCode(65 + index);
    }
    return String(index + 1);
}

/**
 * Samples a stepped random number clamped within `[min, max]`.
 */
export function randomBetween(min: number, max: number, step = 1): number {
    const val = Math.random() * (max - min) + min;
    const stepped = step > 0 ? Math.round(val / step) * step : val;
    return Math.min(max, Math.max(min, stepped));
}

function numericDirection(actual: number, target: number): "low" | "high" | "mismatch" {
    if (!Number.isFinite(actual) || !Number.isFinite(target)) return "mismatch";
    if (actual < target) return "low";
    if (actual > target) return "high";
    return "mismatch";
}

function formatParameterValue<T>(spec: ParameterSpec<T>, value: T): string {
    if (spec.format) {
        return spec.format(value);
    }
    if (typeof value === "number") {
        if (!Number.isFinite(value)) return String(value);
        return Number(value.toFixed(2)).toString();
    }
    return String(value ?? "");
}

/**
 * Evaluates a single actual parameter value against its `ParameterSpec` tolerance rule.
 */
export function matchParameter<T>(spec: ParameterSpec<T>, actual: T): ParameterMatchResult {
    const label = spec.label ?? spec.key;
    const targetDisplay = formatParameterValue(spec, spec.target);
    const actualDisplay = formatParameterValue(spec, actual);

    if (spec.match) {
        const passed = spec.match(actual, spec.target);
        if (passed) {
            return { key: spec.key, label, passed: true, direction: "match", targetDisplay, actualDisplay };
        }
        const direction =
            typeof actual === "number" && typeof spec.target === "number"
                ? numericDirection(actual, spec.target)
                : "mismatch";
        return { key: spec.key, label, passed: false, direction, targetDisplay, actualDisplay };
    }

    if (typeof actual === "number" && typeof spec.target === "number") {
        if (!Number.isFinite(actual) || !Number.isFinite(spec.target)) {
            return { key: spec.key, label, passed: false, direction: "mismatch", targetDisplay, actualDisplay };
        }

        const mode = spec.mode ?? "absolute";
        let passed = false;

        switch (mode) {
            case "exact":
                passed = actual === spec.target;
                break;
            case "absolute":
                passed = Math.abs(actual - spec.target) <= (spec.tolerance ?? 0);
                break;
            case "relative": {
                const tol = spec.tolerance ?? 0.1;
                passed =
                    spec.target === 0
                        ? Math.abs(actual) <= tol
                        : Math.abs(actual - spec.target) / Math.abs(spec.target) <= tol;
                break;
            }
            case "semitones": {
                const tol = spec.tolerance ?? 0.5;
                passed =
                    actual > 0 &&
                    spec.target > 0 &&
                    Math.abs(12 * Math.log2(actual / spec.target)) <= tol;
                break;
            }
        }

        return {
            key: spec.key,
            label,
            passed,
            direction: passed ? "match" : numericDirection(actual, spec.target),
            targetDisplay,
            actualDisplay
        };
    }

    const passed = actual === spec.target;
    return {
        key: spec.key,
        label,
        passed,
        direction: passed ? "match" : "mismatch",
        targetDisplay,
        actualDisplay
    };
}

/**
 * Evaluates all `specs` against an `actuals` map keyed by `spec.key`.
 */
export function evaluateParameters(
    specs: readonly ParameterSpec<any>[],
    actuals: Record<string, unknown>
): MatchEvaluation {
    const results = specs.map((spec) => matchParameter(spec, actuals[spec.key]));
    return {
        passed: results.every((r) => r.passed),
        results
    };
}

/**
 * Computes normalized round difficulty in `[0, 1]`, or `undefined` when progressive
 * difficulty is disabled or a single-question round runs at step `0`.
 */
export function computeRoundDifficulty(
    step: number,
    totalSteps: number,
    enabled: boolean
): number | undefined {
    if (!enabled) return undefined;
    if (totalSteps <= 1) {
        return step > 0 ? Math.min(1, step / 3) : undefined;
    }
    return Math.max(0, Math.min(1, step / (totalSteps - 1)));
}

/**
 * Maps `[0, 1]` difficulty to a tolerance multiplier (`1.5x` easiest to `0.6x` hardest).
 */
export function difficultyToleranceScale(difficulty: number | undefined): number {
    if (difficulty === undefined) return 1;
    const d = Math.max(0, Math.min(1, difficulty));
    return 1.5 * Math.pow(0.6 / 1.5, d);
}

/**
 * Scales numeric, non-exact parameter tolerances by `difficultyToleranceScale(difficulty)`.
 */
export function scaleParameterSpecs(
    specs: readonly ParameterSpec<any>[],
    difficulty: number | undefined
): ParameterSpec<any>[] {
    const scale = difficultyToleranceScale(difficulty);
    if (scale === 1) return [...specs];

    return specs.map((spec) => {
        if (typeof spec.target !== "number" || spec.match || spec.mode === "exact") {
            return spec;
        }
        const mode = spec.mode ?? "absolute";
        const baseTolerance =
            spec.tolerance ?? (mode === "relative" ? 0.1 : mode === "semitones" ? 0.5 : 0);
        return {
            ...spec,
            tolerance: baseTolerance * scale
        };
    });
}
