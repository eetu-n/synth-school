<script lang="ts">
    import { BaseEdge, EdgeReconnectAnchor, getBezierPath, type EdgeProps } from "@xyflow/svelte";

    let {
        id,
        sourceX,
        sourceY,
        targetX,
        targetY,
        sourcePosition,
        targetPosition,
        markerStart,
        markerEnd,
        style,
        interactionWidth,
        label,
        labelStyle,
        selected = false
    }: EdgeProps = $props();

    let reconnecting = $state(false);

    const [path, labelX, labelY] = $derived(
        getBezierPath({
            sourceX,
            sourceY,
            targetX,
            targetY,
            sourcePosition,
            targetPosition
        })
    );
</script>

{#if !reconnecting}
    <BaseEdge
        {id}
        {path}
        {labelX}
        {labelY}
        {label}
        {labelStyle}
        {markerStart}
        {markerEnd}
        {interactionWidth}
        {style}
    />
{/if}

{#if selected || reconnecting}
    <EdgeReconnectAnchor
        bind:reconnecting
        type="source"
        position={{ x: sourceX, y: sourceY }}
        size={18}
        class="patch-reconnect-anchor"
    >
        <span class="patch-reconnect-dot"></span>
    </EdgeReconnectAnchor>
    <EdgeReconnectAnchor
        bind:reconnecting
        type="target"
        position={{ x: targetX, y: targetY }}
        size={18}
        class="patch-reconnect-anchor"
    >
        <span class="patch-reconnect-dot"></span>
    </EdgeReconnectAnchor>
{/if}
