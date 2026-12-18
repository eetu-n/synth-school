import AutomationNode from "$lib/audio/framework/AutomationNode";
import { initAudioParam, setSmoothParam } from "$lib/audio/framework/audioParam";

/**
 * Control-signal scaler (`AutomationNode`) backed by a `GainNode` for attenuating
 * or summing modulation sources before an `AudioParam`.
 */
export default class CvGainNode extends AutomationNode<GainNode> {
    private inputs = new Set<AutomationNode>();

    constructor(name: string, context: AudioContext, initialGain = 1) {
        const gainNode = context.createGain();
        initAudioParam(gainNode.gain, initialGain, context);
        super(name, context, gainNode);
    }

    setGain(value: number, smooth = true): void {
        if (!this.audioNode) return;
        setSmoothParam(this.audioNode.gain, value, this.context, smooth);
    }

    connectFrom(source: AutomationNode): void {
        if (!this.audioNode || !source.audioNode || this.inputs.has(source)) return;
        source.audioNode.connect(this.audioNode);
        this.inputs.add(source);
    }

    disconnectFrom(source: AutomationNode): void {
        if (!this.inputs.delete(source)) return;
        if (this.audioNode && source.audioNode) {
            try {
                source.audioNode.disconnect(this.audioNode);
            } catch {
                // Ignore if already disconnected
            }
        }
    }

    override destroy(): void {
        for (const source of [...this.inputs]) {
            this.disconnectFrom(source);
        }
        super.destroy();
    }
}
