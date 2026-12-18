<script lang="ts">
    import { Handle, Position, type NodeProps } from "@xyflow/svelte";
    import GateButton from "$lib/components/ui/inputs/GateButton.svelte";
    import Knob from "$lib/components/ui/inputs/Knob.svelte";
    import Frequency from "$lib/components/ui/viz/Frequency.svelte";
    import Scope from "$lib/components/ui/viz/Scope.svelte";
    import { MODULES, getParamUnit } from "$lib/modular/modules";
    import type { PatchFlowNode } from "$lib/modular/patchFlow";
    import type { EnumParamDef, NumberParamDef } from "$lib/modular/types";
    import { getPatchContext } from "./patchContext";

    let { id, data, selected = false }: NodeProps<PatchFlowNode> = $props();

    const ctx = getPatchContext();
    const def = $derived(MODULES[data.type]);

    const enumParams = $derived(
        Object.entries(def.params).filter((entry): entry is [string, EnumParamDef] => entry[1].kind === "enum")
    );
    const numberParams = $derived(
        Object.entries(def.params).filter(
            (entry): entry is [string, NumberParamDef] => entry[1].kind === "number"
        )
    );
</script>

<div
    class="rounded-lg border bg-surface text-text-primary shadow-md select-none {data.type === 'scope' ||
    data.type === 'frequency'
        ? 'w-64'
        : 'min-w-[176px] max-w-[248px]'} {selected ? 'border-primary ring-2 ring-primary/30' : 'border-border'}"
>
    <div class="flex items-center justify-between gap-2 px-2.5 py-1.5 border-b border-border bg-base-200/70 rounded-t-lg">
        <div class="flex items-baseline gap-1.5 min-w-0">
            <span class="text-xs font-bold tracking-tight truncate">{def.label}</span>
            <span class="text-[10px] font-mono text-text-secondary">{id}</span>
        </div>
        <button
            type="button"
            class="nodrag nopan inline-flex items-center justify-center w-5 h-5 rounded text-text-secondary hover:text-text-primary hover:bg-base-300/60 transition-colors text-xs leading-none cursor-pointer"
            aria-label="Remove {def.label}"
            onclick={() => ctx.deleteNode(id)}
        >
            ×
        </button>
    </div>

    {#if def.inputs.length > 0 || def.outputs.length > 0}
        <div class="flex items-start justify-between gap-4 py-1.5 border-b border-border">
            {#if def.inputs.length > 0}
                <div class="flex flex-col gap-1">
                    {#each def.inputs as port (port.id)}
                        <div class="relative flex items-center pl-3 pr-1 h-5 text-[11px] font-medium text-text-secondary">
                            <Handle
                                type="target"
                                position={Position.Left}
                                id={port.id}
                                class="patch-handle patch-handle-{port.kind}"
                            />
                            <span>{port.label}</span>
                        </div>
                    {/each}
                </div>
            {/if}

            {#if def.outputs.length > 0}
                <div class="flex flex-col gap-1 items-end ml-auto">
                    {#each def.outputs as port (port.id)}
                        <div class="relative flex items-center justify-end pr-3 pl-1 h-5 text-[11px] font-medium text-text-secondary">
                            <span>{port.label}</span>
                            <Handle
                                type="source"
                                position={Position.Right}
                                id={port.id}
                                class="patch-handle patch-handle-{port.kind}"
                            />
                        </div>
                    {/each}
                </div>
            {/if}
        </div>
    {/if}

    {#if data.type === "gate" || data.type === "scope" || data.type === "frequency" || enumParams.length > 0 || numberParams.length > 0}
        <div class="nodrag nopan nowheel p-2.5 flex flex-col gap-2.5">
            {#if data.type === "gate"}
                <GateButton
                    label="Gate"
                    activeLabel="Gate"
                    class="w-full btn-sm"
                    bind:gate={
                        () => ctx.getGate(id),
                        (active) => ctx.setGate(id, active)
                    }
                />
            {:else if data.type === "scope" || data.type === "frequency"}
                <div class="rounded border border-border overflow-hidden bg-surface">
                    {#if data.type === "scope"}
                        <Scope frameless inputNode={ctx.getAudioNode(id)} />
                    {:else}
                        <Frequency frameless inputNode={ctx.getAudioNode(id)} />
                    {/if}
                </div>
            {/if}

            {#each enumParams as [key, paramDef] (key)}
                <div class="flex flex-col gap-1">
                    <span class="text-[10px] uppercase font-bold tracking-wider text-text-secondary leading-none">
                        {paramDef.label}
                    </span>
                    <div class="inline-flex rounded border border-border bg-background p-0.5 gap-0.5">
                        {#each paramDef.options as opt (opt.value)}
                            {@const active = data.params[key] === opt.value}
                            <button
                                type="button"
                                aria-pressed={active}
                                class="flex-1 px-1.5 py-0.5 text-[11px] font-medium rounded transition-colors cursor-pointer whitespace-nowrap {active
                                    ? 'bg-primary text-primary-content'
                                    : 'text-text-secondary hover:text-text-primary'}"
                                onclick={() => ctx.updateParam(id, key, opt.value)}
                            >
                                {opt.label}
                            </button>
                        {/each}
                    </div>
                </div>
            {/each}

            {#if numberParams.length > 0}
                <div class="flex flex-wrap justify-center gap-2.5">
                    {#each numberParams as [key, paramDef] (key)}
                        <Knob
                            size={46}
                            label={paramDef.label}
                            min={paramDef.min}
                            max={paramDef.max}
                            step={paramDef.step ?? 0.01}
                            scale={paramDef.scale ?? "linear"}
                            unit={getParamUnit(paramDef, data.params)}
                            defaultValue={paramDef.default}
                            bind:value={
                                () => Number(data.params[key] ?? paramDef.default),
                                (v) => ctx.updateParam(id, key, v)
                            }
                        />
                    {/each}
                </div>
            {/if}
        </div>
    {/if}
</div>
