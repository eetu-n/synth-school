import { getEdgeKind, parsePortRef } from "./graph";
import { resolveNodeParams } from "./modules";
import type { ModuleType, ParamValue, PortRef, SynthPatch } from "./types";

const RESERVED_IDENTIFIERS = new Set([
    "break", "case", "catch", "class", "const", "continue", "debugger", "default", "delete",
    "do", "else", "enum", "export", "extends", "false", "finally", "for", "function", "if",
    "import", "in", "instanceof", "let", "new", "null", "return", "super", "switch", "this",
    "throw", "true", "try", "typeof", "var", "void", "while", "with", "yield", "await",
    "implements", "interface", "package", "private", "protected", "public", "static", "outputNode"
]);

function createIdentifierAllocator(ids: readonly string[]) {
    const used = new Set<string>(RESERVED_IDENTIFIERS);
    const nodeVars = new Map<string, string>();

    function alloc(raw: string): string {
        let base = raw.replace(/[^a-zA-Z0-9_$]/g, "_");
        if (!base || /^[0-9]/.test(base) || RESERVED_IDENTIFIERS.has(base)) {
            base = `_${base}`;
        }
        let candidate = base;
        let suffix = 2;
        while (used.has(candidate)) {
            candidate = `${base}_${suffix++}`;
        }
        used.add(candidate);
        return candidate;
    }

    for (const id of ids) {
        nodeVars.set(id, alloc(id));
    }

    return { nodeVars, alloc };
}

function formatLiteral(value: ParamValue): string {
    return typeof value === "string" ? JSON.stringify(value) : String(value);
}

type CvTargetPortId = "voct" | "pitch" | "cutoff" | "gain";

interface CvBinding {
    targetId: string;
    portId: CvTargetPortId;
    sources: PortRef[];
    depth: number;
}

const NODE_TYPE_IMPORTS: Record<string, string> = {
    OscNode: 'import type OscNode from "$lib/audio/nodes/OscNode";',
    SuperSawNode: 'import type SuperSawNode from "$lib/audio/nodes/SuperSawNode";',
    NoiseNode: 'import type NoiseNode from "$lib/audio/nodes/NoiseNode";',
    CascadingFilterNode: 'import type CascadingFilterNode from "$lib/audio/nodes/CascadingFilterNode";',
    VcaNode: 'import type VcaNode from "$lib/audio/nodes/VcaNode";',
    LfoNode: 'import type LfoNode from "$lib/audio/nodes/LfoNode";',
    EnvelopeNode: 'import type EnvelopeNode from "$lib/audio/nodes/EnvelopeNode";',
    ConstantCvNode: 'import type ConstantCvNode from "$lib/audio/nodes/ConstantCvNode";'
};

const COMPONENT_IMPORTS: Record<string, string> = {
    Osc: 'import Osc from "$lib/components/audio/nodes/Osc.svelte";',
    SuperSaw: 'import SuperSaw from "$lib/components/audio/nodes/SuperSaw.svelte";',
    Noise: 'import Noise from "$lib/components/audio/nodes/Noise.svelte";',
    Filter: 'import Filter from "$lib/components/audio/nodes/Filter.svelte";',
    Vca: 'import Vca from "$lib/components/audio/nodes/Vca.svelte";',
    Lfo: 'import Lfo from "$lib/components/audio/nodes/Lfo.svelte";',
    Envelope: 'import Envelope from "$lib/components/audio/nodes/Envelope.svelte";',
    MidiInput: 'import MidiInput from "$lib/components/audio/nodes/MidiInput.svelte";',
    CvGain: 'import CvGain from "$lib/components/audio/nodes/CvGain.svelte";',
    GateButton: 'import GateButton from "$lib/components/ui/inputs/GateButton.svelte";',
    Scope: 'import Scope from "$lib/components/ui/viz/Scope.svelte";',
    Frequency: 'import Frequency from "$lib/components/ui/viz/Frequency.svelte";'
};

/**
 * Generates Svelte 5 component markup representing `patch` using native audio components.
 */
