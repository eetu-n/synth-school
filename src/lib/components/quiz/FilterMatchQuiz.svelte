<script module lang="ts">
    import type { FilterType } from "$lib/audio/nodes/FilterResponseAnalyzer";
    import type { ParamSpecOverride, ToleranceMode } from "$lib/quiz/types";

    export type FilterMatchParamKey = "type" | "cutoff" | "q" | "slope";

    export type FilterMatchParams = {
        type: FilterType;
        cutoff: number;
        q: number;
        slope: number;
    };

    export type FilterToleranceOverride =
        | number
        | {
              tolerance?: number;
              mode?: ToleranceMode;
          };

    export type FilterRangeOverrides = {
        [K in FilterMatchParamKey]?: ParamSpecOverride<FilterMatchParams[K]>;
    };
</script>

<script lang="ts">
    import { untrack } from "svelte";
    import type NoiseNode from "$lib/audio/nodes/NoiseNode";
    import FilterDemo from "$lib/components/audio/FilterDemo.svelte";
    import Filter from "$lib/components/audio/nodes/Filter.svelte";
    import NoiseAudioNode from "$lib/components/audio/nodes/Noise.svelte";
    import ParameterMatchQuiz from "$lib/components/quiz/ParameterMatchQuiz.svelte";
    import GateButton from "$lib/components/ui/inputs/GateButton.svelte";
    import Frequency from "$lib/components/ui/viz/Frequency.svelte";
    import {
        computeRoundDifficulty,
        evaluateParameters,
        scaleParameterSpecs
    } from "$lib/quiz/matching";
    import { sampleParameterTarget } from "$lib/quiz/roundGenerator";
    import type {
        ParamSpecMap,
        ParameterMatchQuizProps,
        ParameterSpec,
        QuizAudioContext,
        QuizQuestionContent
    } from "$lib/quiz/types";

    interface Props
        extends Omit<
            ParameterMatchQuizProps,
            "question" | "parameters" | "actuals" | "example" | "controls" | "onRoundChange"
        > {
        question?: QuizQuestionContent;
        match?: readonly FilterMatchParamKey[];
        target?: Partial<FilterMatchParams>;
        ranges?: FilterRangeOverrides;
        tolerances?: Partial<Record<"cutoff" | "q", FilterToleranceOverride>>;
        showFrequency?: boolean;
        showFilterCurve?: boolean;
    }

    const ALL_FILTER_PARAMS: readonly FilterMatchParamKey[] = ["type", "cutoff", "q", "slope"];
    const EMPTY_LINE_DATA: { f: number; value: number }[] = [];

    const DEFAULT_FILTER_PARAMS: FilterMatchParams = {
        type: "lowpass",
        cutoff: 500,
        q: 1,
        slope: 1
    };

    const DEFAULT_FILTER_RANGES: ParamSpecMap<FilterMatchParams> = {
        type: { values: ["lowpass", "highpass", "bandpass"] },
        cutoff: { min: 250, max: 6000, scale: "log", step: 10 },
        q: { min: 1, max: 12, scale: "log", step: 0.1 },
        slope: { values: [1, 2, 4] }
    };

    const DEFAULT_NUMERIC_TOLERANCES: Record<
        "cutoff" | "q",
        { mode: ToleranceMode; tolerance: number }
    > = {
        cutoff: { mode: "semitones", tolerance: 4 },
        q: { mode: "relative", tolerance: 0.4 }
    };

    const PARAMETER_LABELS: Record<FilterMatchParamKey, string> = {
        type: "Filter Type",
        cutoff: "Cutoff",
        q: "Resonance (Q)",
        slope: "Slope"
    };

    let {
        question = "TODO",
        match = ALL_FILTER_PARAMS,
        target,
        ranges,
        tolerances,
        showFrequency = false,
        showFilterCurve = true,
        questionCount = 1,
        progressiveDifficulty = true,
        layout = "single",
        audioMode = "audible",
        audioOverlay = "both",
        currentRound = $bindable(0),
        ...quizProps
    }: Props = $props();

    const activeKeys = $derived(Array.from(new Set(match)));
    const matchSet = $derived(new Set<FilterMatchParamKey>(activeKeys));

    let userParams = $state<FilterMatchParams>({ ...DEFAULT_FILTER_PARAMS });
    let sampledTarget = $state<FilterMatchParams>({ ...DEFAULT_FILTER_PARAMS });
    let targetPlaying = $state(false);
    let userButtonPlaying = $state(false);
    let userKnobPlaying = $state(false);
    let userNoiseNode = $state<NoiseNode | null>(null);
    let userLineData = $state<{ f: number; value: number }[]>(EMPTY_LINE_DATA);

    function pickInitialParam<K extends FilterMatchParamKey>(key: K): FilterMatchParams[K] {
        return !matchSet.has(key) && target?.[key] !== undefined
            ? target[key]
            : DEFAULT_FILTER_PARAMS[key];
    }

    function makeInitialUserParams(): FilterMatchParams {
        return {
            type: pickInitialParam("type"),
            cutoff: pickInitialParam("cutoff"),
            q: pickInitialParam("q"),
            slope: pickInitialParam("slope")
        };
    }

    function resolveNumericTolerance(key: "cutoff" | "q"): {
        mode: ToleranceMode;
        tolerance: number;
    } {
        const base = DEFAULT_NUMERIC_TOLERANCES[key];
        const override = tolerances?.[key];
        if (typeof override === "number") {
            return { mode: base.mode, tolerance: override };
        }
        if (override) {
            return {
                mode: override.mode ?? base.mode,
                tolerance: override.tolerance ?? base.tolerance
            };
        }
        return base;
    }

    function buildParameterSpecs(targetParams: FilterMatchParams): ParameterSpec<any>[] {
        return activeKeys.map((key) => {
            if (key === "type") {
                return {
                    key,
                    label: PARAMETER_LABELS[key],
                    target: targetParams.type,
                    mode: "exact" as const,
                    format: (v: FilterType) => v.charAt(0).toUpperCase() + v.slice(1)
                };
            }
            if (key === "slope") {
                return {
                    key,
                    label: PARAMETER_LABELS[key],
                    target: targetParams.slope,
                    mode: "exact" as const,
                    format: (v: number) => `${v * 12} dB/oct`
                };
            }
            const { mode, tolerance } = resolveNumericTolerance(key);
            return {
                key,
                label: PARAMETER_LABELS[key],
                target: targetParams[key],
                mode,
                tolerance,
                format: (v: number) => (key === "cutoff" ? `${Math.round(v)} Hz` : v.toFixed(1))
            };
        });
    }

    function sampleDistinctTarget(
        initialUser: FilterMatchParams,
        difficulty?: number
    ): FilterMatchParams {
        let candidate = sampleParameterTarget(
            DEFAULT_FILTER_PARAMS,
            DEFAULT_FILTER_RANGES,
            activeKeys,
            { fixed: target, overrides: ranges }
        );
        for (let attempt = 0; attempt < 12; attempt++) {
            const scaledSpecs = scaleParameterSpecs(buildParameterSpecs(candidate), difficulty);
            if (!evaluateParameters(scaledSpecs, initialUser).passed) {
                return candidate;
            }
            candidate = sampleParameterTarget(
                DEFAULT_FILTER_PARAMS,
                DEFAULT_FILTER_RANGES,
                activeKeys,
                { fixed: target, overrides: ranges }
            );
        }
        return candidate;
    }

    function resetRound(difficulty?: number) {
        targetPlaying = false;
        userButtonPlaying = false;
        userKnobPlaying = false;
        const initialUser = makeInitialUserParams();
        userParams = initialUser;
        sampledTarget = sampleDistinctTarget(initialUser, difficulty);
    }

    $effect(() => {
        void match;
        void target;
        void ranges;
        void questionCount;
        void progressiveDifficulty;
        const initialDifficulty = computeRoundDifficulty(
            0,
            Math.max(1, Math.floor(questionCount)),
            progressiveDifficulty
        );
        untrack(() => resetRound(initialDifficulty));
    });

    const parameters = $derived(buildParameterSpecs(sampledTarget));
