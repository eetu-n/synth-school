import RoutedAudioNode from "$lib/audio/framework/RoutedAudioNode";

/**
 * Pass-through routing node that forwards connections between its inputs and outputs.
 */
export default class RouterNode extends RoutedAudioNode<null> {
    constructor(name: string, context: AudioContext) {
        super(name, context);
    }

    private collectSourceNodes(visited = new Set<RoutedAudioNode>()): RoutedAudioNode[] {
        if (visited.has(this)) return [];
        visited.add(this);

        const sources: RoutedAudioNode[] = [];
        for (const input of this.getInputs()) {
            if (input instanceof RouterNode) {
                sources.push(...input.collectSourceNodes(visited));
            } else {
                sources.push(input);
            }
        }
        return sources;
    }

    override connect(outputNode: RoutedAudioNode): void {
        if (this.getOutputs().includes(outputNode)) return;
        if (import.meta.env.DEV) {
            console.log(`Routing ${this.name} to ${outputNode.name}`);
        }
        this.addOutput(outputNode);
        outputNode.addInput(this);
        for (const source of this.collectSourceNodes()) {
            outputNode.connectFrom(source);
        }
    }

    override connectFrom(inputNode: RoutedAudioNode): boolean {
        if (import.meta.env.DEV) {
            console.log(`Routing ${inputNode.name} via ${this.name}`);
        }
        const sources = inputNode instanceof RouterNode ? inputNode.collectSourceNodes() : [inputNode];
        for (const output of this.getOutputs()) {
            for (const source of sources) {
                output.connectFrom(source);
            }
        }
        return true;
    }

    override disconnect(outputNode: RoutedAudioNode | null | undefined): void {
        if (!outputNode || !this.getOutputs().includes(outputNode)) return;
        for (const source of this.collectSourceNodes()) {
            outputNode.disconnectFrom(source);
        }
        this.removeOutput(outputNode);
        outputNode.removeInput(this);
    }

    override disconnectFrom(inputNode: RoutedAudioNode): void {
        const sources = inputNode instanceof RouterNode ? inputNode.collectSourceNodes() : [inputNode];
        for (const output of this.getOutputs()) {
            for (const source of sources) {
                output.disconnectFrom(source);
            }
        }
    }
}