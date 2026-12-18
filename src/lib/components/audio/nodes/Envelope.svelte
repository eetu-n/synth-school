<script lang="ts">
    import { useAutomationNode, type AudioParamTargets } from "$lib/audio/framework/useAutomationNode.svelte";
    import EnvelopeNode from "$lib/audio/nodes/EnvelopeNode";

    let {
        name = "envelope",
        attack = 10,
        decay = 100,
        sustain = 0.7,
        release = 100,
        gate = false,
        targetParam = null,
        node = $bindable<EnvelopeNode | null>(null)
    }: {
        name?: string;
        attack?: number;
        decay?: number;
        sustain?: number;
        release?: number;
        gate?: boolean;
        targetParam?: AudioParamTargets;
        node?: EnvelopeNode | null;
    } = $props();

    const audio = useAutomationNode(
        (ctx) =>
            new EnvelopeNode(name, ctx, {
                attackMs: attack,
                decayMs: decay,
                sustain,
                releaseMs: release
            }),
        () => targetParam
    );

    let lastEnv: EnvelopeNode | null = null;
    let lastGate = false;

    $effect(() => {
        node = audio.current;
    });

    $effect(() => {
        audio.current?.setParams({
            attackMs: attack,
            decayMs: decay,
            sustain,
            releaseMs: release
        });
    });

    $effect(() => {
        const env = audio.current;
        const active = gate;
        if (!env) {
            lastEnv = null;
            lastGate = false;
            return;
        }
        if (env !== lastEnv) {
            lastEnv = env;
            lastGate = false;
        }
        if (active && !lastGate) {
            env.gateOn();
        } else if (!active && lastGate) {
            env.gateOff();
        }
        lastGate = active;
    });
</script>
