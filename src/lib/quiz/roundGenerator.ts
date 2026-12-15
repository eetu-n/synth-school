import { shuffleItems } from "$lib/quiz/matching";
import type {
    ComparisonGeneratorDefaults,
    ComparisonSpec,
    DiscreteParamSpec,
    MultipleChoiceOption,
    NumericParamSpec,
    ParamSpec,
    ParamSpecMap,
    ParamSpecOverride,
    RoundGenerator
} from "$lib/quiz/types";

function isDiscreteSpec<V>(
    spec: ParamSpec<V> | ParamSpecOverride<V>
): spec is DiscreteParamSpec<V> {
    return "values" in spec;
}

// Discrete overrides replace the spec outright; partial numeric overrides merge with numeric bases
// and require explicit min/max when overriding a discrete base.
function resolveParamSpec<V>(
    base: ParamSpec<V>,
    override?: ParamSpecOverride<V>
): ParamSpec<V> {
    if (!override) return base;
    if (isDiscreteSpec(override)) {
        return { values: override.values };
    }
    if (!isDiscreteSpec(base)) {
        return { ...base, ...override } as ParamSpec<V>;
    }
    if (override.min !== undefined && override.max !== undefined) {
        return {
            min: override.min,
            max: override.max,
            scale: override.scale,
            step: override.step,
            minSeparation: override.minSeparation
        } as ParamSpec<V>;
    }
    return base;
}

function roundToStep(
    value: number,
    step: number | undefined,
    min: number,
    max: number
): number {
    const clamped = Math.min(max, Math.max(min, value));
    if (!step || step <= 0) return clamped;
    const rounded = Math.round(clamped / step) * step;
    // Strip binary floating-point artifacts (e.g. 1.5000000000000002) using the step's decimal precision.
    const stepText = step.toString();
    const dotIndex = stepText.indexOf(".");
    const decimals = dotIndex >= 0 && !stepText.includes("e") ? stepText.length - dotIndex - 1 : 0;
    const clean = decimals > 0 ? Number(rounded.toFixed(decimals)) : rounded;
    return Math.min(max, Math.max(min, clean));
}

function sampleNumericSingle(spec: NumericParamSpec): number {
    const useLog = spec.scale === "log" && spec.min > 0 && spec.max > 0;
    const lo = useLog ? Math.log(spec.min) : spec.min;
    const hi = useLog ? Math.log(spec.max) : spec.max;
    const rawT = lo + Math.random() * Math.max(0, hi - lo);
    const raw = useLog ? Math.exp(rawT) : rawT;
    return roundToStep(raw, spec.step, spec.min, spec.max);
}

function sampleSingleValue<V>(spec: ParamSpec<V>): V {
    if (isDiscreteSpec(spec)) {
        return spec.values[Math.floor(Math.random() * spec.values.length)];
    }
    return sampleNumericSingle(spec) as V;
}

// Deterministic slack-offset sampling: reserve (count - 1) * minGap out of [lo, hi], sort `count`
// uniform offsets in [0, slack], then shift offset i by i * minGap. Avoids rejection loops and
// falls back to evenly spaced points if the interval cannot satisfy minGap.
function sampleSeparatedInTransformedRange(
    lo: number,
    hi: number,
    count: number,
    minGap: number
): number[] {
    if (count <= 0) return [];
    const span = Math.max(0, hi - lo);
    if (count === 1) {
        return [lo + Math.random() * span];
    }
    const slack = span - (count - 1) * minGap;
    if (slack <= 0) {
        return Array.from({ length: count }, (_, i) => lo + (span * i) / (count - 1));
    }
    const offsets = Array.from({ length: count }, () => Math.random() * slack).sort(
        (a, b) => a - b
    );
    return offsets.map((u, i) => lo + u + i * minGap);
}