</script>

{#snippet controls({ outputNode }: QuizAudioContext)}
    <Filter
        name="filterMatchTarget"
        type={sampledTarget.type}
        cutoff={sampledTarget.cutoff}
        q={sampledTarget.q}
        slope={sampledTarget.slope}
        {outputNode}
    >
        <NoiseAudioNode name="filterMatchTargetNoise" playing={targetPlaying} />
    </Filter>

    <NoiseAudioNode
        name="filterMatchUserNoise"
        playing={(userButtonPlaying || userKnobPlaying) && !targetPlaying}
        outputNode={null}
        bind:node={userNoiseNode}
    />

    <div class="flex flex-col gap-4 w-full min-h-0 flex-1 overflow-y-auto pr-1">
        <div class="flex flex-col sm:flex-row items-center justify-center gap-2">
            <div class="flex flex-row sm:flex-col items-center justify-center gap-3 p-4 bg-base-200/50 rounded-xl flex-shrink-0">
                <GateButton bind:gate={targetPlaying} label="Play Target" class="w-32" />
                <GateButton bind:gate={userButtonPlaying} label="Play Filter" class="w-32" />
            </div>

            <div
                class="w-32 h-px sm:w-px sm:h-auto sm:self-stretch sm:my-4 bg-base-content/15 flex-shrink-0"
                aria-hidden="true"
            ></div>

            <FilterDemo
                inputNode={userNoiseNode}
                {outputNode}
                enableType={matchSet.has("type")}
                enableCutoff={matchSet.has("cutoff")}
                enableResonance={matchSet.has("q")}
                enableSlope={matchSet.has("slope")}
                onKnobInteract={(active) => (userKnobPlaying = active)}
                bind:type={userParams.type}
                bind:cutoff={userParams.cutoff}
                bind:q={userParams.q}
                bind:slope={userParams.slope}
                bind:lineData={userLineData}
            />
        </div>

        {#if showFrequency}
            <Frequency
                inputNode={outputNode}
                lineData={showFilterCurve ? userLineData : EMPTY_LINE_DATA}
            />
        {/if}
    </div>
{/snippet}

<ParameterMatchQuiz
    {question}
    {parameters}
    actuals={userParams}
    {controls}
    {questionCount}
    {progressiveDifficulty}
    {layout}
    {audioMode}
    {audioOverlay}
    bind:currentRound
    onRoundChange={(_roundIndex, difficulty) => resetRound(difficulty)}
    {...quizProps}
/>
