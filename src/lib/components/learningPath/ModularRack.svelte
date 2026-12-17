<script lang="ts">
  import { onDestroy, untrack } from 'svelte';
  import { fade } from 'svelte/transition';
  import SynthModuleNode from './SynthModuleNode.svelte';
  import PatchCable from './PatchCable.svelte';
  import TsPlug from './TsPlug.svelte';
  import PatchBurstEffects from './effects/PatchBurstEffects.svelte';
  import RackGridRipple from './effects/RackGridRipple.svelte';
  import { PLUG_LENGTH, RACK_GRID_OFFSET, RACK_GRID_SPACING } from '$lib/learningPath/geometry';
  import type { ModuleNode, PatchMap } from '$lib/learningPath/types';
  import { computeRetractCableVisuals, dirToAngleDeg } from '$lib/learningPath/cableGeometry';
  import { RackController } from '$lib/learningPath/rackController.svelte';
  import { studentProgress } from '$lib/curriculum/progress.svelte';
  import { getDevMode } from '$lib/utils/devMode.svelte';
  import { prefersReducedMotion } from '$lib/utils/reducedMotion';

  let {
    nodes = [],
    patches = $bindable<PatchMap | undefined>(undefined),
    unlockAll
  }: {
    nodes: ModuleNode[];
    patches?: PatchMap;
    unlockAll?: boolean;
  } = $props();

  const devMode = getDevMode();
  studentProgress.init();
  const activePatches = $derived(patches ?? studentProgress.patches);
  let hasLoaded = $state(false);

  const controller = new RackController({
    getNodes: () => nodes,
    getPatches: () => activePatches,
    getUnlockAll: () => unlockAll ?? devMode.unlocked,
    getCompletedNodeIds: () => studentProgress.completedModuleIds,
    onPatchesChange: (nextPatches) => {
      if (patches !== undefined) {
        patches = nextPatches;
      } else {
        studentProgress.setPatches(nextPatches);
      }
    }
  });
  onDestroy(() => controller.destroy());

  $effect(() => {
    const ready = controller.viewport.isReady;
    const axis = controller.viewport.axis;
    const el = controller.viewport.containerEl;
    untrack(() => {
      if (axis !== 'y') {
        controller.viewport.resetMobileScroll(
          ready ? () => studentProgress.consumePendingReveal() : undefined
        );
        return;
      }
      if (ready && el) {
        controller.viewport.syncMobileScroll({
          completedIds: studentProgress.completedModuleIds,
          lastCompletedId: studentProgress.lastCompletedModuleId,
          consumeReveal: () => studentProgress.consumePendingReveal()
        });
      }
    });
    if (!hasLoaded && ready) {
      hasLoaded = true;
    }
  });

  $effect(() => {
    const drag = controller.displayedDrag;
    const targetId = drag?.hoveredTargetId ?? null;
    const scrub = drag?.scrub ?? 0;
    untrack(() => controller.feedback.syncThresholds(targetId, scrub));
  });

  function handlePlugKeydown(sourceId: string, outputIndex: number, event: KeyboardEvent) {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      controller.connectFirstValidTarget(sourceId, outputIndex);
    }
  }
</script>