// Step quantization can collapse distinct raw samples onto the same step; nudge duplicates forward
// then backward within [min, max] so min/max winners stay unique, or fall back to raw values if
// [min, max] cannot hold `rounded.length` distinct steps.
function ensureDistinctStepped(
    rounded: number[],
    raw: number[],
    step: number | undefined,
    min: number,
    max: number
): number[] {
    const hasTies = rounded.some((v, i) => i > 0 && v <= rounded[i - 1]);
    if (!hasTies) return rounded;
    if (!step || step <= 0) return raw;

    const nudged = [...rounded];
    for (let i = 1; i < nudged.length; i++) {
        if (nudged[i] <= nudged[i - 1]) {
            nudged[i] = roundToStep(nudged[i - 1] + step, step, min, max);
        }
    }
    for (let i = nudged.length - 2; i >= 0; i--) {
        if (nudged[i] >= nudged[i + 1]) {
            nudged[i] = roundToStep(nudged[i + 1] - step, step, min, max);
        }
    }
    const stillHasTies = nudged.some((v, i) => i > 0 && v <= nudged[i - 1]);
    return stillHasTies ? raw : nudged;
}

function intervalCapacity(start: number, end: number, gap: number, maxNeeded: number): number {
    if (end < start) return 0;
    if (gap <= 0) return maxNeeded;
    return Math.min(maxNeeded, Math.floor((end - start) / gap) + 1);
}

function resolveDifficultyGaps(
    baseGap: number,
    span: number,
    difficulty: number
): { minGap: number; maxGap: number } {
    const refGap = baseGap > 0 ? baseGap : span * 0.14;
    const d = Math.max(0, Math.min(1, difficulty));
    const minGap = refGap * 2.0 * Math.pow(0.45 / 2.0, d);
    const maxGap = d <= 0 ? span : refGap * 5.5 * Math.pow(0.85 / 5.5, d);
    return { minGap, maxGap: Math.max(minGap, maxGap) };
}

function sampleSideOutward(
    anchor: number,
    limit: number,
    direction: -1 | 1,
    count: number,
    minGap: number,
    maxGap: number
): number[] {
    if (count <= 0) return [];
    const sideSpan = Math.max(0, direction === 1 ? limit - anchor : anchor - limit);
    const sideMax = Math.max(minGap, Math.min(maxGap, sideSpan / count));
    const values: number[] = [];
    let cursor = anchor;
    for (let i = 0; i < count; i++) {
        const gap = minGap + Math.random() * (sideMax - minGap);
        cursor = direction === 1 ? Math.min(limit, cursor + gap) : Math.max(limit, cursor - gap);
        values.push(cursor);
    }
    return values;
}

