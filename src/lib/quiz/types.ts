import type { Snippet } from "svelte";
import type RoutedAudioNode from "$lib/audio/framework/RoutedAudioNode";

// — Shared Quiz Shell —

/**
 * Audio routing mode for a quiz shell:
 * - `"none"`: No audio nodes or silent sink created.
 * - `"audible"`: Routes `outputNode` to `preMasterNode`.
 * - `"silent"`: Routes `silentOutputNode` to a zero-gain sink for analyser-only quizzes.
 * - `"both"`: Provides both audible and silent buses.
 */
export type QuizAudioMode = "none" | "audible" | "silent" | "both";

/**
 * Controls which split pane(s) are wrapped in `AudioOverlay`; `"none"`, `"neither"`, and `false`
 * disable the overlay, while `true` is equivalent to `"both"`.
 */
export type QuizAudioOverlayMode = "neither" | "left" | "right" | "both" | "none" | boolean;

/** Layout shell for `Quiz.svelte`: `"single"` renders a centered column; `"split"` wraps panes in `VSplitDiv`. */
export type QuizLayout = "single" | "split";

export type QuizQuestionContent = string | Snippet;

export interface QuizAudioContext {
    outputNode: RoutedAudioNode | null;
    silentOutputNode: RoutedAudioNode | null;
}

// — Multiple Choice & Round Generation —

export interface QuizOption<T = unknown> {
    id: string | number;
    label?: string;
    value?: T;
    isCorrect?: boolean;
}

export interface MultipleChoiceOption<T = unknown> extends QuizOption<T> {
    content?: string | Snippet;
}

/** Flat `Option[]` for a single round, or nested `Option[][]` for sequential rounds. */
export type MultipleChoiceOptionsInput<T = unknown> =
    | MultipleChoiceOption<T>[]
    | MultipleChoiceOption<T>[][];

export interface OptionViewContext<T = unknown> {
    option: MultipleChoiceOption<T>;
    label: string;
    index: number;
    roundIndex: number;
    outputNode: RoutedAudioNode | null;
    isSelected: boolean;
    isSubmitted: boolean;
    isCorrect: boolean;
}

export interface MultipleChoiceBodyContext {
    outputNode: RoutedAudioNode | null;
    silentOutputNode: RoutedAudioNode | null;
    roundIndex: number;
}

/** Return shape for `RoundGenerator` when overriding the round's `question` alongside `options`. */
export interface GeneratedRound<T = unknown> {
    question?: QuizQuestionContent;
    options: MultipleChoiceOption<T>[];
}

/** Factory invoked with 0-based `roundIndex` and optional `[0, 1]` difficulty to produce options (and optional question) for a round. */
export type RoundGenerator<T = unknown> = (
    roundIndex: number,
    difficulty?: number
) => MultipleChoiceOption<T>[] | GeneratedRound<T>;

/** Sampling bounds and spacing constraints for a numeric parameter. */
export interface NumericParamSpec {
    /** Inclusive lower bound. Must be `> 0` when `scale` is `"log"`. */
    min: number;
    /** Inclusive upper bound. Must be `> 0` when `scale` is `"log"`. */
    max: number;
    /** Sampling distribution (`"linear"` by default). */
    scale?: "linear" | "log";
    /** Optional quantization increment applied after sampling. */
    step?: number;
    /** Minimum separation between options: additive difference for `"linear"`, ratio (`> 1`) for `"log"`. */
    minSeparation?: number;
}

/** Pool of discrete candidate values (deduplicated when sampling distinct options). */
export interface DiscreteParamSpec<V> {
    values: readonly V[];
}

export type ParamSpec<V> =
    | (V extends number ? NumericParamSpec : never)
    | DiscreteParamSpec<V>;

/** Partial numeric override merged with base bounds, or a discrete candidate list replacing them. */
export type ParamSpecOverride<V> =
    | (V extends number ? Partial<NumericParamSpec> : never)
    | DiscreteParamSpec<V>;

export type ParamSpecMap<T extends object> = {
    [K in keyof T]: ParamSpec<T[K]>;
};

/**
 * Declarative specification for generating multi-option comparison rounds over parameter type `T`.
 */
export type ComparisonSpec<T extends object> = {
    [K in keyof T]: {
        /** Parameter key that varies across options and determines the correct answer. */
        compare: K;
        /** Winning criterion: `"lowest"` / `"highest"` (numeric) or exact `{ target }` match. */
        goal: T[K] extends number ? "lowest" | "highest" | { target: T[K] } : { target: T[K] };
        /** Number of options per round (minimum `2`, default `2`; capped by unique discrete values). */
        optionCount?: number;
        /** Fixed parameter overrides applied to all options (before `shared` / `independent`). */
        fixed?: Partial<T>;
        /** Non-compared keys sampled once per round and shared by every option. */
        shared?: readonly Exclude<keyof T, K>[];
        /** Non-compared keys sampled independently for each option in a round. */
        independent?: readonly Exclude<keyof T, K>[];
        /** Per-key overrides merged with the generator's base `ranges`. */
        ranges?: { [P in keyof T]?: ParamSpecOverride<T[P]> };
    };
}[keyof T];

