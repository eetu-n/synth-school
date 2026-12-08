import type { Snippet } from "svelte";
import type RoutedAudioNode from "$lib/audio/framework/RoutedAudioNode";

export type QuizAudioMode = "none" | "audible" | "silent" | "both";

export type QuizAudioOverlayMode = "neither" | "left" | "right" | "both" | "none" | boolean;

export type QuizQuestionContent = string | Snippet;

export interface QuizAudioContext {
    outputNode: RoutedAudioNode | null;
    silentOutputNode: RoutedAudioNode | null;
}

export interface QuizOption<T = unknown> {
    id: string | number;
    label?: string;
    value?: T;
    isCorrect?: boolean;
}

export interface MultipleChoiceOption<T = unknown> extends QuizOption<T> {
    content?: string | Snippet;
}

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

export interface MultipleChoiceProps<T = unknown> {
    question: QuizQuestionContent | QuizQuestionContent[];
    options: MultipleChoiceOptionsInput<T>;
    optionView?: Snippet<[OptionViewContext<T>]>;
    extra?: Snippet<[MultipleChoiceBodyContext]>;
    children?: Snippet<[MultipleChoiceBodyContext]>;
    interactiveOptions?: boolean;
    currentRound?: number;
    audioMode?: "none" | "audible" | "silent";
    audioOverlay?: QuizAudioOverlayMode;
    shuffleAnswers?: boolean;
    prev?: string | null;
    next?: string | null;
    onCorrect?: () => void;
    onIncorrect?: (selected: MultipleChoiceOption<T>) => void;
}

export type AudioCompareControl = "button" | "toggle";

export interface AudioCompareContext<T = unknown> extends MultipleChoiceBodyContext {
    activeOption: MultipleChoiceOption<T> | null;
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

export type ToleranceMode = "exact" | "absolute" | "relative" | "semitones";

export interface ParameterSpec<T = number | string> {
    key: string;
    label?: string;
    target: T;
    /** Maximum allowed error (`0` for `absolute`, `0.1` for `relative`, `0.5` for `semitones`). */
    tolerance?: number;
    mode?: ToleranceMode;
    match?: (actual: T, target: T) => boolean;
}

export interface ParameterMatchResult {
    key: string;
    label: string;
    passed: boolean;
    direction: "match" | "low" | "high" | "mismatch";
}

export interface MatchEvaluation {
    passed: boolean;
    results: ParameterMatchResult[];
}

export interface ParameterMatchQuizProps {
    question: QuizQuestionContent;
    parameters: readonly ParameterSpec<any>[];
    actuals: Record<string, unknown>;
    example: Snippet<[QuizAudioContext]>;
    controls: Snippet<[QuizAudioContext]>;
    showDirectionHints?: boolean;
    audioMode?: QuizAudioMode;
    audioOverlay?: QuizAudioOverlayMode;
    prev?: string | null;
    next?: string | null;
    onCorrect?: () => void;
    onIncorrect?: (evaluation: MatchEvaluation) => void;
}
