<script lang="ts">
    import { untrack } from "svelte";
    import type AutomationNode from "$lib/audio/framework/AutomationNode";
    import type RoutedAudioNode from "$lib/audio/framework/RoutedAudioNode";
    import { audioState } from "$lib/audio/framework/audioState.svelte";
    import type { AudioParamTargets } from "$lib/audio/framework/useAutomationNode.svelte";
    import { useSilentSink } from "$lib/audio/framework/useSilentSink.svelte";
    import CascadingFilterNode from "$lib/audio/nodes/CascadingFilterNode";
    import type { CvSourceNode } from "$lib/audio/nodes/CvGainNode";
    import type EnvelopeNode from "$lib/audio/nodes/EnvelopeNode";
    import type { FilterType } from "$lib/audio/nodes/FilterResponseAnalyzer";
    import type LfoNode from "$lib/audio/nodes/LfoNode";
    import type NoiseNode from "$lib/audio/nodes/NoiseNode";
    import OscNode, { type OscWaveform } from "$lib/audio/nodes/OscNode";
    import SuperSawNode from "$lib/audio/nodes/SuperSawNode";
    import VcaNode from "$lib/audio/nodes/VcaNode";
    import CvGain from "$lib/components/audio/nodes/CvGain.svelte";
    import Envelope from "$lib/components/audio/nodes/Envelope.svelte";
    import Filter from "$lib/components/audio/nodes/Filter.svelte";
    import Lfo from "$lib/components/audio/nodes/Lfo.svelte";
    import Noise from "$lib/components/audio/nodes/Noise.svelte";
    import Osc from "$lib/components/audio/nodes/Osc.svelte";
    import SuperSaw from "$lib/components/audio/nodes/SuperSaw.svelte";
    import Vca from "$lib/components/audio/nodes/Vca.svelte";
    import { getEdgeKind, parsePortRef } from "$lib/modular/graph";
    import { resolveNodeParams } from "$lib/modular/modules";
    import type { ParamValue, PatchNodeSpec, SynthPatch } from "$lib/modular/types";

    type CvPortId = "pitch" | "cutoff" | "gain";

    interface CvInputGroup {
        key: string;
        targetId: string;
        portId: CvPortId;
        sourceIds: string[];
    }

    const CV_DEPTH_KEYS: Readonly<Record<CvPortId, string>> = {
        pitch: "pitchDepth",
        cutoff: "cutoffDepth",
        gain: "gainDepth"
    };

    let {
        patch,
        gates = {},
        outputNode,
        audioNodes = $bindable<Record<string, RoutedAudioNode | null>>({}),
        outputBus = $bindable<RoutedAudioNode | null>(null)
    }: {
        patch: SynthPatch;
        gates?: Readonly<Record<string, boolean>>;
        outputNode?: RoutedAudioNode | null;
        audioNodes?: Record<string, RoutedAudioNode | null>;
        outputBus?: RoutedAudioNode | null;
    } = $props();

    let internalOutputBus = $state<VcaNode | null>(null);
    let automationNodes = $state<Record<string, AutomationNode | null>>({});

    $effect(() => {
        outputBus = internalOutputBus;
    });

    function setAudioNode(id: string, instance: RoutedAudioNode | null) {
        if (audioNodes[id] !== instance) {
            audioNodes[id] = instance;
        }
    }

    function setAutomationNode(id: string, instance: AutomationNode | null) {
        if (automationNodes[id] !== instance) {
            automationNodes[id] = instance;
        }
    }

    $effect(() => {
        const validIds = new Set(patch.nodes.map((n) => n.id));
        untrack(() => {
            for (const id of Object.keys(audioNodes)) {
                if (!validIds.has(id)) {
                    delete audioNodes[id];
                }
            }
            for (const id of Object.keys(automationNodes)) {
                if (!validIds.has(id)) {
                    delete automationNodes[id];
                }
            }
        });
    });

    const resolvedParams = $derived.by(() => {
        const map = new Map<string, Record<string, ParamValue>>();
        for (const node of patch.nodes) {
            map.set(node.id, resolveNodeParams(node.type, node.params));
        }
        return map;
    });

    const routing = $derived.by(() => {
        const audioOutIds = new Map<string, string[]>();
        const gateInIds = new Map<string, string[]>();
        const cvMap = new Map<string, CvInputGroup>();

        for (const edge of patch.edges) {
            const kind = getEdgeKind(patch, edge);
            const src = parsePortRef(edge[0]);
            const tgt = parsePortRef(edge[1]);
            if (!kind || !src || !tgt) continue;

            if (kind === "audio") {
                const targets = audioOutIds.get(src.nodeId) ?? [];
                if (!targets.includes(tgt.nodeId)) {
                    targets.push(tgt.nodeId);
                    audioOutIds.set(src.nodeId, targets);
                }
            } else if (kind === "gate") {
                const sources = gateInIds.get(tgt.nodeId) ?? [];
                if (!sources.includes(src.nodeId)) {
                    sources.push(src.nodeId);
                    gateInIds.set(tgt.nodeId, sources);
                }
            } else if (
                tgt.portId === "pitch" ||
                tgt.portId === "cutoff" ||
                tgt.portId === "gain"
            ) {
                const key = `${tgt.nodeId}.${tgt.portId}`;
                let group = cvMap.get(key);
                if (!group) {
                    group = {
                        key,
                        targetId: tgt.nodeId,
                        portId: tgt.portId,
                        sourceIds: []
                    };
                    cvMap.set(key, group);
                }
                if (!group.sourceIds.includes(src.nodeId)) {
                    group.sourceIds.push(src.nodeId);
                }
            }
        }

        return {
            audioOutIds,
            gateInIds,
            cvInputs: Array.from(cvMap.values())
        };
    });

    const hasVisualizer = $derived(
        patch.nodes.some((n) => n.type === "scope" || n.type === "frequency")
    );
    const silentSink = useSilentSink("modular_viz_sink", () => hasVisualizer);

    function getAudioOutputs(node: PatchNodeSpec): RoutedAudioNode[] {
        const targets: RoutedAudioNode[] = [];
        for (const targetId of routing.audioOutIds.get(node.id) ?? []) {
            const target = audioNodes[targetId];
            if (target) {
                targets.push(target);
            }
        }
        if ((node.type === "scope" || node.type === "frequency") && silentSink.current) {
            targets.push(silentSink.current);
        }
        return targets;
    }

    function isEnvelopeGated(nodeId: string): boolean {
        const sourceIds = routing.gateInIds.get(nodeId) ?? [];
        return sourceIds.some((id) => Boolean(gates[id]));
    }

    function getCvSources(sourceIds: readonly string[]): CvSourceNode[] {
        return sourceIds
            .map((id) => automationNodes[id] ?? audioNodes[id])
            .filter((n): n is CvSourceNode => n != null);
    }

    function getCvDepth(targetId: string, portId: CvPortId): number {
        return Number(resolvedParams.get(targetId)?.[CV_DEPTH_KEYS[portId]] ?? 1);
    }

    function getCvTargetParam(targetId: string, portId: CvPortId): AudioParamTargets {
        const target = audioNodes[targetId];
        if (portId === "pitch" && (target instanceof OscNode || target instanceof SuperSawNode)) {
            return resolvedParams.get(targetId)?.fmMode === "linear"
                ? target.frequencyParam
                : target.detuneParam;
        }
        if (portId === "cutoff" && target instanceof CascadingFilterNode) return target.detuneParams;
        if (portId === "gain" && target instanceof VcaNode) return target.gainParam;
        return null;
    }