<div class="relative w-full h-full min-h-0 overflow-hidden flex-grow">
  <div
    bind:this={controller.viewport.containerEl}
    bind:clientWidth={controller.viewport.containerWidth}
    bind:clientHeight={controller.viewport.containerHeight}
    data-pan-target
    class="modular-rack relative w-full h-full select-none"
    class:opacity-0={!hasLoaded}
    class:pointer-events-none={!hasLoaded}
    class:overflow-x-auto={controller.viewport.axis === 'x'}
    class:overflow-x-hidden={controller.viewport.axis === 'y'}
    class:overflow-y-hidden={controller.viewport.axis === 'x'}
    class:overflow-y-auto={controller.viewport.axis === 'y'}
    class:cursor-grab={!controller.activeDrag && !controller.viewport.isPanning && !controller.viewport.isPhaseScrolling}
    class:cursor-grabbing={controller.viewport.isPanning || controller.viewport.isPhaseScrolling}
    class:touch-pan-y={controller.viewport.axis === 'y'}
    onwheel={(e) => controller.viewport.handleWheel(e)}
    ontouchstart={() => controller.viewport.cancelScrollAnimation()}
    onpointerdown={(e) => controller.handleContainerPointerDown(e)}
    onpointermove={(e) => controller.handlePointerMove(e)}
    onpointerup={(e) => controller.handlePointerUp(e)}
    onpointercancel={(e) => controller.handlePointerCancel(e)}
    onlostpointercapture={(e) => {
      if (e.target === e.currentTarget) controller.handlePointerCancel(e);
    }}
    onclickcapture={(e) => controller.viewport.handleClickCapture(e)}
    role="region"
    aria-label="Modular Synthesizer Learning Rack"
  >
  <div
    class="world relative"
    style="width: {controller.viewport.rackWidth > 0 ? `${controller.viewport.rackWidth}px` : '100%'}; height: {controller.viewport.rackHeight}px;"
  >
    <!-- Background dot grid layer (z-0) -->
    <svg class="absolute inset-0 w-full h-full pointer-events-none z-0">
      <defs>
        <pattern
          id="rack-dots"
          x="0"
          y="0"
          width={RACK_GRID_SPACING}
          height={RACK_GRID_SPACING}
          patternUnits="userSpaceOnUse"
        >
          <circle cx={RACK_GRID_OFFSET} cy={RACK_GRID_OFFSET} r="1.5" fill="var(--color-grid)" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#rack-dots)" data-pan-target class="pointer-events-auto" />
      <RackGridRipple
        bursts={controller.feedback.activeBursts}
        rackWidth={controller.viewport.rackWidth}
        rackHeight={controller.viewport.rackHeight}
      />
    </svg>

    <!-- HTML Nodes Layer (z-10) -->
    <div class="absolute inset-0 pointer-events-none z-10">
      {#each controller.viewport.layoutedNodes as node (node.id)}
        <div
          class="absolute pointer-events-auto"
          style="left: {node.position.x}px; top: {node.position.y}px;"
        >
          <SynthModuleNode
            {node}
            axis={controller.viewport.axis}
            unlocked={controller.isNodeUnlocked(node.id)}
            connectable={controller.isConnectable(node.id)}
            selected={controller.displayedDrag?.hoveredTargetId === node.id}
            insertScrub={controller.getTargetInsertScrub(node.id)}
            impactSeq={controller.feedback.getKickSeq(node.id)}
            onMeasure={(id, m) => controller.viewport.updateMeasurements(id, m)}
          />
        </div>
      {/each}
    </div>

    <!-- Cables & Plugs SVG Layer (z-20, in front of nodes and jacks) -->
    <svg class="absolute inset-0 w-full h-full pointer-events-none overflow-visible z-20">
      {#each Object.entries(activePatches) as [targetId, patch] (targetId)}
        {@const drag = controller.displayedDrag}
        {@const isReconnecting = drag?.type === 'reconnect' && drag.originalTargetId === targetId}
        {@const sourceNode = controller.viewport.getNode(patch.sourceId)}
        {@const sourcePort = sourceNode?.ports.outputs[patch.outputIndex]}
        {@const targetNode = controller.viewport.getNode(targetId)}
        {#if sourcePort && targetNode}
          <PatchCable
            {targetId}
            {sourcePort}
            targetPos={isReconnecting && drag ? drag.to : targetNode.ports.input.pos}
            targetDir={isReconnecting && drag
              ? controller.getDragTargetDir(drag, sourcePort)
              : targetNode.ports.input.dir}
            dragging={isReconnecting}
            scrub={isReconnecting && drag ? drag.scrub : 1}
            impactSeq={controller.feedback.getCommitSeq(targetId)}
            onStartReconnect={(id, e) => controller.startReconnect(id, e)}
            onDisconnect={(id) => controller.disconnect(id)}
          />
        {/if}
      {/each}

      {#if controller.displayedDrag?.type === 'new'}
        {@const drag = controller.displayedDrag}
        {@const sourceNode = controller.viewport.getNode(drag.sourceId)}
        {@const sourcePort = sourceNode?.ports.outputs[drag.outputIndex]}
        {#if sourcePort}
          <PatchCable
            {sourcePort}
            targetPos={drag.to}
            targetDir={controller.getDragTargetDir(drag, sourcePort)}
            dragging={true}
            scrub={drag.scrub}
          />
        {/if}
      {/if}

      {#each controller.retractingCables as retract (retract.id)}
        {@const sourceNode = controller.viewport.getNode(retract.sourceId)}
        {@const sourcePort = sourceNode?.ports.outputs[retract.outputIndex]}
        {#if sourcePort}
          {@const visuals = computeRetractCableVisuals(
            sourcePort,
            retract.startCurve,
            retract.startPose,
            retract.tween.current
          )}
          <PatchCable
            {sourcePort}
            targetPos={visuals.plugPose.tip}
            targetDir={sourcePort.dir}
            dragging={true}
            overrideVisuals={visuals}
            cableOpacity={visuals.cableOpacity}
          />
        {/if}
      {/each}

      {#each controller.viewport.layoutedNodes as node (node.id)}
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

      <PatchBurstEffects bursts={controller.feedback.activeBursts} />
    </svg>
  </div>
  </div>

  {#if !hasLoaded}
    <div
      out:fade={{ duration: prefersReducedMotion() ? 0 : 150 }}
      role="status"
      aria-label="Loading"
      class="absolute inset-0 z-40 flex items-center justify-center bg-background"
    >
      <div
        class="w-8 h-8 rounded-full border-[3px] border-border border-t-primary animate-spin motion-reduce:animate-none"
      ></div>
    </div>
  {/if}
</div>