function sampleSeparatedNumeric(
    spec: NumericParamSpec,
    count: number,
    target?: number,
    difficulty?: number
): { values: number[]; targetIndex?: number } {
    // Work in log space when scale is "log" so minSeparation acts as a constant multiplicative ratio.
    const useLog = spec.scale === "log" && spec.min > 0 && spec.max > 0;
    const toSpace = (x: number) => (useLog ? Math.log(x) : x);
    const fromSpace = (t: number) => (useLog ? Math.exp(t) : t);

    const lo = toSpace(spec.min);
    const hi = toSpace(spec.max);
    const span = Math.max(0, hi - lo);
    const d = useLog
        ? spec.minSeparation && spec.minSeparation > 1
            ? Math.log(spec.minSeparation)
            : 0
        : Math.max(0, spec.minSeparation ?? 0);
    const diffGaps =
        difficulty !== undefined ? resolveDifficultyGaps(d, span, difficulty) : null;

    if (target === undefined) {
        if (diffGaps && count >= 2 && span > 0) {
            const maxPerGap = span / (count - 1);
            const effMin = Math.min(diffGaps.minGap, maxPerGap);
            const effMax = Math.max(effMin, Math.min(diffGaps.maxGap, maxPerGap));
            const gaps = Array.from(
                { length: count - 1 },
                () => effMin + Math.random() * (effMax - effMin)
            );
            const totalWidth = gaps.reduce((sum, g) => sum + g, 0);
            let pos = lo + Math.random() * Math.max(0, span - totalWidth);
            const transformed: number[] = [pos];
            for (const g of gaps) {
                pos += g;
                transformed.push(pos);
            }
            const raw = transformed.map(fromSpace);
            const rounded = raw.map((v) => roundToStep(v, spec.step, spec.min, spec.max));
            return {
                values: ensureDistinctStepped(rounded, raw, spec.step, spec.min, spec.max)
            };
        }

        const raw = sampleSeparatedInTransformedRange(lo, hi, count, d).map(fromSpace);
        const rounded = raw.map((v) => roundToStep(v, spec.step, spec.min, spec.max));
        return {
            values: ensureDistinctStepped(rounded, raw, spec.step, spec.min, spec.max)
        };
    }

    const distractorCount = Math.max(0, count - 1);
    if (distractorCount === 0) {
        return { values: [target], targetIndex: 0 };
    }
    if (lo >= hi) {
        return {
            values: [target, ...Array.from({ length: distractorCount }, () => spec.min)],
            targetIndex: 0
        };
    }

    // Carve an exclusion zone (targetT - effD, targetT + effD) around the target, splitting [lo, hi]
    // into valid left and right intervals. Shrink effD via binary search if the requested gap
    // leaves too little room to place all distractors.
    const targetT = toSpace(useLog ? Math.max(target, Number.MIN_VALUE) : target);
    const totalCapacity = (gap: number) =>
        intervalCapacity(lo, Math.min(hi, targetT - gap), gap, distractorCount) +
        intervalCapacity(Math.max(lo, targetT + gap), hi, gap, distractorCount);

    let effD = diffGaps ? diffGaps.minGap : d;
    if (totalCapacity(effD) < distractorCount) {
        let low = 0;
        let high = effD;
        for (let iter = 0; iter < 20; iter++) {
            const mid = (low + high) / 2;
            if (totalCapacity(mid) >= distractorCount) {
                low = mid;
            } else {
                high = mid;
            }
        }
        effD = totalCapacity(low) >= distractorCount ? low : 0;
    }

    const leftEnd = Math.min(hi, targetT - effD);
    const rightStart = Math.max(lo, targetT + effD);
    const leftCap = intervalCapacity(lo, leftEnd, effD, distractorCount);
    const rightCap = intervalCapacity(rightStart, hi, effD, distractorCount);

    // Choose how many distractors fall below vs. above target within both sides' capacities.
    const minLeft = Math.max(0, distractorCount - rightCap);
    const maxLeft = Math.min(distractorCount, leftCap);
    const nLeft = minLeft + Math.floor(Math.random() * (maxLeft - minLeft + 1));
    const nRight = distractorCount - nLeft;

    const leftRaw = diffGaps
        ? sampleSideOutward(targetT, lo, -1, nLeft, effD, diffGaps.maxGap)
        : sampleSeparatedInTransformedRange(lo, leftEnd, nLeft, effD);
    const rightRaw = diffGaps
        ? sampleSideOutward(targetT, hi, 1, nRight, effD, diffGaps.maxGap)
        : sampleSeparatedInTransformedRange(rightStart, hi, nRight, effD);

    const distractors = [...leftRaw, ...rightRaw].map((t) => {
        const rawVal = fromSpace(t);
        const stepped = roundToStep(rawVal, spec.step, spec.min, spec.max);
        return stepped === target ? rawVal : stepped;
    });

    return {
        values: [target, ...distractors],
        targetIndex: 0
    };
}