export function patchToSvelte(patch: SynthPatch): string {
    const { nodeVars: varNames, alloc } = createIdentifierAllocator(patch.nodes.map((n) => n.id));
    const nodeMap = new Map(patch.nodes.map((n) => [n.id, n]));
    const paramsMap = new Map(
        patch.nodes.map((n) => [n.id, resolveNodeParams(n.type, n.params)])
    );

    const audioOutTargets = new Map<string, string[]>();
    const audioInSources = new Map<string, string[]>();
    const cvInSources = new Map<string, PortRef[]>();
    const cvOutSources = new Set<string>();
    const gateInSources = new Map<string, string[]>();

    for (const node of patch.nodes) {
        audioOutTargets.set(node.id, []);
        audioInSources.set(node.id, []);
        gateInSources.set(node.id, []);
    }

    for (const edge of patch.edges) {
        const kind = getEdgeKind(patch, edge);
        const src = parsePortRef(edge[0]);
        const tgt = parsePortRef(edge[1]);
        if (!kind || !src || !tgt) continue;

        if (kind === "audio") {
            audioOutTargets.get(src.nodeId)?.push(tgt.nodeId);
            audioInSources.get(tgt.nodeId)?.push(src.nodeId);
        } else if (kind === "cv") {
            cvOutSources.add(src.nodeId);
            const key = `${tgt.nodeId}.${tgt.portId}`;
            const list = cvInSources.get(key) ?? [];
            list.push(src);
            cvInSources.set(key, list);
        } else if (kind === "gate") {
            gateInSources.get(tgt.nodeId)?.push(src.nodeId);
        }
    }

    // Output modules with volume === 1 don't need a wrapper VCA; single-input terminal visualizers read upstream directly.
    const elidedOutputIds = new Set<string>();
    const elidedVizSource = new Map<string, string>();
    for (const node of patch.nodes) {
        const params = paramsMap.get(node.id)!;
        if (node.type === "output" && Number(params.volume) === 1) {
            elidedOutputIds.add(node.id);
        } else if (node.type === "scope" || node.type === "frequency") {
            const outgoing = audioOutTargets.get(node.id) ?? [];
            const incoming = audioInSources.get(node.id) ?? [];
            if (outgoing.length === 0 && !cvOutSources.has(node.id) && incoming.length === 1) {
                elidedVizSource.set(node.id, incoming[0]);
            }
        }
    }

    const usedComponents = new Set<string>();
    const referencedNodeTypes = new Map<string, ModuleType>();
    const directModTargets = new Map<string, Array<{ targetId: string; portId: CvTargetPortId }>>();
    const cvGainsToEmit: CvBinding[] = [];
    const referencedCvVars = new Set<string>();

    const midiGateVars = new Map<string, string>();
    const midiPitchVars = new Map<string, string>();
    const midiVelVars = new Map<string, string>();

    for (const sources of gateInSources.values()) {
        for (const srcId of sources) {
            if (nodeMap.get(srcId)?.type === "midi" && !midiGateVars.has(srcId)) {
                midiGateVars.set(srcId, alloc(`${varNames.get(srcId)!}Gate`));
            }
        }
    }

    const cvDepthKey: Record<"pitch" | "cutoff" | "gain", string> = {
        pitch: "pitchDepth",
        cutoff: "cutoffDepth",
        gain: "gainDepth"
    };

    for (const [key, sourceRefs] of cvInSources) {
        const dot = key.indexOf(".");
        const targetId = key.slice(0, dot);
        const portId = key.slice(dot + 1) as CvTargetPortId;
        const targetNode = nodeMap.get(targetId);
        if (!targetNode || sourceRefs.length === 0) continue;

        const depth =
            portId === "voct"
                ? 1200
                : Number(paramsMap.get(targetId)?.[cvDepthKey[portId]] ?? 1);
        const singleSource = sourceRefs.length === 1 ? sourceRefs[0] : undefined;
        const singleSourceType = singleSource ? nodeMap.get(singleSource.nodeId)?.type : undefined;
        const supportsDirectTarget = singleSourceType === "lfo" || singleSourceType === "envelope";

        if (singleSource && depth === 1 && supportsDirectTarget) {
            const list = directModTargets.get(singleSource.nodeId) ?? [];
            list.push({ targetId, portId });
            directModTargets.set(singleSource.nodeId, list);
            referencedNodeTypes.set(targetId, targetNode.type);
        } else {
            usedComponents.add("CvGain");
            cvGainsToEmit.push({ targetId, portId, sources: sourceRefs, depth });
            for (const src of sourceRefs) {
                const srcNode = nodeMap.get(src.nodeId);
                if (!srcNode) continue;
                if (srcNode.type === "midi") {
                    const base = varNames.get(src.nodeId)!;
                    if (src.portId === "vel") {
                        if (!midiVelVars.has(src.nodeId)) {
                            midiVelVars.set(src.nodeId, alloc(`${base}Vel`));
                        }
                    } else if (!midiPitchVars.has(src.nodeId)) {
                        midiPitchVars.set(src.nodeId, alloc(`${base}Pitch`));
                    }
                } else {
                    referencedCvVars.add(src.nodeId);
                    referencedNodeTypes.set(src.nodeId, srcNode.type);
                }
            }
            referencedNodeTypes.set(targetId, targetNode.type);
        }
    }

    const hasOutputNode = patch.nodes.some((n) => n.type === "output");

    function audioExprForNode(nodeId: string): string | null {
        if (elidedVizSource.has(nodeId)) return null;
        if (elidedOutputIds.has(nodeId)) return "outputNode";
        const node = nodeMap.get(nodeId);
        if (node) referencedNodeTypes.set(nodeId, node.type);
        return varNames.get(nodeId) ?? null;
    }

    function formatOutputProp(nodeId: string): string {
        const rawTargets = audioOutTargets.get(nodeId) ?? [];
        const exprs: string[] = [];
        for (const targetId of rawTargets) {
            const expr = audioExprForNode(targetId);
            if (expr && !exprs.includes(expr)) {
                exprs.push(expr);
            }
        }
        if (exprs.length === 0) return "outputNode={[]}";
        if (exprs.length === 1) {
            return exprs[0] === "outputNode" ? "{outputNode}" : `outputNode={${exprs[0]}}`;
        }
        return `outputNode={[${exprs.join(", ")}]}`;
    }

    function formatParamExpr(targetId: string, portId: CvTargetPortId, inArray: boolean): string {
        const v = varNames.get(targetId)!;
        if (portId === "voct") return `${v}?.detuneParam`;
        if (portId === "pitch") {
            const fmMode = paramsMap.get(targetId)?.fmMode;
            return fmMode === "linear" ? `${v}?.frequencyParam` : `${v}?.detuneParam`;
        }
        if (portId === "gain") return `${v}?.gainParam`;
        return inArray ? `...(${v}?.detuneParams ?? [])` : `${v}?.detuneParams`;
    }

    function formatDirectTargetProp(modId: string): string {
        const targets = directModTargets.get(modId);
        if (!targets || targets.length === 0) return "";
        if (targets.length === 1) {
            return `targetParam={${formatParamExpr(targets[0].targetId, targets[0].portId, false)}}`;
        }
        const items = targets.map((t) => formatParamExpr(t.targetId, t.portId, true));
        return `targetParam={[${items.join(", ")}]}`;
    }

    for (const srcId of elidedVizSource.values()) {
        const srcNode = nodeMap.get(srcId);
        if (srcNode) referencedNodeTypes.set(srcId, srcNode.type);
    }

    const templateLines: string[] = [];
    const gateNodes = patch.nodes.filter((n) => n.type === "gate");

    for (const node of patch.nodes) {
        const params = paramsMap.get(node.id)!;
        const v = varNames.get(node.id)!;
        const needsBind = referencedNodeTypes.has(node.id) || referencedCvVars.has(node.id);
        const bindAttr = needsBind ? `bind:node={${v}}` : "";

        switch (node.type) {
            case "osc": {
                usedComponents.add("Osc");
                const attrs = [
                    `type=${formatLiteral(params.waveform)}`,
                    `frequency={${params.frequency}}`,
                    bindAttr,
                    formatOutputProp(node.id)
                ].filter(Boolean);
                templateLines.push(`<Osc ${attrs.join(" ")} />`);
                break;
            }
            case "supersaw": {
                usedComponents.add("SuperSaw");
                const attrs = [
                    `frequency={${params.frequency}}`,
                    `voices={${params.voices}}`,
                    `spread={${params.spread}}`,
                    bindAttr,
                    formatOutputProp(node.id)
                ].filter(Boolean);
                templateLines.push(`<SuperSaw ${attrs.join(" ")} />`);
                break;
            }
            case "noise": {
                usedComponents.add("Noise");
                const attrs = [
                    `gain={${params.level}}`,
                    bindAttr,
                    formatOutputProp(node.id)
                ].filter(Boolean);
                templateLines.push(`<Noise ${attrs.join(" ")} />`);
                break;
            }
            case "filter": {
                usedComponents.add("Filter");
                const attrs = [
                    `type=${formatLiteral(params.type)}`,
                    `cutoff={${params.cutoff}}`,
                    `q={${params.q}}`,
                    `slope={${params.slope}}`,
                    "smooth={true}",
                    bindAttr,
                    formatOutputProp(node.id)
                ].filter(Boolean);
                templateLines.push(`<Filter ${attrs.join(" ")} />`);
                break;
            }
            case "vca": {
                usedComponents.add("Vca");
                const attrs = [
                    `gain={${params.level}}`,
                    bindAttr,
                    formatOutputProp(node.id)
                ].filter(Boolean);
                templateLines.push(`<Vca ${attrs.join(" ")} />`);
                break;
            }
            case "lfo": {
                usedComponents.add("Lfo");
                const attrs = [
                    `shape=${formatLiteral(params.shape)}`,
                    `rate={${params.rate}}`,
                    bindAttr,
                    formatDirectTargetProp(node.id)
                ].filter(Boolean);
                templateLines.push(`<Lfo ${attrs.join(" ")} />`);
                break;
            }
            case "envelope": {
                usedComponents.add("Envelope");
                const gateSources = (gateInSources.get(node.id) ?? [])
                    .map((id) =>
                        nodeMap.get(id)?.type === "midi" ? midiGateVars.get(id) : varNames.get(id)
                    )
                    .filter((name): name is string => Boolean(name));
                const gateAttr =
                    gateSources.length === 0
                        ? ""
                        : gateSources.length === 1
                          ? `gate={${gateSources[0]}}`
                          : `gate={${gateSources.join(" || ")}}`;
                const attrs = [
                    `attack={${params.attack}}`,
                    `decay={${params.decay}}`,
                    `sustain={${params.sustain}}`,
                    `release={${params.release}}`,
                    gateAttr,
                    bindAttr,
                    formatDirectTargetProp(node.id)
                ].filter(Boolean);
                templateLines.push(`<Envelope ${attrs.join(" ")} />`);
                break;
            }
            case "scope":
            case "frequency": {
                const compName = node.type === "scope" ? "Scope" : "Frequency";
                usedComponents.add(compName);
                const elidedSrc = elidedVizSource.get(node.id);
                if (elidedSrc) {
                    const srcVar = varNames.get(elidedSrc)!;
                    templateLines.push(`<${compName} inputNode={${srcVar}} />`);
                } else {
                    usedComponents.add("Vca");
                    referencedNodeTypes.set(node.id, node.type);
                    templateLines.push(`<Vca gain={1} bind:node={${v}} ${formatOutputProp(node.id)} />`);
                    templateLines.push(`<${compName} inputNode={${v}} />`);
                }
                break;
            }
            case "output": {
                if (!elidedOutputIds.has(node.id)) {
                    usedComponents.add("Vca");
                    const attrs = [
                        `gain={${params.volume}}`,
                        bindAttr,
                        "{outputNode}"
                    ].filter(Boolean);
                    templateLines.push(`<Vca ${attrs.join(" ")} />`);
                }
                break;
            }
            case "gate": {
                usedComponents.add("GateButton");
                break;
            }
            case "midi": {
                usedComponents.add("MidiInput");
                const attrs: string[] = [];
                if (typeof params.device === "string" && params.device !== "all") {
                    attrs.push(`deviceId=${formatLiteral(params.device)}`);
                }
                if (Number(params.channel) !== 0) {
                    attrs.push(`channel={${params.channel}}`);
                }
                const gateVar = midiGateVars.get(node.id);
                if (gateVar) attrs.push(`bind:gate={${gateVar}}`);
                const pitchVar = midiPitchVars.get(node.id);
                if (pitchVar) attrs.push(`bind:pitchNode={${pitchVar}}`);
                const velVar = midiVelVars.get(node.id);
                if (velVar) attrs.push(`bind:velocityNode={${velVar}}`);
                const attrStr = attrs.length > 0 ? ` ${attrs.join(" ")}` : "";
                templateLines.push(`<MidiInput${attrStr} />`);
                break;
            }
        }
    }

    function formatCvSourceVar(ref: PortRef): string {
        if (nodeMap.get(ref.nodeId)?.type === "midi") {
            return (ref.portId === "vel"
                ? midiVelVars.get(ref.nodeId)
                : midiPitchVars.get(ref.nodeId))!;
        }
        return varNames.get(ref.nodeId)!;
    }

    for (const cv of cvGainsToEmit) {
        const srcVars = cv.sources.map(formatCvSourceVar);
        const srcAttr =
            srcVars.length === 1 ? `source={${srcVars[0]}}` : `sources={[${srcVars.join(", ")}]}`;
        const targetExpr = formatParamExpr(cv.targetId, cv.portId, false);
        templateLines.push(`<CvGain ${srcAttr} gain={${cv.depth}} targetParam={${targetExpr}} />`);
    }

    for (const gateNode of gateNodes) {
        const v = varNames.get(gateNode.id)!;
        templateLines.push(`<GateButton bind:gate={${v}} label="Gate" />`);
    }

    const typeImports: string[] = [];
    if (hasOutputNode) {
        typeImports.push('import type RoutedAudioNode from "$lib/audio/framework/RoutedAudioNode";');
    }

    const nodeClassByType: Partial<Record<ModuleType, string>> = {
        osc: "OscNode",
        supersaw: "SuperSawNode",
        noise: "NoiseNode",
        filter: "CascadingFilterNode",
        vca: "VcaNode",
        lfo: "LfoNode",
        envelope: "EnvelopeNode",
        scope: "VcaNode",
        frequency: "VcaNode",
        output: "VcaNode"
    };

    const usedClassNames = new Set<string>();
    for (const nodeType of referencedNodeTypes.values()) {
        const cls = nodeClassByType[nodeType];
        if (cls) usedClassNames.add(cls);
    }
    if (midiPitchVars.size > 0 || midiVelVars.size > 0) {
        usedClassNames.add("ConstantCvNode");
    }
    for (const cls of usedClassNames) {
        typeImports.push(NODE_TYPE_IMPORTS[cls]);
    }

    const compImports = Array.from(usedComponents).map((comp) => COMPONENT_IMPORTS[comp]);

    const stateDecls: string[] = [];
    for (const gateNode of gateNodes) {
        stateDecls.push(`let ${varNames.get(gateNode.id)!} = $state(false);`);
    }
    for (const gateVar of midiGateVars.values()) {
        stateDecls.push(`let ${gateVar} = $state(false);`);
    }
    for (const cvVar of [...midiPitchVars.values(), ...midiVelVars.values()]) {
        stateDecls.push(`let ${cvVar} = $state<ConstantCvNode | null>(null);`);
    }
    for (const node of patch.nodes) {
        if (!referencedNodeTypes.has(node.id) && !referencedCvVars.has(node.id)) continue;
        const cls = nodeClassByType[node.type];
        if (!cls) continue;
        stateDecls.push(`let ${varNames.get(node.id)!} = $state<${cls} | null>(null);`);
    }

    const scriptBody: string[] = [...typeImports, ...compImports];
    if (hasOutputNode) {
        scriptBody.push(
            "",
            "let { outputNode }: { outputNode?: RoutedAudioNode | null } = $props();"
        );
    }
    if (stateDecls.length > 0) {
        scriptBody.push("", ...stateDecls);
    }

    const indentedScript = scriptBody.map((line) => (line ? `    ${line}` : "")).join("\n");
    const lines = ['<script lang="ts">', indentedScript, "</script>"];
    if (templateLines.length > 0) {
        lines.push("", ...templateLines);
    }
    return lines.join("\n");
}
