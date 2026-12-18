<script lang="ts">
    import { onDestroy, onMount, untrack } from "svelte";
    import { browser } from "$app/environment";
    import { replaceState } from "$app/navigation";
    import { page } from "$app/stores";
    import "@xyflow/svelte/dist/style.css";
    import {
        Background,
        Controls,
        SvelteFlow,
        SvelteFlowProvider,
        type EdgeTypes,
        type IsValidConnection,
        type NodeTypes,
        type OnBeforeConnect,
        type OnBeforeReconnect,
        type OnDelete,
        type OnReconnect,
        type OnReconnectEnd,
        type OnReconnectStart
    } from "@xyflow/svelte";
    import type RoutedAudioNode from "$lib/audio/framework/RoutedAudioNode";
    import Frequency from "$lib/components/ui/viz/Frequency.svelte";
    import Scope from "$lib/components/ui/viz/Scope.svelte";
    import { DEFAULT_PATCH } from "$lib/modular/defaultPatch";
    import { patchToSvelte } from "$lib/modular/exportSvelte";
    import { canConnect, createNodeId, formatPortRef, getEdgeKind } from "$lib/modular/graph";
    import { MODULE_LIST, getDefaultParams } from "$lib/modular/modules";
    import {
        edgeClassForKind,
        flowToPatch,
        formatEdgeId,
        patchToFlow,
        type PatchFlowEdge,
        type PatchFlowNode
    } from "$lib/modular/patchFlow";
    import {
        buildPatchHashUrl,
        decodePatchFromHash,
        encodePatch,
        hasHashPatch,
        removePatchFromHashUrl
    } from "$lib/modular/sharePatch";
    import {
        DEFAULT_PATCH_STORAGE_KEY,
        clearStoredPatch,
        loadStoredPatch,
        saveStoredPatch
    } from "$lib/modular/storage";
    import type { ModuleType, ParamValue, SynthPatch } from "$lib/modular/types";
    import toggleIcon from "$lib/assets/angle-up.svg?raw";
    import { themeState } from "$lib/utils/theme.svelte";
    import PatchAudio from "./PatchAudio.svelte";
    import PatchEdge from "./PatchEdge.svelte";
    import PatchModuleNode from "./PatchModuleNode.svelte";
    import { setPatchContext } from "./patchContext";

    const SAVE_DEBOUNCE_MS = 200;

    let {
        initialPatch = DEFAULT_PATCH,
        outputNode,
        storageKey = DEFAULT_PATCH_STORAGE_KEY,
        enableUrlHash = true
    }: {
        initialPatch?: SynthPatch;
        outputNode?: RoutedAudioNode | null;
        storageKey?: string | null;
        enableUrlHash?: boolean;
    } = $props();

    const initialHasHash = untrack(
        () => enableUrlHash && browser && hasHashPatch(window.location.hash)
    );
    const initialFlow = untrack(() => {
        if (initialHasHash) {
            return { nodes: [], edges: [] };
        }
        const stored = storageKey ? loadStoredPatch(storageKey) : null;
        return patchToFlow(stored ?? initialPatch);
    });

    let nodes = $state.raw<PatchFlowNode[]>(initialFlow.nodes);
    let edges = $state.raw<PatchFlowEdge[]>(initialFlow.edges);
    let gates = $state<Record<string, boolean>>({});
    let midiNotes = $state<Record<string, number | null>>({});
    let audioNodes = $state<Record<string, RoutedAudioNode | null>>({});
    let outputBus = $state<RoutedAudioNode | null>(null);
    let sidebarExpanded = $state(true);
    let showExport = $state(false);
    let copied = $state(false);
    let shareCopied = $state(false);

    let addCount = 0;
    let copyTimer: ReturnType<typeof setTimeout> | null = null;
    let shareCopyTimer: ReturnType<typeof setTimeout> | null = null;
    let saveTimer: ReturnType<typeof setTimeout> | null = null;
    let pendingSavePatch: SynthPatch | null = null;
    let skipNextSave = true;
    let reconnectingEdgeId: string | null = null;
    let reconnectSucceeded = false;
    let hashLoadToken = 0;
    let lastAppliedHash: string | null = null;
    let isDestroyed = false;

    function cancelPendingSave() {
        if (saveTimer !== null) {
            clearTimeout(saveTimer);
            saveTimer = null;
        }
        pendingSavePatch = null;
    }

    function flushPendingSave() {
        if (saveTimer !== null) {
            clearTimeout(saveTimer);
            saveTimer = null;
        }
        if (pendingSavePatch && storageKey) {
            saveStoredPatch(pendingSavePatch, storageKey);
        }
        pendingSavePatch = null;
    }

    function clearPatchHash() {
        if (!enableUrlHash || !browser) return;
        const nextUrl = removePatchFromHashUrl(window.location.href);
        if (nextUrl) {
            replaceState(
                nextUrl,
                untrack(() => $page.state)
            );
        }
        lastAppliedHash = null;
    }

    async function applyHashPatch(hash: string, fallbackToDefault: boolean) {
        const token = ++hashLoadToken;
        const decoded = await decodePatchFromHash(hash);
        if (token !== hashLoadToken || isDestroyed) return;

        if (decoded) {
            cancelPendingSave();
            skipNextSave = true;
            lastAppliedHash = hash;
            const flow = patchToFlow(decoded);
            nodes = flow.nodes;
            edges = flow.edges;
            gates = {};
            midiNotes = {};
            addCount = 0;
        } else {
            clearPatchHash();
            if (fallbackToDefault) {
                skipNextSave = true;
                const stored = storageKey ? loadStoredPatch(storageKey) : null;
                const flow = patchToFlow(stored ?? initialPatch);
                nodes = flow.nodes;
                edges = flow.edges;
                gates = {};
                midiNotes = {};
                addCount = 0;
            }
        }
    }

    onMount(() => {
        if (initialHasHash) {
            void applyHashPatch(window.location.hash, true);
        }
    });

    onDestroy(() => {
        isDestroyed = true;
        if (copyTimer !== null) {
            clearTimeout(copyTimer);
            copyTimer = null;
        }
        if (shareCopyTimer !== null) {
            clearTimeout(shareCopyTimer);
            shareCopyTimer = null;
        }
        flushPendingSave();
    });

    const patch = $derived(flowToPatch(nodes, edges));
    const exportedSvelte = $derived(showExport ? patchToSvelte(patch) : "");

    $effect(() => {
        const currentPatch = patch;
        const key = storageKey;
        if (skipNextSave) {
            skipNextSave = false;
            return;
        }
        untrack(() => clearPatchHash());
        if (!key) return;
        pendingSavePatch = currentPatch;
        if (saveTimer !== null) {
            clearTimeout(saveTimer);
        }
        saveTimer = setTimeout(() => {
            saveTimer = null;
            const toSave = pendingSavePatch;
            pendingSavePatch = null;
            if (toSave) {
                saveStoredPatch(toSave, key);
            }
        }, SAVE_DEBOUNCE_MS);
    });

    const nodeTypes: NodeTypes = {
        module: PatchModuleNode
    };

    const edgeTypes: EdgeTypes = {
        default: PatchEdge
    };

    setPatchContext({
        getAudioNode: (id: string) => audioNodes[id] ?? null,
        getGate: (id: string) => Boolean(gates[id]),
        setGate: (id: string, active: boolean) => {
            gates[id] = active;
        },
        getMidiNote: (id: string) => midiNotes[id] ?? null,
        updateParam: (id: string, key: string, value: ParamValue) => {
            nodes = nodes.map((node) =>
                node.id === id
                    ? {
                          ...node,
                          data: {
                              ...node.data,
                              params: {
                                  ...node.data.params,
                                  [key]: value
                              }
                          }
                      }
                    : node
            );
        },
        deleteNode: (id: string) => {
            nodes = nodes.filter((n) => n.id !== id);
            edges = edges.filter((e) => e.source !== id && e.target !== id);
            delete gates[id];
            delete midiNotes[id];
        }
    });

    function resolveConnection(
        source: string,
        sourceHandle: string | null | undefined,
        target: string,
        targetHandle: string | null | undefined,
        validationPatch: SynthPatch
    ) {
        if (!sourceHandle || !targetHandle) return null;
        const sourceRef = formatPortRef(source, sourceHandle);
        const targetRef = formatPortRef(target, targetHandle);
        if (!canConnect(validationPatch, sourceRef, targetRef)) return null;
        const kind = getEdgeKind(validationPatch, [sourceRef, targetRef]);
        if (!kind) return null;
        return { sourceHandle, targetHandle, kind };
    }

    function getValidationPatch(): SynthPatch {
        if (!reconnectingEdgeId) return patch;
        return flowToPatch(
            nodes,
            edges.filter((e) => e.id !== reconnectingEdgeId)
        );
    }

    const handleIsValidConnection: IsValidConnection = (connection) => {
        return (
            resolveConnection(
                connection.source,
                connection.sourceHandle,
                connection.target,
                connection.targetHandle,
                getValidationPatch()
            ) !== null
        );
    };

    const handleBeforeConnect: OnBeforeConnect<PatchFlowEdge> = (connection) => {
        const info = resolveConnection(
            connection.source,
            connection.sourceHandle,
            connection.target,
            connection.targetHandle,
            patch
        );
        if (!info) return null;
        return {
            ...connection,
            id: formatEdgeId(
                connection.source,
                info.sourceHandle,
                connection.target,
                info.targetHandle
            ),
            class: edgeClassForKind(info.kind)
        };
    };

    const handleReconnectStart: OnReconnectStart<PatchFlowEdge> = (_event, edge) => {
        reconnectingEdgeId = edge.id;
        reconnectSucceeded = false;
    };

    const handleBeforeReconnect: OnBeforeReconnect<PatchFlowEdge> = (newEdge, oldEdge) => {
        const validationPatch = flowToPatch(
            nodes,
            edges.filter((e) => e.id !== oldEdge.id)
        );
        const info = resolveConnection(
            newEdge.source,
            newEdge.sourceHandle,
            newEdge.target,
            newEdge.targetHandle,
            validationPatch
        );
        if (!info) return null;
        return {
            ...newEdge,
            id: formatEdgeId(
                newEdge.source,
                info.sourceHandle,
                newEdge.target,
                info.targetHandle
            ),
            class: edgeClassForKind(info.kind)
        };
    };

    const handleReconnect: OnReconnect<PatchFlowEdge> = () => {
        reconnectSucceeded = true;
    };

    const handleReconnectEnd: OnReconnectEnd<PatchFlowEdge> = (_event, edge) => {
        if (!reconnectSucceeded) {
            edges = edges.filter((e) => e.id !== edge.id);
        }
        reconnectingEdgeId = null;
        reconnectSucceeded = false;
    };

    const handleDelete: OnDelete<PatchFlowNode, PatchFlowEdge> = ({ nodes: deletedNodes }) => {
        for (const node of deletedNodes) {
            delete gates[node.id];
            delete midiNotes[node.id];
        }
    };

    function addModule(type: ModuleType) {
        const id = createNodeId(patch, type);
        const offset = addCount++ % 8;
        const newNode: PatchFlowNode = {
            id,
            type: "module",
            position: { x: 80 + offset * 32, y: 80 + offset * 32 },
            data: {
                type,
                params: getDefaultParams(type)
            }
        };
        nodes = [...nodes, newNode];
    }

    function resetPatch() {
        cancelPendingSave();
        skipNextSave = true;
        if (storageKey) {
            clearStoredPatch(storageKey);
        }
        clearPatchHash();
        const flow = patchToFlow(initialPatch);
        nodes = flow.nodes;
        edges = flow.edges;
        gates = {};
        midiNotes = {};
        addCount = 0;
    }

    function clearPatch() {
        clearPatchHash();
        nodes = [];
        edges = [];
        gates = {};
        midiNotes = {};
        addCount = 0;
    }

    async function sharePatch() {
        if (!browser) return;
        try {
            const encoded = await encodePatch(patch);
            if (isDestroyed) return;
            const url = buildPatchHashUrl(window.location.href, encoded);
            if (enableUrlHash) {
                lastAppliedHash = url.hash;
                replaceState(url, $page.state);
            }
            await navigator.clipboard.writeText(url.toString());
            shareCopied = true;
            if (shareCopyTimer !== null) clearTimeout(shareCopyTimer);
            shareCopyTimer = setTimeout(() => {
                shareCopyTimer = null;
                shareCopied = false;
            }, 1500);
        } catch {
            shareCopied = false;
        }
    }

    function handleHashChange() {
        if (!enableUrlHash || !browser) return;
        const currentHash = window.location.hash;
        if (!hasHashPatch(currentHash) || currentHash === lastAppliedHash) return;
        void applyHashPatch(currentHash, false);
    }

    function openExport() {
        copied = false;
        showExport = true;
    }

    function closeExport() {
        showExport = false;
    }

    async function copyExport() {
        if (!exportedSvelte) return;
        try {
            await navigator.clipboard.writeText(exportedSvelte);
            copied = true;
            if (copyTimer !== null) clearTimeout(copyTimer);
            copyTimer = setTimeout(() => {
                copyTimer = null;
                copied = false;
            }, 1500);
        } catch {
            copied = false;
        }
    }
