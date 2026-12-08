import AutomationNode from "$lib/audio/framework/AutomationNode";
import { initAudioParam, setSmoothParam } from "$lib/audio/framework/audioParam";
import type { OscWaveform } from "$lib/audio/nodes/OscNode";

export interface LfoNodeOptions {
    shape?: OscWaveform;
    rate?: number;
    interval?: [number, number];
    sync?: boolean; // TODO
}

/**
 * Low-frequency oscillator (`AutomationNode`) mapping `[-1, 1]` to `interval` (`[min, max]`, default `[-1, 1]`), with `rate` in Hz.
 */
export default class LfoNode extends AutomationNode<GainNode> {
    private oscNode: OscillatorNode;
    private scaleNode: GainNode;
    private offsetNode: ConstantSourceNode;

    constructor(name: string, context: AudioContext, options?: LfoNodeOptions) {
        const [min, max] = options?.interval ?? [-1, 1];
        const amplitude = (max - min) / 2;
        const center = (max + min) / 2;

        const now = context.currentTime;
        const osc = context.createOscillator();
        osc.type = options?.shape ?? "sine";
        initAudioParam(osc.frequency, options?.rate ?? 1, context);

        const scaleNode = context.createGain();
        initAudioParam(scaleNode.gain, amplitude, context);

        const offsetNode = context.createConstantSource();
        initAudioParam(offsetNode.offset, center, context);

        const outputNode = context.createGain();
        initAudioParam(outputNode.gain, 1, context);

        osc.connect(scaleNode);
        scaleNode.connect(outputNode);
        offsetNode.connect(outputNode);

        osc.start(now);
        offsetNode.start(now);

        super(name, context, outputNode);
        this.oscNode = osc;
        this.scaleNode = scaleNode;
        this.offsetNode = offsetNode;
    }

    get rateParam(): AudioParam | null {
        return this.oscNode.frequency;
    }

    setParams(params: LfoNodeOptions): void {
        if (!this.audioNode) return;
        if (params.shape !== undefined && params.shape !== this.oscNode.type) {
            this.oscNode.type = params.shape;
        }
        if (params.rate !== undefined) {
            setSmoothParam(this.oscNode.frequency, params.rate, this.context);
        }
        if (params.interval !== undefined) {
            const [min, max] = params.interval;
            setSmoothParam(this.scaleNode.gain, (max - min) / 2, this.context);
            setSmoothParam(this.offsetNode.offset, (max + min) / 2, this.context);
        }
        if (params.sync) {
            console.log("Sync parameter is not yet implemented");
        }
    }

    setRate(freq: number, smooth = true): void {
        if (!this.audioNode) return;
        setSmoothParam(this.oscNode.frequency, freq, this.context, smooth);
    }

    override destroy(): void {
        for (const source of [this.oscNode, this.offsetNode]) {
            try {
                source.stop();
            } catch {
                // Ignore if already stopped
            }
            try {
                source.disconnect();
            } catch {
                // Ignore if already disconnected
            }
        }
        try {
            this.scaleNode.disconnect();
        } catch {
            // Ignore if already disconnected
        }
        super.destroy();
    }
}
