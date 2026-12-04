export type QuizAudioMode = "none" | "audible" | "silent" | "both";

export interface QuizOption<T = unknown> {
    id: string | number;
    label?: string;
    value?: T;
    isCorrect?: boolean;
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
