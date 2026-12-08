import RoutedAudioNode from "$lib/audio/framework/RoutedAudioNode";
import { initAudioParam, setSmoothParam } from "$lib/audio/framework/audioParam";

/**
 * `GainNode` wrapper
 */
export default class VcaNode extends RoutedAudioNode<GainNode> {
    /**
     * Creates a VCA `GainNode` initialized to `initialGain`.
     *
     * @param name - Display name for routing graph diagnostics.
     * @param context - Active `AudioContext`.
     * @param initialGain - Starting linear gain value.
     */
    constructor(name: string, context: AudioContext, initialGain = 0) {
        const gainNode = context.createGain();
        initAudioParam(gainNode.gain, initialGain, context);
        super(name, context, gainNode);
    }

    /**
     * Underlying `gain` `AudioParam` for connecting control-rate modulators.
     */
    get gainParam(): AudioParam | null {
        return this.audioNode?.gain ?? null;
    }

    /**
     * Updates the base gain level.
     *
     * @param value - Target linear gain.
     * @param smooth - Whether to apply exponential smoothing.
     */
    setGain(value: number, smooth = true): void {
        if (!this.audioNode) return;
        setSmoothParam(this.audioNode.gain, value, this.context, smooth);
    }
}
