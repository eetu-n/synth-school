<script lang="ts">
  import ModularRack from '$lib/components/learningPath/ModularRack.svelte';
  import { CURRICULUM_MODULES } from '$lib/curriculum/lessons';
</script>

<svelte:head>
  <title>Synth School</title>
</svelte:head>

<div class="h-full w-full flex flex-col min-h-0">
  <ModularRack nodes={CURRICULUM_MODULES} />
</div>
