import { 
    FaustAudioWorkletNode, 
    FaustMonoDspGenerator, 
    FaustPolyDspGenerator, 
    FaustWasmInstantiator
} from '@grame/faustwasm/dist/esm/index.js';
import RoutedAudioNode from '$lib/audio/framework/RoutedAudioNode';
import { audioLoadingState } from '$lib/audio/framework/audioState.svelte';

/**
 * Audio node wrapping a compiled Faust AudioWorkletNode within the routed audio graph.
 */
export default class FaustNode extends RoutedAudioNode<FaustAudioWorkletNode> {
    protected constructor(name: string, context: AudioContext, workletNode: FaustAudioWorkletNode) {
        super(name, context, workletNode);
    }

    static async create(name: string, context: AudioContext) {
        audioLoadingState.increment();
        try {
            let worklet = await FaustNode.createWorkletNode(name, context);
            if (!worklet) {
                return null;
            }
            return new FaustNode(name, context, worklet);
        } finally {
            audioLoadingState.decrement();
        }
    }

    setParamValue(param: string, value: number) {
        if (this.audioNode && this.audioNode instanceof FaustAudioWorkletNode) {
            this.audioNode.setParamValue("/" + this.name + "/" + param, value);
        }
    }

    getParamValue(param: string): number {
        if (this.audioNode && this.audioNode instanceof FaustAudioWorkletNode) {
            return this.audioNode.getParamValue("/" + this.name + "/" + param);
        }
        return 0;
    }

    override destroy() {
        super.destroy();
        if (this.audioNode) {
            try { this.audioNode.disconnect(); } catch (e) {}
            if (typeof this.audioNode.destroy === 'function') {
                this.audioNode.destroy();
            }
        }
    }

    static async createWorkletNode(name: string, context: AudioContext): Promise<FaustAudioWorkletNode | null > {
        if (context.state !== 'running') {
            console.error(`AudioContext not running. State: ${context.state}`);
            return null;
        }

        try {
            // Use dynamic import for the DSP file, which is handled by our Vite plugin
            const dspModule = await import(`../dsp/${name}.dsp`);
            const { dspMeta, wasmUrl, mixerUrl, isPoly } = dspModule;

            // Create a blob URL for the metadata JSON
            const jsonBlob = new Blob([JSON.stringify(dspMeta)], { type: 'application/json' });
            const jsonUrl = URL.createObjectURL(jsonBlob);

            let factory;
            try {
                factory = await FaustWasmInstantiator.loadDSPFactory(wasmUrl, jsonUrl);
            } finally {
                URL.revokeObjectURL(jsonUrl);
            }

            if (!factory) throw new Error("Failed to load DSP factory.");

            let createdNode;
            if (isPoly) {
                if (!mixerUrl) throw new Error("Mixer URL missing for polyphonic DSP.");
                const generator = new FaustPolyDspGenerator();
                const mixerModule = await FaustWasmInstantiator.loadDSPMixer(mixerUrl);
                
                // Extract nvoices from metadata if possible, or default
                const optionsMetadata = dspMeta.meta?.find((m: any) => m.options);
                const nvoicesMatch = optionsMetadata?.options?.match(/\[nvoices:\s*(\d+)\]/);
                const nvoices = nvoicesMatch ? parseInt(nvoicesMatch[1], 10) : 1;

                createdNode = await generator.createNode(context, nvoices, name, factory, mixerModule);
            } else {
                const generator = new FaustMonoDspGenerator();
                createdNode = await generator.createNode(context, name, factory);
            }

            if (createdNode) {
                return createdNode as FaustAudioWorkletNode;
            } else {
                throw new Error("Failed to create Faust audio node.");
            }

        } catch (e: any) {
            console.error(`Error loading Faust node for ${name}:`, e);
            return null;
        }
    }
}