</script>

<Vca
    name="patch_output"
    gain={1}
    outputNode={outputNode !== undefined ? (outputNode ? [outputNode] : []) : audioState.preMasterNode}
    bind:node={internalOutputBus}
/>

{#each patch.nodes as node (node.id)}
    {@const params = resolvedParams.get(node.id) ?? node.params}
    {#if node.type === "osc"}
        <Osc
            name={node.id}
            type={params.waveform as OscWaveform}
            frequency={Number(params.frequency)}
            outputNode={getAudioOutputs(node)}
            bind:node={
                () => (audioNodes[node.id] as OscNode | null) ?? null,
                (instance) => setAudioNode(node.id, instance)
            }
        />
    {:else if node.type === "supersaw"}
        <SuperSaw
            name={node.id}
            frequency={Number(params.frequency)}
            voices={Number(params.voices)}
            spread={Number(params.spread)}
            outputNode={getAudioOutputs(node)}
            bind:node={
                () => (audioNodes[node.id] as SuperSawNode | null) ?? null,
                (instance) => setAudioNode(node.id, instance)
            }
        />
    {:else if node.type === "noise"}
        <Noise
            name={node.id}
            gain={Number(params.level)}
            outputNode={getAudioOutputs(node)}
            bind:node={
                () => (audioNodes[node.id] as NoiseNode | null) ?? null,
                (instance) => setAudioNode(node.id, instance)
            }
        />
    {:else if node.type === "filter"}
        <Filter
            name={node.id}
            type={params.type as FilterType}
            cutoff={Number(params.cutoff)}
            q={Number(params.q)}
            slope={Number(params.slope)}
            smooth={true}
            outputNode={getAudioOutputs(node)}
            bind:node={
                () => (audioNodes[node.id] as CascadingFilterNode | null) ?? null,
                (instance) => setAudioNode(node.id, instance)
            }
        />
    {:else if node.type === "vca"}
        <Vca
            name={node.id}
            gain={Number(params.level)}
            outputNode={getAudioOutputs(node)}
            bind:node={
                () => (audioNodes[node.id] as VcaNode | null) ?? null,
                (instance) => setAudioNode(node.id, instance)
            }
        />
    {:else if node.type === "lfo"}
        <Lfo
            name={node.id}
            shape={params.shape as OscWaveform}
            rate={Number(params.rate)}
            targetParam={null}
            bind:node={
                () => (automationNodes[node.id] as LfoNode | null) ?? null,
                (instance) => setAutomationNode(node.id, instance)
            }
        />
    {:else if node.type === "envelope"}
        <Envelope
            name={node.id}
            attack={Number(params.attack)}
            decay={Number(params.decay)}
            sustain={Number(params.sustain)}
            release={Number(params.release)}
            gate={isEnvelopeGated(node.id)}
            targetParam={null}
            bind:node={
                () => (automationNodes[node.id] as EnvelopeNode | null) ?? null,
                (instance) => setAutomationNode(node.id, instance)
            }
        />
    {:else if node.type === "scope" || node.type === "frequency"}
        <Vca
            name={node.id}
            gain={1}
            outputNode={getAudioOutputs(node)}
            bind:node={
                () => (audioNodes[node.id] as VcaNode | null) ?? null,
                (instance) => setAudioNode(node.id, instance)
            }
        />
    {:else if node.type === "output"}
        <Vca
            name={node.id}
            gain={Number(params.volume)}
            outputNode={internalOutputBus ? [internalOutputBus] : []}
            bind:node={
                () => (audioNodes[node.id] as VcaNode | null) ?? null,
                (instance) => setAudioNode(node.id, instance)
            }
        />
    {/if}
{/each}

{#each routing.cvInputs as cv (cv.key)}
    <CvGain
        name={`cv_${cv.key}`}
        sources={getCvSources(cv.sourceIds)}
        gain={getCvDepth(cv.targetId, cv.portId)}
        targetParam={getCvTargetParam(cv.targetId, cv.portId)}
    />
{/each}
