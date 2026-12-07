/**
 * Base wrapper around a Web Audio `AudioNode` that tracks graph inputs and outputs.
 */
export default class RoutedAudioNode<T extends AudioNode | null = AudioNode | null> {
    audioNode: T | null;
    name: string;
    context: AudioContext;

    private outputs: RoutedAudioNode[] = [];
    private inputs: RoutedAudioNode[] = [];

    constructor(name: string, context: AudioContext, audioNode: T | null = null) {
        this.name = name;

        this.context = context;
        this.audioNode = audioNode;
    }

    getInputs(): RoutedAudioNode[] {
        return this.inputs;
    }

    getOutputs(): RoutedAudioNode[] {
        return this.outputs;
    }

    addInput(inputNode: RoutedAudioNode) {
        if (!this.inputs.includes(inputNode)) {
            this.inputs.push(inputNode);
        }
    }

    addOutput(outputNode: RoutedAudioNode) {
        if (!this.outputs.includes(outputNode)) {
            this.outputs.push(outputNode);
        }
    }

    removeInput(inputNode: RoutedAudioNode) {
        this.inputs = this.inputs.filter(node => node !== inputNode);
    }

    removeOutput(outputNode: RoutedAudioNode) {
        this.outputs = this.outputs.filter(node => node !== outputNode);
    }

    // This is to facilitate RouterNode
    connectFrom(inputNode: RoutedAudioNode): boolean {
        if (!inputNode.audioNode) {
            console.error("Attempting to connect input node " + inputNode.name + " to output node " + this.name + ", but input has no audioNode");
            return false;
        }
        if (!this.audioNode) {
            console.error("Attempting to connect input node " + inputNode.name + " to output node " + this.name + ", but output has no audioNode");
            return false;
        }

        inputNode.audioNode.connect(this.audioNode);
        if (import.meta.env.DEV) {
            console.log(`Connected ${inputNode.name} to ${this.name}`);
        }
        return true;
    }

    connect(outputNode: RoutedAudioNode): void {
        if (this.outputs.includes(outputNode)) return;
        if (!outputNode.connectFrom(this)) return;
        this.addOutput(outputNode);
        outputNode.addInput(this);
    }

    disconnectFrom(inputNode: RoutedAudioNode): void {
        if (inputNode.audioNode && this.audioNode) {
            try {
                inputNode.audioNode.disconnect(this.audioNode);
            } catch (e) {
                // Ignore DOMException if already disconnected
            }
        }
    }

    disconnect(outputNode: RoutedAudioNode | null | undefined): void {
        if (!outputNode || !this.outputs.includes(outputNode)) return;
        outputNode.disconnectFrom(this);
        this.removeOutput(outputNode);
        outputNode.removeInput(this);
    }

    disconnectAll() {
        const currentOutputs = [...this.outputs];
        currentOutputs.forEach(output => {
            this.disconnect(output);
        });
    }

    destroy() {
        this.disconnectAll();

        const currentInputs = [...this.inputs];
        for (const input of currentInputs) {
            input.disconnect(this);
        }
    }
}