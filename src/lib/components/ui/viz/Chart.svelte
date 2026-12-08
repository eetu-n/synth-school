<script lang="ts">
  import { Line } from 'svelte-chartjs';
  import '$lib/utils/chartSetup';
  import { browser } from '$app/environment';
  import { themeState } from '$lib/utils/theme.svelte';

  interface Props {
    signal: number[] | ((t: number) => number);
    duration?: number;
    points?: number;
    label?: string;
    showLabels?: boolean;
    showAxisLabels?: boolean;
    showValues?: boolean;
    color?: string;
    minY?: number;
    maxY?: number;
  }

  let { 
    signal,
    duration = 1,
    points = 1000,
    label = 'Signal',
    showLabels = true,
    showAxisLabels = true,
    showValues = false,
    color,
    minY = -1.2,
    maxY = 1.2
  }: Props = $props();

  const signalColor = $derived(color || themeState.colors.signalActual);

  let chartData = $derived.by(() => {
    const data = [];
    
    if (typeof signal === 'function') {
      const resolution = points;
      for (let i = 0; i <= resolution; i++) {
        const t = (i / resolution) * duration;
        data.push({x: t, y: signal(t)});
      }
    } else {
      const len = signal.length;
      if (len > 0) {
        for (let i = 0; i < len; i++) {
          const t = (i / Math.max(1, len - 1)) * duration;
          data.push({x: t, y: signal[i]});
        }
      }
    }

    return {
      datasets: [{
        label: label,
        data: data,
        borderColor: signalColor,
        backgroundColor: signalColor,
        borderWidth: 2.5,
        pointRadius: 0,
        tension: 0,
      }]
    };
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
            min: minY,
            max: maxY,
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
  {#if showLabels && label}
    <div class="flex justify-center items-start space-x-8 mb-6">
      <div class="flex flex-col items-center">
        <div class="flex items-center space-x-2 mb-1">
          <div class="w-6 h-2 rounded-sm" style="background-color: {signalColor}"></div>
          <span class="text-[10px] font-bold text-text-secondary uppercase tracking-widest">{label}</span>
        </div>
      </div>
    </div>
  {/if}

  <div class="w-full aspect-[2/1] relative">
    {#if browser}
      <Line data={chartData} {options} />
    {/if}
  </div>
</div>