function sampleComparedValues<V>(
    spec: ParamSpec<V>,
    goal: "lowest" | "highest" | { target: V },
    count: number,
    difficulty?: number
): { values: V[]; correctIndex: number } {
    if (isDiscreteSpec(spec)) {
        const uniqueValues = Array.from(new Set(spec.values));
        if (typeof goal === "object") {
            const distractors = shuffleItems(
                uniqueValues.filter((v) => v !== goal.target)
            ).slice(0, Math.max(0, count - 1));
            return { values: [goal.target, ...distractors], correctIndex: 0 };
        }
        const picked = shuffleItems(uniqueValues).slice(
            0,
            Math.min(count, uniqueValues.length)
        );
        let bestIdx = 0;
        for (let i = 1; i < picked.length; i++) {
            const a = Number(picked[i]);
            const b = Number(picked[bestIdx]);
            if (goal === "lowest" ? a < b : a > b) {
                bestIdx = i;
            }
        }
        return { values: picked, correctIndex: bestIdx };
    }

    if (typeof goal === "object") {
        const result = sampleSeparatedNumeric(spec, count, goal.target as number, difficulty);
        return { values: result.values as V[], correctIndex: 0 };
    }

    // Numeric samples without a target are returned sorted ascending.
    const result = sampleSeparatedNumeric(spec, count, undefined, difficulty);
    return {
        values: result.values as V[],
        correctIndex: goal === "lowest" ? 0 : result.values.length - 1
    };
}

/**
 * Creates a `RoundGenerator` that samples separated option values for `spec.compare` and marks
 * the option matching `spec.goal` as correct.
 *
 * Non-compared parameter precedence per option: `config.defaults` `->` `spec.fixed` `->`
 * `spec.shared` (sampled once per round) `->` `spec.independent` (sampled per option) `->`
 * `spec.compare`. Option IDs are formatted as `${roundIndex}-${optionIndex}`.
 */
export function createComparisonRoundGenerator<T extends object>(
    spec: ComparisonSpec<T>,
    config: ComparisonGeneratorDefaults<T>
): RoundGenerator<T> {
    const keys = Object.keys(config.ranges) as Array<keyof T>;
    const resolvedRanges = {} as ParamSpecMap<T>;
    for (const key of keys) {
        resolvedRanges[key] = resolveParamSpec(config.ranges[key], spec.ranges?.[key]);
    }

    const sharedSet = new Set<keyof T>(spec.shared ?? []);
    const independentSet = new Set<keyof T>(spec.independent ?? []);
    const optionCount = Math.max(2, Math.floor(spec.optionCount ?? 2));

    return (roundIndex: number, difficulty?: number): MultipleChoiceOption<T>[] => {
        const base: T = { ...config.defaults, ...spec.fixed };

        for (const key of sharedSet) {
            if (key !== spec.compare) {
                base[key] = sampleSingleValue(resolvedRanges[key]);
            }
        }

        const { values, correctIndex } = sampleComparedValues(
            resolvedRanges[spec.compare],
            spec.goal,
            optionCount,
            difficulty
        );

        return values.map((val, i) => {
            const optionValue: T = { ...base };
            for (const key of independentSet) {
                if (key !== spec.compare) {
                    optionValue[key] = sampleSingleValue(resolvedRanges[key]);
                }
            }
            optionValue[spec.compare] = val;

            return {
                id: `${roundIndex}-${i}`,
                value: optionValue,
                isCorrect: i === correctIndex
            };
        });
    };
}

/**
 * Samples a single target parameter object by varying `vary` keys within resolved `ranges`
 * while holding any explicitly specified `options.fixed` keys constant.
 */
export function sampleParameterTarget<T extends object>(
    defaults: T,
    ranges: ParamSpecMap<T>,
    vary: readonly (keyof T)[],
    options?: {
        fixed?: Partial<T>;
        overrides?: { [K in keyof T]?: ParamSpecOverride<T[K]> };
    }
): T {
    const result: T = { ...defaults, ...options?.fixed };
    for (const key of vary) {
        if (options?.fixed && options.fixed[key] !== undefined) continue;
        const spec = resolveParamSpec(ranges[key], options?.overrides?.[key]);
        result[key] = sampleSingleValue(spec);
    }
    return result;
}
