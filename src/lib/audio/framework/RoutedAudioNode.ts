/**
 * Base wrapper around a Web Audio `AudioNode` that tracks graph inputs and outputs.
 */
export default class RoutedAudioNode<T extends AudioNode | null = null> {
    audioNode: T | null;
    name: string;
    context: AudioContext;

    private outputs = Array<RoutedAudioNode<any>>();
    private inputs = Array<RoutedAudioNode<any>>();
    private paramOutputs: AudioParam[] = [];

    constructor(name: string, context: AudioContext, audioNode: T | null = null) {
        this.name = name;

        this.context = context;
        this.audioNode = audioNode;
    };

    getInputs(): RoutedAudioNode<any>[] {
        return this.inputs;
    };

    getOutputs(): RoutedAudioNode<any>[] {
        return this.outputs;
    };

    addInput(inputNode: RoutedAudioNode<any>) {
        this.inputs.push(inputNode);
    };

    addOutput(inputNode: RoutedAudioNode<any>) {
        this.outputs.push(inputNode);
    };

    removeInput(inputNode: RoutedAudioNode<any>) {
        this.inputs = this.inputs.filter(node => node !== inputNode);
    };

    removeOutput(outputNode: RoutedAudioNode<any>) {
        this.outputs = this.outputs.filter(node => node !== outputNode);
    };


    // This is to facilitate RouterNode
    connectFrom(inputNode: RoutedAudioNode<any>) {
        if (!inputNode.audioNode) {
            console.error("Attempting to connect input node " + inputNode.name + " to output node " + this.name + ", but input has no audioNode");
            return;
        }
        if (!this.audioNode) {
            console.error("Attempting to connect input node " + inputNode.name + " to output node " + this.name + ", but output has no audioNode");
            return;
        }
        
        inputNode.audioNode.connect(this.audioNode);
        console.log("Connected " + inputNode.name + " to " + this.name);
    };

    connect(outputNode: RoutedAudioNode<any>) {
        outputNode.connectFrom(this);
        this.addOutput(outputNode);
        outputNode.addInput(this);
    };

    connectParam(param: AudioParam): void {
        if (!this.audioNode || this.paramOutputs.includes(param)) return;
        this.audioNode.connect(param);
        this.paramOutputs.push(param);
    }

    disconnectParam(param: AudioParam): void {
        if (this.audioNode) {
            try {
                this.audioNode.disconnect(param);
            } catch (e) {
                // Ignore DOMException if already disconnected
            }
        }
        this.paramOutputs = this.paramOutputs.filter(p => p !== param);
    }

    disconnectFrom(inputNode: RoutedAudioNode<any>) {
        if (inputNode.audioNode && this.audioNode) {
            try {
                inputNode.audioNode.disconnect(this.audioNode);
            } catch (e) {
                // Ignore DOMException if already disconnected
            }
        }
    };

    disconnect(outputNode: RoutedAudioNode<any> | null | undefined) {
        if (!outputNode) return;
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
        const currentOutputs = [...this.outputs];
        for (const output of currentOutputs) {
            this.disconnect(output);
        }

        const currentInputs = [...this.inputs];
        for (const input of currentInputs) {
            input.disconnect(this);
        }

        const currentParamOutputs = [...this.paramOutputs];
        for (const param of currentParamOutputs) {
            this.disconnectParam(param);
        }

        this.disconnectAll();
    }
}