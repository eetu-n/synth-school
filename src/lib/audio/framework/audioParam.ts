/**
 * Smoothly updates an `AudioParam` using an exponential target transition to prevent zipper noise.
 *
 * @param param - The target `AudioParam` to update.
 * @param value - The destination numeric value.
 * @param context - The active `AudioContext` providing the timeline clock.
 * @param timeConstant - Exponential approach time constant in seconds; `<= 0` sets immediately.
 */
export function setSmoothParam(
    param: AudioParam,
    value: number,
    context: AudioContext,
    timeConstant = 0.01
): void {
    const now = context.currentTime;
    param.cancelScheduledValues(now);
    if (timeConstant <= 0) {
        param.setValueAtTime(value, now);
    } else {
        param.setTargetAtTime(value, now, timeConstant);
    }
}