/** Base parameter defaults and full sampling ranges passed to `createComparisonRoundGenerator`. */
export interface ComparisonGeneratorDefaults<T extends object> {
    defaults: T;
    ranges: ParamSpecMap<T>;
}

export interface MultipleChoiceProps<T = unknown> {
    question?: QuizQuestionContent | QuizQuestionContent[];
    options?: MultipleChoiceOptionsInput<T>;
    /** Dynamic per-round generator; when provided, replaces static `options`. */
    generateRound?: RoundGenerator<T>;
    /** Initial number of generated rounds when `generateRound` is set (default `1`). */
    questionCount?: number;
    /** When `true` with `generateRound`, requires `questionCount` consecutive correct answers to pass; a wrong answer resets the streak and advances to a new generated round. */
    requireStreak?: boolean;
    /** Shows a "More Questions" action after passing so learners can append extra generated rounds without revoking `passed`. */
    allowMoreQuestions?: boolean;
    /** Ramps comparison/matching difficulty across rounds (`true` by default). */
    progressiveDifficulty?: boolean;
    optionView?: Snippet<[OptionViewContext<T>]>;
    extra?: Snippet<[MultipleChoiceBodyContext]>;
    /** Headless snippet rendered inside the quiz audio context without a layout wrapper. */
    children?: Snippet<[MultipleChoiceBodyContext]>;
    /** When `true` (default), renders a select header above `optionView`; when `false`, the whole option card is the select button. */
    interactiveOptions?: boolean;
    /** Renders interactive options as compact inline rows instead of tall cards. */
    compactOptions?: boolean;
    currentRound?: number;
    layout?: QuizLayout;
    audioMode?: "none" | "audible" | "silent";
    audioOverlay?: QuizAudioOverlayMode;
    shuffleAnswers?: boolean;
    prev?: string | null;
    next?: string | null;
    onCorrect?: () => void;
    onIncorrect?: (selected: MultipleChoiceOption<T>) => void;
}

// — Audio Comparison —

export type AudioCompareControl = "button" | "toggle";

export interface AudioCompareContext<T = unknown> extends MultipleChoiceBodyContext {
    /** Currently playing option, or `null` when idle. */
    activeOption: MultipleChoiceOption<T> | null;
    /** Most recently auditioned option; preserved after release so audio fade-outs do not snap parameters. */
    lastActiveOption: MultipleChoiceOption<T> | null;
    isPlaying: boolean;
}

export interface AudioCompareQuizProps<T = unknown>
    extends Omit<
        MultipleChoiceProps<T>,
        "optionView" | "extra" | "children" | "interactiveOptions"
    > {
    audio: Snippet<[AudioCompareContext<T>]>;
    extra?: Snippet<[AudioCompareContext<T>]>;
    control?: AudioCompareControl;
    playLabel?: string;
}

// — Parameter Matching —

/** Comparison rule used by `matchParameter` (`"absolute"` by default for numeric targets). */
export type ToleranceMode = "exact" | "absolute" | "relative" | "semitones";

export interface ParameterSpec<T = number | string> {
    key: string;
    label?: string;
    target: T;
    /** Maximum allowed error (`0` for `absolute`, `0.1` for `relative`, `0.5` for `semitones`). */
    tolerance?: number;
    mode?: ToleranceMode;
    /** Custom predicate overriding `mode` and `tolerance`. */
    match?: (actual: T, target: T) => boolean;
    /** Formats target/actual values for display. */
    format?: (value: T) => string;
}

export interface ParameterMatchResult {
    key: string;
    label: string;
    passed: boolean;
    direction: "match" | "low" | "high" | "mismatch";
    targetDisplay: string;
    actualDisplay: string;
}

export interface MatchEvaluation {
    passed: boolean;
    results: ParameterMatchResult[];
}

export interface ParameterMatchQuizProps {
    question: QuizQuestionContent;
    parameters: readonly ParameterSpec<any>[];
    actuals: Record<string, unknown>;
    example?: Snippet<[QuizAudioContext]>;
    controls: Snippet<[QuizAudioContext]>;
    showDirectionHints?: boolean;
    questionCount?: number;
    requireStreak?: boolean;
    allowMoreQuestions?: boolean;
    progressiveDifficulty?: boolean;
    currentRound?: number;
    layout?: QuizLayout;
    audioMode?: QuizAudioMode;
    audioOverlay?: QuizAudioOverlayMode;
    prev?: string | null;
    next?: string | null;
    onCorrect?: () => void;
    onIncorrect?: (evaluation: MatchEvaluation) => void;
    onRoundChange?: (roundIndex: number, difficulty?: number) => void;
}
