<script lang="ts">
  import { Line } from 'svelte-chartjs';
  import '$lib/utils/chartSetup';
  import { browser } from '$app/environment';
  import { themeState } from '$lib/utils/theme.svelte';
  import { getAliasedFrequency } from '$lib/utils/aliasing';

  interface Props {
    frequency?: number;
    sampleRate?: number;
    duration?: number;
    showOriginal?: boolean;
    showAliased?: boolean;
    showSamples?: boolean;
    showValues?: boolean;
    showLabels?: boolean;
    showAxisLabels?: boolean;
  }

  let { 
    frequency = 11, 
    sampleRate = 10, 
    duration = 1,
    showOriginal = true, 
    showAliased = true, 
    showSamples = true, 
    showValues = true, 
    showLabels = true,
    showAxisLabels = true
  }: Props = $props();

  let aliasedFreq = $derived(getAliasedFrequency(frequency, sampleRate));

  let chartData = $derived.by(() => {
    const colors = themeState.colors;
    const highFreqData = [];
    const aliasedData = [];
    const samplesData = [];
    
    const resolution = 1000;
    
    for (let i = 0; i <= resolution; i++) {
        const t = (i / resolution) * duration;
        highFreqData.push({x: t, y: Math.sin(2 * Math.PI * frequency * t)});
        aliasedData.push({x: t, y: Math.sin(2 * Math.PI * aliasedFreq * t)});
    }
    
    for (let i = 0; i <= sampleRate * duration; i++) {
        const t = i / sampleRate;
        samplesData.push({x: t, y: Math.sin(2 * Math.PI * frequency * t)});
    }

    let datasets = []
    if (showOriginal) {
      datasets.push({
        label: `Original${showValues ? ` (${Number(frequency.toFixed(2))} Hz)` : ''}`,
        data: highFreqData,
        borderColor: colors.signalActual,
        backgroundColor: colors.signalActual,
        borderWidth: 2.5,
        pointRadius: 0,
        tension: 0,
        order: 3
      })
    };
    if (showAliased && Math.abs(aliasedFreq - frequency) > 0.001) {
      datasets.push({
        label: `Aliased Signal${showValues ? ` (${Number(Math.abs(aliasedFreq).toFixed(2))} Hz)` : ''}`,
        data: aliasedData,
        borderColor: colors.signalAliased,
        backgroundColor: colors.signalAliased,
        borderWidth: 2,
        borderDash: [5, 5],
        pointRadius: 0,
        tension: 0,
        order: 2
      })
    };
    if (showSamples) {
      datasets.push({
        label: `Samples${showValues ? ` (${Number(sampleRate.toFixed(2))} Hz)` : ''}`,
        data: samplesData,
        backgroundColor: colors.primary,
        borderColor: colors.primary,
        pointRadius: 5,
        showLine: false,
        order: 1
      })
    };

    return {datasets: datasets};
  });
  
  let options = $derived({
    responsive: true,
    maintainAspectRatio: false,
    animation: false as const,
    plugins: {
        legend: {
            display: false
        },
        tooltip: {
            enabled: showValues
        }
    },
    scales: {
        x: {
            type: 'linear' as const,
            min: 0,
            max: duration,
            ticks: {
                display: showAxisLabels,
                color: themeState.colors.textSecondary,
                font: { size: 10 }
            },
            grid: {
                color: themeState.colors.grid,
                drawTicks: false
            },
            border: { display: false }
        },
        y: {
            min: -1.2,
            max: 1.2,
            ticks: {
                display: showAxisLabels,
                color: themeState.colors.textSecondary,
                font: { size: 10 }
            },
            grid: {
                color: themeState.colors.grid,
                drawTicks: false
            },
            border: { display: false }
        }
    }
  });
</script>

<div class="bg-surface rounded-xl shadow-sm border border-border p-6 my-4 w-full max-w-3xl mx-auto flex flex-col">
  {#if showLabels}
    <div class="flex justify-center items-start space-x-8 mb-6">
      {#if showSamples}
        <div class="flex flex-col items-center">
          <div class="flex items-center space-x-2 mb-1">
            <div class="w-6 h-2 rounded-sm" style="background-color: {themeState.colors.primary}"></div>
            <span class="text-[10px] font-bold text-text-secondary uppercase tracking-widest">Samples</span>
          </div>
          {#if showValues}
            <span class="text-xs font-semibold text-text-primary">{sampleRate.toFixed(2)} Hz</span>
          {/if}
        </div>
      {/if}
      {#if showOriginal}
        <div class="flex flex-col items-center">
          <div class="flex items-center space-x-2 mb-1">
            <div class="w-6 h-2 rounded-sm" style="background-color: {themeState.colors.signalActual}"></div>
            <span class="text-[10px] font-bold text-text-secondary uppercase tracking-widest">Original</span>
          </div>
          {#if showValues}
            <span class="text-xs font-semibold text-text-primary">{frequency.toFixed(2)} Hz</span>
          {/if}
        </div>
      {/if}
      {#if showAliased && Math.abs(aliasedFreq - frequency) > 0.001}
        <div class="flex flex-col items-center">
          <div class="flex items-center space-x-2 mb-1">
            <div class="w-6 h-2 rounded-sm" style="background-color: {themeState.colors.signalAliased}"></div>
            <span class="text-[10px] font-bold text-text-secondary uppercase tracking-widest">Aliased</span>
          </div>
          {#if showValues}
            <span class="text-xs font-semibold text-text-primary">{Math.abs(aliasedFreq).toFixed(2)} Hz</span>
          {/if}
        </div>
      {/if}
    </div>
  {/if}

  <div class="w-full aspect-[2/1] relative">
    {#if browser}
      <Line data={chartData} {options} />
    {/if}
  </div>
</div>
