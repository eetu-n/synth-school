import RoutedAudioNode from "$lib/audio/framework/RoutedAudioNode";
import { initAudioParam, setSmoothParam } from "$lib/audio/framework/audioParam";

const MAX_VOICES = 100;
const PHASE_STAGGER_SEC = 0.005;

export interface SuperSawNodeOptions {
    frequency?: number;
    voices?: number;
    spread?: number;
}

/**
 * Multi-voice detuned sawtooth `RoutedAudioNode` with shared pitch/FM modulation
 * and normalized output gain across `0..100` active voices.
 */
export default class SuperSawNode extends RoutedAudioNode<GainNode> {
    private voices: OscillatorNode[] = [];
    private detuneOffsets: number[];
    private detuneCvNode: ConstantSourceNode;
    private frequencyCvNode: ConstantSourceNode;
    private frequency: number;
    private spread: number;

    constructor(name: string, context: AudioContext, options?: SuperSawNodeOptions) {
        const outputGain = context.createGain();
        initAudioParam(outputGain.gain, 0, context);
        super(name, context, outputGain);

        const now = context.currentTime;
        this.frequency = options?.frequency ?? 220;
        this.spread = Math.max(0, options?.spread ?? 25);

        this.detuneOffsets = Array.from({ length: MAX_VOICES }, (_, i) =>
            i === 0 ? 0 : Math.random() * 2 - 1
        );

        this.detuneCvNode = context.createConstantSource();
        initAudioParam(this.detuneCvNode.offset, 0, context);
        this.detuneCvNode.start(now);

        this.frequencyCvNode = context.createConstantSource();
        initAudioParam(this.frequencyCvNode.offset, 0, context);
        this.frequencyCvNode.start(now);

        this.setVoices(options?.voices ?? 7, false);
    }

    get frequencyParam(): AudioParam | null {
        return this.audioNode ? this.frequencyCvNode.offset : null;
    }

    get detuneParam(): AudioParam | null {
        return this.audioNode ? this.detuneCvNode.offset : null;
    }

    setFrequency(freq: number, smooth = true): void {
        if (!this.audioNode) return;
        this.frequency = freq;
        for (const osc of this.voices) {
            setSmoothParam(osc.frequency, freq, this.context, smooth);
        }
    }

    setSpread(cents: number, smooth = true): void {
        if (!this.audioNode) return;
        this.spread = Math.max(0, cents);
        for (let i = 0; i < this.voices.length; i++) {
            setSmoothParam(
                this.voices[i].detune,
                this.detuneOffsets[i] * this.spread,
                this.context,
                smooth
            );
        }
    }

    setVoices(count: number, smooth = true): void {
        if (!this.audioNode) return;
        const targetCount = Math.min(MAX_VOICES, Math.max(0, Math.round(count)));
        if (targetCount === this.voices.length) return;

        const now = this.context.currentTime;
        while (this.voices.length < targetCount) {
            const index = this.voices.length;
            const osc = this.context.createOscillator();
            osc.type = "sawtooth";
            initAudioParam(osc.frequency, this.frequency, this.context);
            initAudioParam(osc.detune, this.detuneOffsets[index] * this.spread, this.context);

            this.detuneCvNode.connect(osc.detune);
            this.frequencyCvNode.connect(osc.frequency);
            osc.connect(this.audioNode);

            const startTime = index === 0 ? now : now + Math.random() * PHASE_STAGGER_SEC;
            osc.start(startTime);
            this.voices.push(osc);
        }

        while (this.voices.length > targetCount) {
            const osc = this.voices.pop()!;
            this.disposeVoice(osc);
        }

        const gain = this.voices.length > 0 ? 1 / Math.sqrt(this.voices.length) : 0;
        setSmoothParam(this.audioNode.gain, gain, this.context, smooth);
    }

    override destroy(): void {
        for (const osc of this.voices) {
            this.disposeVoice(osc);
        }
        this.voices = [];

        for (const cvNode of [this.detuneCvNode, this.frequencyCvNode]) {
            try {
                cvNode.stop();
            } catch {
                // Ignore if already stopped
            }
            try {
                cvNode.disconnect();
            } catch {
                // Ignore if already disconnected
            }
        }
        super.destroy();
    }

    private disposeVoice(osc: OscillatorNode): void {
        try {
            this.detuneCvNode.disconnect(osc.detune);
        } catch {
            // Ignore if already disconnected
        }
        try {
            this.frequencyCvNode.disconnect(osc.frequency);
        } catch {
            // Ignore if already disconnected
        }
        try {
            osc.stop();
        } catch {
            // Ignore if already stopped
        }
        try {
            osc.disconnect();
        } catch {
            // Ignore if already disconnected
        }
    }
}
