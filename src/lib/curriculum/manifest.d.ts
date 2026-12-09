declare module "virtual:curriculum-manifest" {
    export interface LessonRouteEntry {
        readonly path: string;
        readonly isQuiz: boolean;
    }

    export const LESSON_ROUTES: readonly LessonRouteEntry[];
    export const QUIZ_PATHS: readonly string[];
}
