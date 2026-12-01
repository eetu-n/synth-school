/**
 * Base wrapper around a Web Audio `AudioNode` that outputs control or modulation
 * signals into `AudioParam` targets rather than audio graph nodes.
 */
export default class AutomationNode<T extends AudioNode | null = null> {
    audioNode: T | null;
    name: string;
    context: AudioContext;

    private targets: AudioParam[] = [];

    /**
     * Creates an automation node wrapper.
     *
     * @param name - Display name.
     * @param context - Active `AudioContext`.
     * @param audioNode - Underlying Web Audio source node, if any.
     */
    constructor(name: string, context: AudioContext, audioNode: T | null = null) {
        this.name = name;
        this.context = context;
        this.audioNode = audioNode;
    }

    /**
     * Returns all currently connected `AudioParam` targets.
     */
    getTargets(): AudioParam[] {
        return this.targets;
    }

    /**
     * Connects this automation node's output to a target `AudioParam`.
     *
     * @param param - Destination `AudioParam` to modulate.
     */
    connect(param: AudioParam): void {
        if (!this.audioNode || this.targets.includes(param)) return;
        this.audioNode.connect(param);
        this.targets.push(param);
    }

    /**
     * Disconnects a previously connected `AudioParam` target.
     *
     * @param param - Destination `AudioParam` to disconnect.
     */
    disconnect(param: AudioParam | null | undefined): void {
        if (!param) return;
        if (this.audioNode) {
            try {
                this.audioNode.disconnect(param);
            } catch {
                // Ignore DOMException if already disconnected
            }
        }
        this.targets = this.targets.filter((target) => target !== param);
    }

    /**
     * Disconnects all currently attached `AudioParam` targets.
     */
    disconnectAll(): void {
        const currentTargets = [...this.targets];
        for (const param of currentTargets) {
            this.disconnect(param);
        }
    }

    /**
     * Disconnects all targets when disposing the node.
     */
    destroy(): void {
        this.disconnectAll();
    }
}
