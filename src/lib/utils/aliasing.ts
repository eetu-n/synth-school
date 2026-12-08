/**
 * Returns the signed aliased frequency in `(-sampleRate / 2, sampleRate / 2]`
 * (negative values denote a 180-degree phase inversion), or `0` when `sampleRate <= 0`.
 */
export function getAliasedFrequency(frequency: number, sampleRate: number): number {
    if (sampleRate <= 0) return 0;
    const nyquist = sampleRate / 2;
    const relativeFreq = ((frequency % sampleRate) + sampleRate) % sampleRate;
    return relativeFreq > nyquist ? relativeFreq - sampleRate : relativeFreq;
}
