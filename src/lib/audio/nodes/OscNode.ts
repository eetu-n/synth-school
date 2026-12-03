import RoutedAudioNode from "$lib/audio/framework/RoutedAudioNode";
import { setSmoothParam } from "$lib/audio/framework/audioParam";

export type OscWaveform = Exclude<OscillatorType, "custom">;

export interface OscNodeOptions {
    type?: OscWaveform;
    frequency?: number;
    detune?: number;
}

/**
 * `OscillatorNode` wrapper, keeps one alive whenever param changes occur.
 */
export default class OscNode extends RoutedAudioNode<OscillatorNode> {
    /**
     * @param name - Display name for routing graph diagnostics.
     * @param context - Active `AudioContext`.
     * @param options - Initial waveform, frequency, and detune settings.
     */
    constructor(name: string, context: AudioContext, options?: OscNodeOptions) {
        const osc = context.createOscillator();
        const now = context.currentTime;
        osc.type = options?.type ?? "sawtooth";
        osc.frequency.setValueAtTime(options?.frequency ?? 440, now);
        osc.detune.setValueAtTime(options?.detune ?? 0, now);
        osc.start(now);
        super(name, context, osc);
    }

    get frequencyParam(): AudioParam | null {
        return this.audioNode?.frequency ?? null;
    }

    get detuneParam(): AudioParam | null {
        return this.audioNode?.detune ?? null;
    }

    setType(type: OscWaveform): void {
        if (this.audioNode) {
            this.audioNode.type = type;
        }
    }

    /**
     * @param wave - Compiled `PeriodicWave` table.
     */
    setPeriodicWave(wave: PeriodicWave): void {
        this.audioNode?.setPeriodicWave(wave);
    }

    /**
     * @param freq - Target frequency in Hz.
     * @param smooth - Whether to apply exponential smoothing.
     */
    setFrequency(freq: number, smooth = true): void {
        if (!this.audioNode) return;
        if (smooth) {
            setSmoothParam(this.audioNode.frequency, freq, this.context);
        } else {
            const now = this.context.currentTime;
            this.audioNode.frequency.cancelScheduledValues(now);
            this.audioNode.frequency.setValueAtTime(freq, now);
        }
    }

    /**
     * @param freq - Frequency in Hz.
     * @param atTime - `AudioContext` timestamp in seconds.
     */
    scheduleFrequency(freq: number, atTime: number): void {
        this.audioNode?.frequency.setValueAtTime(freq, atTime);
    }

    /**
     * @param atTime - `AudioContext` timestamp in seconds.
     */
    cancelFrequencySchedule(atTime: number): void {
        this.audioNode?.frequency.cancelScheduledValues(atTime);
    }

    /**
     * @param cents - Detune offset in cents.
     * @param smooth - Whether to apply exponential smoothing.
     */
    setDetune(cents: number, smooth = true): void {
        if (!this.audioNode) return;
        if (smooth) {
            setSmoothParam(this.audioNode.detune, cents, this.context);
        } else {
            const now = this.context.currentTime;
            this.audioNode.detune.cancelScheduledValues(now);
            this.audioNode.detune.setValueAtTime(cents, now);
        }
    }

    /**
     * Stops the underlying oscillator and cleans up graph connections.
     */
    override destroy(): void {
        try {
            this.audioNode?.stop();
        } catch {
            // Ignore if already stopped
        }
        super.destroy();
    }
}
