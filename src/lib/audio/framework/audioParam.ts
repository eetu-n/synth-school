const DEFAULT_SMOOTHING_TIME = 0.01;

/**
 * Initializes an `AudioParam`'s intrinsic `value` and timeline value together so subsequent
 * `cancelScheduledValues` calls on the same render tick do not revert to the default `1`.
 */
export function initAudioParam(param: AudioParam, value: number, context: AudioContext): void {
    param.value = value;
    param.setValueAtTime(value, context.currentTime);
}

/**
 * Smoothly updates an `AudioParam` using an exponential target transition to prevent zipper noise.
 *
 * @param param - The target `AudioParam` to update.
 * @param value - The destination numeric value.
 * @param context - The active `AudioContext` providing the timeline clock.
 * @param smoothing - Exponential time constant in seconds (`true` uses default smoothing; `false` or `<= 0` sets immediately).
 */
export function setSmoothParam(
    param: AudioParam,
    value: number,
    context: AudioContext,
    smoothing: number | boolean = DEFAULT_SMOOTHING_TIME
): void {
    const timeConstant =
        typeof smoothing === "boolean"
            ? smoothing
                ? DEFAULT_SMOOTHING_TIME
                : 0
            : smoothing;

    const now = context.currentTime;
    param.cancelScheduledValues(now);
    if (timeConstant <= 0) {
        param.setValueAtTime(value, now);
        // Update the main-thread intrinsic value synchronously so immediate reads (e.g. getFrequencyResponse) reflect the change.
        param.value = value;
    } else {
        param.setTargetAtTime(value, now, timeConstant);
    }
}
