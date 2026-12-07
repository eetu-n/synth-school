const DEFAULT_SMOOTHING_TIME = 0.01;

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
