<script lang="ts">
  import { onDestroy } from 'svelte';
  import SynthModuleNode from './SynthModuleNode.svelte';
  import PatchCable from './PatchCable.svelte';
  import TsPlug from './TsPlug.svelte';
  import { PLUG_LENGTH } from '$lib/modular/geometry';
  import type { ModuleNode, PatchMap } from '$lib/modular/types';
  import { dirToAngleDeg } from '$lib/modular/cableGeometry';
  import { ModularDragController } from '$lib/modular/dragController.svelte';

  let {
    nodes = [],
    patches = $bindable({})
  }: {
    nodes: ModuleNode[];
    patches?: PatchMap;
  } = $props();

  const controller = new ModularDragController({
    getNodes: () => nodes,
    getPatches: () => patches,
    onPatchesChange: (nextPatches) => {
      patches = nextPatches;
    }
  });
  onDestroy(() => controller.destroy());

  $effect(() => {
    controller.syncMobileScroll();
  });

  function handlePlugKeydown(sourceId: string, outputIndex: number, event: KeyboardEvent) {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      controller.connectFirstValidTarget(sourceId, outputIndex);
    }
  }
</script>

<div
  bind:this={controller.containerEl}
  bind:clientWidth={controller.containerWidth}
  bind:clientHeight={controller.containerHeight}
  data-pan-target
  class="modular-rack relative w-full h-full min-h-[500px] flex-grow select-none"
  class:overflow-x-auto={controller.axis === 'x'}
  class:overflow-y-hidden={controller.axis === 'x'}
  class:overflow-y-auto={controller.axis === 'y'}
  class:overflow-x-hidden={controller.axis === 'y'}
  class:cursor-grab={!controller.activeDrag && !controller.isPanning}
  class:cursor-grabbing={controller.isPanning}
  onwheel={(e) => controller.handleWheel(e)}
  onpointerdown={(e) => controller.handleContainerPointerDown(e)}
  onpointermove={(e) => controller.handlePointerMove(e)}
  onpointerup={() => controller.handlePointerUp()}
  onpointercancel={() => controller.handlePointerUp()}
  role="region"
  aria-label="Modular Synthesizer Learning Rack"
>
  <div
    class="world relative"
    style="width: {controller.rackWidth > 0 ? `${controller.rackWidth}px` : '100%'}; height: {controller.rackHeight}px;"
  >
    <!-- Background dot grid layer (z-0) -->
    <svg class="absolute inset-0 w-full h-full pointer-events-none z-0">
      <defs>
        <pattern id="rack-dots" x="0" y="0" width="60" height="60" patternUnits="userSpaceOnUse">
          <circle cx="30" cy="30" r="1.5" fill="var(--color-grid)" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#rack-dots)" data-pan-target class="pointer-events-auto" />
    </svg>

    <!-- HTML Nodes Layer (z-10) -->
    <div class="absolute inset-0 pointer-events-none z-10">
      {#each controller.layoutedNodes as node (node.id)}
        <div
          class="absolute pointer-events-auto"
          style="left: {node.position.x}px; top: {node.position.y}px;"
        >
          <SynthModuleNode
            {node}
            axis={controller.axis}
            unlocked={controller.isNodeUnlocked(node.id)}
            connectable={controller.isConnectable(node.id)}
            selected={controller.displayedDrag?.hoveredTargetId === node.id}
            onMeasure={(id, m) => controller.updateMeasurements(id, m)}
          />
        </div>
      {/each}
    </div>

    <!-- Cables & Plugs SVG Layer (z-20, in front of nodes and jacks) -->
    <svg class="absolute inset-0 w-full h-full pointer-events-none overflow-visible z-20">
      {#each Object.entries(patches) as [targetId, patch] (targetId)}
        {@const drag = controller.displayedDrag}
        {@const isReconnecting = drag?.type === 'reconnect' && drag.originalTargetId === targetId}
        {@const sourceNode = controller.getNode(patch.sourceId)}
        {@const sourcePort = sourceNode?.ports.outputs[patch.outputIndex]}
        {@const targetNode = controller.getNode(targetId)}
        {#if sourcePort && targetNode}
          {@const hoveredNode =
            isReconnecting && drag?.hoveredTargetId
              ? controller.getNode(drag.hoveredTargetId)
              : undefined}
          <PatchCable
            {targetId}
            {sourcePort}
            targetPos={isReconnecting && drag ? drag.to : targetNode.ports.input.pos}
            targetDir={isReconnecting
              ? hoveredNode
                ? hoveredNode.ports.input.dir
                : { x: -sourcePort.dir.x, y: -sourcePort.dir.y }
              : targetNode.ports.input.dir}
            dragging={isReconnecting}
            scrub={isReconnecting && drag ? drag.scrub : 1}
            onStartReconnect={(id, e) => controller.startReconnect(id, e)}
            onDisconnect={(id) => controller.disconnect(id)}
          />
        {/if}
      {/each}

      {#if controller.displayedDrag?.type === 'new'}
        {@const drag = controller.displayedDrag}
        {@const sourceNode = controller.getNode(drag.sourceId)}
        {@const sourcePort = sourceNode?.ports.outputs[drag.outputIndex]}
        {#if sourcePort}
          {@const hoveredNode = drag.hoveredTargetId
            ? controller.getNode(drag.hoveredTargetId)
            : undefined}
          <PatchCable
            {sourcePort}
            targetPos={drag.to}
            targetDir={hoveredNode
              ? hoveredNode.ports.input.dir
              : { x: -sourcePort.dir.x, y: -sourcePort.dir.y }}
            dragging={true}
            scrub={drag.scrub}
          />
        {/if}
      {/if}

      {#each controller.layoutedNodes as node (node.id)}
        {@const hitHalf = node.ports.outputs.length > 1 ? 16 : 20}
        {#each node.ports.outputs as output, outputIndex (outputIndex)}
          {#if controller.isOutputAvailable(node.id, outputIndex)}
            {@const outputAngleDeg = dirToAngleDeg(output.dir)}
            {@const tipX = output.pos.x + output.dir.x * PLUG_LENGTH}
            {@const tipY = output.pos.y + output.dir.y * PLUG_LENGTH}
            <g
              transform="translate({tipX}, {tipY})"
              class="pointer-events-auto touch-none cursor-grab hover:brightness-110 active:cursor-grabbing transition-[filter]"
              onpointerdown={(e) => controller.startNewDrag(node.id, outputIndex, e)}
              onkeydown={(e) => handlePlugKeydown(node.id, outputIndex, e)}
              role="button"
              tabindex="0"
              aria-label={node.ports.outputs.length > 1
                ? `Drag patch cable ${outputIndex + 1} from ${node.title}`
                : `Drag patch cable from ${node.title}`}
            >
              <g transform="rotate({outputAngleDeg})">
                <rect
                  x={-PLUG_LENGTH}
                  y={-hitHalf}
                  width={PLUG_LENGTH + 6}
                  height={hitHalf * 2}
                  fill="transparent"
                />
              </g>
              <TsPlug
                color="var(--color-primary)"
                insertion={0}
                angle={outputAngleDeg}
                animate={false}
              />
            </g>
          {/if}
        {/each}
      {/each}
    </svg>
  </div>
</div>