</script>

<svelte:window
    onkeydown={(e) => {
        if (e.key === "Escape" && showExport) {
            closeExport();
        }
    }}
    onhashchange={handleHashChange}
    onpagehide={flushPendingSave}
/>

<PatchAudio {patch} bind:gates bind:midiNotes {outputNode} bind:audioNodes bind:outputBus />

<div class="flex flex-col flex-grow min-h-0 h-full w-full bg-background text-text-primary">
    <div class="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-border bg-surface">
        <div class="flex flex-wrap items-center gap-1.5">
            {#each MODULE_LIST as mod (mod.type)}
                <button type="button" class="btn btn-xs" onclick={() => addModule(mod.type)}>
                    + {mod.label}
                </button>
            {/each}
        </div>
        <div class="flex items-center gap-1.5">
            <button type="button" class="btn btn-xs" onclick={resetPatch}>Reset</button>
            <button type="button" class="btn btn-xs" onclick={clearPatch}>Clear</button>
            <button type="button" class="btn btn-xs" onclick={sharePatch}>
                {shareCopied ? "Copied" : "Share"}
            </button>
            <button type="button" class="btn btn-xs btn-primary" onclick={openExport}>
                Export Svelte
            </button>
        </div>
    </div>

    <div class="flex flex-grow min-h-0 flex-col lg:flex-row">
        <div class="flex-grow min-h-[360px] min-w-0 relative">
            <SvelteFlowProvider>
                <SvelteFlow
                    bind:nodes
                    bind:edges
                    {nodeTypes}
                    {edgeTypes}
                    isValidConnection={handleIsValidConnection}
                    onbeforeconnect={handleBeforeConnect}
                    onreconnectstart={handleReconnectStart}
                    onbeforereconnect={handleBeforeReconnect}
                    onreconnect={handleReconnect}
                    onreconnectend={handleReconnectEnd}
                    ondelete={handleDelete}
                    deleteKey={["Backspace", "Delete"]}
                    colorMode={themeState.darkMode ? "dark" : "light"}
                    fitView
                    fitViewOptions={{ padding: 0.15 }}
                    proOptions={{ hideAttribution: true }}
                >
                    <Background />
                    <Controls />
                </SvelteFlow>
            </SvelteFlowProvider>
        </div>

        <div class="relative flex-shrink-0 flex flex-col lg:flex-row">
            <button
                type="button"
                class="absolute cursor-pointer bg-surface text-text-secondary hover:text-text-primary border border-border shadow-sm transition-colors z-20 flex items-center justify-center bottom-full right-2 border-b-0 rounded-tl-md rounded-tr-md px-3 py-1 lg:bottom-auto lg:top-2 lg:right-full lg:border-b lg:border-r-0 lg:rounded-tr-none lg:rounded-tl-md lg:rounded-bl-md lg:px-1 lg:py-3"
                onclick={() => (sidebarExpanded = !sidebarExpanded)}
                aria-label="Toggle Sidebar"
                aria-expanded={sidebarExpanded}
            >
                <div
                    class="w-3.5 h-3.5 fill-current transition-transform duration-300 ease-in-out {sidebarExpanded
                        ? 'rotate-180 lg:rotate-90'
                        : 'rotate-0 lg:-rotate-90'}"
                >
                    {@html toggleIcon}
                </div>
            </button>

            <aside
                class="transition-all duration-300 ease-in-out bg-surface flex-shrink-0 overflow-x-hidden {sidebarExpanded
                    ? 'w-full max-h-96 overflow-y-auto border-t border-border lg:w-72 lg:max-h-none lg:h-full lg:border-t-0 lg:border-l'
                    : 'w-full max-h-0 overflow-hidden border-t-0 lg:w-0 lg:max-h-none lg:h-full lg:border-l-0'}"
            >
                <div class="w-full lg:w-72 p-3 flex flex-col gap-4">
                    <div class="flex flex-col gap-1.5">
                        <span class="text-[10px] uppercase font-bold tracking-wider text-text-secondary">
                            Output
                        </span>
                        <div class="rounded-lg border border-border overflow-hidden bg-surface">
                            <Scope frameless inputNode={outputBus} />
                        </div>
                        <div class="rounded-lg border border-border overflow-hidden bg-surface">
                            <Frequency frameless inputNode={outputBus} />
                        </div>
                    </div>

                    <div class="flex flex-wrap items-center gap-3 text-xs text-text-secondary">
                        <span class="inline-flex items-center gap-1.5">
                            <span class="w-2.5 h-2.5 rounded-full bg-patch-audio"></span>
                            Audio
                        </span>
                        <span class="inline-flex items-center gap-1.5">
                            <span class="w-2.5 h-2.5 rounded-full bg-patch-cv"></span>
                            CV
                        </span>
                        <span class="inline-flex items-center gap-1.5">
                            <span class="w-2.5 h-2.5 rounded-full bg-patch-gate"></span>
                            Gate
                        </span>
                    </div>
                </div>
            </aside>
        </div>
    </div>
</div>

{#if showExport}
    <div class="fixed inset-0 z-50 flex items-center justify-center p-4">
        <button
            type="button"
            aria-label="Close"
            class="absolute inset-0 bg-black/60 cursor-default"
            onclick={closeExport}
        ></button>
        <div
            role="dialog"
            aria-modal="true"
            aria-label="Export Svelte"
            class="relative z-10 w-full max-w-3xl max-h-[80vh] flex flex-col rounded-xl border border-border bg-surface text-text-primary shadow-2xl overflow-hidden"
        >
            <div class="flex items-center justify-between gap-2 px-4 py-2.5 border-b border-border bg-base-200/70">
                <span class="text-sm font-bold">Export Svelte</span>
                <div class="flex items-center gap-2">
                    <button type="button" class="btn btn-xs btn-primary" onclick={copyExport}>
                        {copied ? "Copied" : "Copy"}
                    </button>
                    <button
                        type="button"
                        class="btn btn-xs"
                        aria-label="Close"
                        onclick={closeExport}
                    >
                        ×
                    </button>
                </div>
            </div>
            <pre class="p-4 overflow-auto text-xs font-mono leading-relaxed bg-background text-text-primary"><code>{exportedSvelte}</code></pre>
        </div>
    </div>
{/if}
