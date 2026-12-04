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

/**
 * Evaluates a single actual parameter value against its `ParameterSpec` tolerance rule.
 */
export function matchParameter<T>(spec: ParameterSpec<T>, actual: T): ParameterMatchResult {
    const label = spec.label ?? spec.key;

    if (spec.match) {
        const passed = spec.match(actual, spec.target);
        if (passed) {
            return { key: spec.key, label, passed: true, direction: "match" };
        }
        const direction =
            typeof actual === "number" && typeof spec.target === "number"
                ? numericDirection(actual, spec.target)
                : "mismatch";
        return { key: spec.key, label, passed: false, direction };
    }

    if (typeof actual === "number" && typeof spec.target === "number") {
        if (!Number.isFinite(actual) || !Number.isFinite(spec.target)) {
            return { key: spec.key, label, passed: false, direction: "mismatch" };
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
            direction: passed ? "match" : numericDirection(actual, spec.target)
        };
    }

    const passed = actual === spec.target;
    return {
        key: spec.key,
        label,
        passed,
        direction: passed ? "match" : "mismatch"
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
