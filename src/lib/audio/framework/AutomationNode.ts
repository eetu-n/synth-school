/**
 * Base wrapper around a Web Audio `AudioNode` that outputs control or modulation
 * signals into `AudioParam` targets rather than audio graph nodes.
 */
export default class AutomationNode<T extends AudioNode | null = AudioNode | null> {
    private static paramSources = new WeakMap<AudioParam, Set<AutomationNode>>();
    private static listeners = new Set<() => void>();

    audioNode: T | null;
    name: string;
    context: AudioContext;

    private targets: AudioParam[] = [];

    constructor(name: string, context: AudioContext, audioNode: T | null = null) {
        this.name = name;
        this.context = context;
        this.audioNode = audioNode;
    }

    static getSources(param: AudioParam): AutomationNode[] {
        const set = AutomationNode.paramSources.get(param);
        return set ? Array.from(set) : [];
    }

    static subscribe(listener: () => void): () => void {
        AutomationNode.listeners.add(listener);
        return () => {
            AutomationNode.listeners.delete(listener);
        };
    }

    private static notify(): void {
        for (const listener of AutomationNode.listeners) {
            listener();
        }
    }

    getTargets(): AudioParam[] {
        return this.targets;
    }

    connect(param: AudioParam): void {
        if (!this.audioNode || this.targets.includes(param)) return;
        this.audioNode.connect(param);
        this.targets.push(param);

        let sources = AutomationNode.paramSources.get(param);
        if (!sources) {
            sources = new Set();
            AutomationNode.paramSources.set(param, sources);
        }
        sources.add(this);
        AutomationNode.notify();
    }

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

        const sources = AutomationNode.paramSources.get(param);
        if (sources?.delete(this)) {
            if (sources.size === 0) {
                AutomationNode.paramSources.delete(param);
            }
            AutomationNode.notify();
        }
    }

    disconnectAll(): void {
        const currentTargets = [...this.targets];
        for (const param of currentTargets) {
            this.disconnect(param);
        }
    }

    destroy(): void {
        this.disconnectAll();
    }
}
