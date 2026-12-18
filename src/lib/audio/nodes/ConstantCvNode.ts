import AutomationNode from "$lib/audio/framework/AutomationNode";
import { initAudioParam, setSmoothParam } from "$lib/audio/framework/audioParam";

/**
 * Constant-voltage `AutomationNode` backed by a `ConstantSourceNode`.
 */
export default class ConstantCvNode extends AutomationNode<ConstantSourceNode> {
    constructor(name: string, context: AudioContext, initialValue = 0) {
        const source = context.createConstantSource();
        initAudioParam(source.offset, initialValue, context);
        source.start(context.currentTime);
        super(name, context, source);
    }

    setValue(value: number, smooth = false): void {
        if (!this.audioNode) return;
        setSmoothParam(this.audioNode.offset, value, this.context, smooth);
    }

    override destroy(): void {
        try {
            this.audioNode?.stop();
        } catch {
            // Ignore if already stopped
        }
        super.destroy();
    }
}
