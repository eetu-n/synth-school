export type AdditiveWaveType = "sawtooth" | "square" | "triangle";

/**
 * Builds an normalized Fourier-series `PeriodicWave` (`harmonicsEnd >= 1`).
 */
export function createAdditivePeriodicWave(
    context: AudioContext,
    waveType: AdditiveWaveType,
    harmonicsEnd: number
): PeriodicWave {
    const count = Math.max(1, Math.floor(harmonicsEnd));
    const real = new Float32Array(count + 1);
    const imag = new Float32Array(count + 1);

    switch (waveType) {
        case "sawtooth":
            for (let k = 1; k <= count; k++) {
                imag[k] = (k % 2 === 1 ? 1 : -1) / k;
            }
            break;
        case "square":
            for (let k = 1; k <= count; k += 2) {
                imag[k] = 1 / k;
            }
            break;
        case "triangle":
            for (let k = 1, sign = 1; k <= count; k += 2, sign = -sign) {
                imag[k] = sign / (k * k);
            }
            break;
    }

    return context.createPeriodicWave(real, imag);
}
