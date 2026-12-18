import RoutedAudioNode from "$lib/audio/framework/RoutedAudioNode";
import { initAudioParam, setSmoothParam } from "$lib/audio/framework/audioParam";

/**
 * Looping white-noise generator routed through a smoothed output `GainNode`.
 */
export default class NoiseNode extends RoutedAudioNode<GainNode> {
    private sourceNode: AudioBufferSourceNode;

    /**
     * Allocates a 2-second white-noise buffer and starts playback into a muted `GainNode`.
     *
     * @param name - Display name for routing graph diagnostics.
     * @param context - Active `AudioContext`.
     */
    constructor(name: string, context: AudioContext) {
        const bufferLength = Math.max(1, Math.floor(context.sampleRate * 2));
        const buffer = context.createBuffer(1, bufferLength, context.sampleRate);
        const channel = buffer.getChannelData(0);
        for (let i = 0; i < bufferLength; i++) {
            channel[i] = Math.random() * 2 - 1;
        }

        const source = context.createBufferSource();
        source.buffer = buffer;
        source.loop = true;

        const gain = context.createGain();
        const now = context.currentTime;
        initAudioParam(gain.gain, 0, context);

        source.connect(gain);
        source.start(now);

        super(name, context, gain);
        this.sourceNode = source;
    }

    setGain(gain: number, smooth = true): void {
        if (!this.audioNode) return;
        setSmoothParam(this.audioNode.gain, Math.max(0, gain), this.context, smooth);
    }

    /**
     * Smoothly toggles noise output between muted and active (`0.5` gain).
     *
     * @param playing - Whether noise should be audible.
     */
    setPlaying(playing: boolean): void {
        this.setGain(playing ? 0.5 : 0);
    }

    /**
     * Stops and disconnects the noise buffer source and cleans up graph links.
     */
    override destroy(): void {
        try {
            this.sourceNode.stop();
        } catch {
            // Ignore if already stopped
        }
        try {
            this.sourceNode.disconnect();
        } catch {
            // Ignore if already disconnected
        }
        super.destroy();
    }
}
