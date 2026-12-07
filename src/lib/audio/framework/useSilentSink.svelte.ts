import { audioState } from "$lib/audio/framework/audioState.svelte";
import { useAudioNode } from "$lib/audio/framework/useAudioNode.svelte";
import VcaNode from "$lib/audio/nodes/VcaNode";

/**
 * Attaches a zero-gain `VcaNode` directly to `destinationNode` so analyzer-only chains
 * are rendered by the audio thread without audible output or triggering `preMasterNode` visualizers.
 */
export function useSilentSink(name = "silent_sink", enabled: () => boolean = () => true) {
    return useAudioNode((context) => new VcaNode(name, context, 0), {
        outputNode: () => audioState.destinationNode,
        enabled
    });
}
