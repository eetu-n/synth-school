<script lang="ts">
    import type RoutedAudioNode from '$lib/audio/framework/RoutedAudioNode';
    import { useAudioAnalyser } from '$lib/audio/framework/useAudioAnalyser.svelte';
    import Toggle from '$lib/components/ui/inputs/Toggle.svelte';
    import VSlider from '$lib/components/ui/inputs/VSlider.svelte';
    import { useDpr } from '$lib/utils/dpr.svelte';
    import { themeState } from '$lib/utils/theme.svelte';

    const MIN_SCALE = 0.25;
    const MAX_SCALE = 16;
    const AUTO_TARGET_PEAK = 0.85;
    const AUTO_SILENCE_THRESHOLD = 0.005;
    const AUTO_ATTACK = 0.35;
    const AUTO_RELEASE = 0.05;

    interface Props {
        inputNode?: RoutedAudioNode | null;
        scale?: number;
        scaleFactor?: number;
        autoScale?: boolean;
        frameless?: boolean;
    }

    let { 
        inputNode = null,
        scale = $bindable(2),
        scaleFactor,
        autoScale = $bindable(false),
        frameless = false,
    }: Props = $props();

    const effectiveScale = $derived(scaleFactor ?? scale);
    let currentAutoScale = 2;

    function clampScale(value: number): number {
        return Math.max(MIN_SCALE, Math.min(MAX_SCALE, value));
    }

    function scaleToSlider(value: number): number {
        const clamped = clampScale(value);
        return Math.log(clamped / MIN_SCALE) / Math.log(MAX_SCALE / MIN_SCALE);
    }

    function sliderToScale(pos: number): number {
        const clamped = Math.max(0, Math.min(1, pos));
        return MIN_SCALE * Math.pow(MAX_SCALE / MIN_SCALE, clamped);
    }

    function formatScale(value: number): string {
        if (value >= 10) return value.toFixed(1);
        if (value >= 1) return value.toFixed(2).replace(/\.?0+$/, '');
        return value.toFixed(2);
    }

    $effect(() => {
        if (autoScale) {
            currentAutoScale = clampScale(effectiveScale);
        }
    });

    let canvas = $state<HTMLCanvasElement | null>(null);

    let w = $state(800);
    let h = $state(400);
    const dpr = useDpr();

    const audio = useAudioAnalyser(() => inputNode, { name: "scope", fftSize: 2048 });
    let drawVisual = 0;
    let centeredBuf = new Float32Array(0);

    function correlate(centered: Float32Array, offset: number, windowSize: number): number {
        let sum = 0;
        for (let i = 0; i < windowSize; i++) {
            sum += centered[i] * centered[i + offset];
        }
        return sum;
    }

    function findTriggerPointWithAutocorrelation(data: Float32Array): number {
        let sum = 0;
        let dataMin = Infinity;
        let dataMax = -Infinity;
        for (let i = 0; i < data.length; i++) {
            const v = data[i];
            sum += v;
            if (v < dataMin) dataMin = v;
            if (v > dataMax) dataMax = v;
        }
        if (dataMax - dataMin < 0.02) {
            return 0;
        }

        const mean = sum / data.length;
        if (centeredBuf.length !== data.length) {
            centeredBuf = new Float32Array(data.length);
        }
        for (let i = 0; i < data.length; i++) {
            centeredBuf[i] = data[i] - mean;
        }

        const halfSize = Math.floor(data.length / 2);
        const corrWindow = Math.min(512, halfSize);
        const zeroLagCorr = correlate(centeredBuf, 0, corrWindow);
        if (zeroLagCorr <= 0) {
            return 0;
        }

        let bestOffset = -1;
        let bestStep = 1;
        let maxCorrelation = 0;
        let foundMinus = false;

        for (let offset = 1; offset < halfSize; ) {
            const step = offset < 64 ? 1 : offset < 256 ? 2 : 4;
            const correlation = correlate(centeredBuf, offset, corrWindow);

            if (correlation < 0) {
                foundMinus = true;
            }

            if (foundMinus && correlation > maxCorrelation) {
                maxCorrelation = correlation;
                bestOffset = offset;
                bestStep = step;
            } else if (
                bestOffset !== -1 &&
                maxCorrelation > zeroLagCorr * 0.75 &&
                correlation < maxCorrelation * 0.5
            ) {
                break;
            }

            offset += step;
        }

        if (bestOffset !== -1 && bestStep > 1) {
            const refineStart = Math.max(1, bestOffset - bestStep + 1);
            const refineEnd = Math.min(halfSize - 1, bestOffset + bestStep - 1);
            for (let offset = refineStart; offset <= refineEnd; offset++) {
                const correlation = correlate(centeredBuf, offset, corrWindow);
                if (correlation > maxCorrelation) {
                    maxCorrelation = correlation;
                    bestOffset = offset;
                }
            }
        }

        if (bestOffset <= 0) {
            return 0;
        }

        // Find min and max in the first period to determine the midpoint
        let min = Infinity;
        let max = -Infinity;
        for (let i = 0; i < bestOffset; i++) {
            const v = data[i];
            if (v < min) min = v;
            if (v > max) max = v;
        }

        if (max - min < 0.02) {
            return 0;
        }

        const mid = (min + max) / 2;
        let triggerIndex = 0;
        let maxSlope = -1;

        // Find the positive-going crossing of the midpoint with the steepest slope
        for (let i = 0; i < bestOffset; i++) {
            const current = data[i];
            const next = data[i + 1];
            if (current <= mid && next > mid) {
                const slope = next - current;
                if (slope > maxSlope) {
                    maxSlope = slope;
                    triggerIndex = i;
                }
            }
        }

        return triggerIndex;
    }

    function draw(){
        if (!canvas) return;
        const dataArray = audio.getFloatTimeDomainData();
        if (!dataArray) return;

        const context = canvas.getContext('2d');
        if (!context) return;

        drawVisual = requestAnimationFrame(draw);

        const width = w;
        const height = h;

        context.save();
        context.scale(dpr.current, dpr.current);

        const colors = themeState.colors;

        // Background
        context.fillStyle = colors.surface;
        context.fillRect(0, 0, width, height);

        // Grid
        context.lineWidth = 1;
        context.strokeStyle = colors.grid;
        context.globalAlpha = 0.5;
        context.beginPath();
        
        // Horizontal lines (Center and quarters)
        for (let i = 1; i < 4; i++) {
            context.moveTo(0, (height / 4) * i);
            context.lineTo(width, (height / 4) * i);
        }
        // Vertical lines
        for (let i = 1; i < 8; i++) {
            const x = (width / 8) * i;
            context.moveTo(x, 0);
            context.lineTo(x, height);
        }
        context.stroke();
        context.globalAlpha = 1.0;

        // Signal path
        let renderScale = effectiveScale;
        if (autoScale) {
            let peak = 0;
            for (let i = 0; i < dataArray.length; i++) {
                const abs = Math.abs(dataArray[i]);
                if (abs > peak) peak = abs;
            }
            if (peak >= AUTO_SILENCE_THRESHOLD) {
                const targetScale = clampScale(AUTO_TARGET_PEAK / peak);
                const smoothing = targetScale < currentAutoScale ? AUTO_ATTACK : AUTO_RELEASE;
                currentAutoScale += (targetScale - currentAutoScale) * smoothing;
            }
            renderScale = currentAutoScale;
        }

        const triggerIndex = findTriggerPointWithAutocorrelation(dataArray);
        const drawLength = dataArray.length / 2;
        const sliceWidth = width / drawLength;

        context.lineWidth = 3;
        context.strokeStyle = colors.secondary;
        context.lineJoin = 'round';
        context.lineCap = 'round';
        
        // Signal glow
        context.shadowBlur = 6;
        context.shadowColor = colors.secondary;

        context.beginPath();
        let x = 0;
        for (let i = 0; i < drawLength; i++) {
            const sampleIndex = triggerIndex + i;
            if (sampleIndex >= dataArray.length) break;

            const rawV = dataArray[sampleIndex];
            const scaledV = Math.max(-1.05, Math.min(1.05, rawV * renderScale));
            const y = (height / 2) - (scaledV * (height * 0.45));

            if (i === 0) {
                context.moveTo(x, y);
            } else {
                context.lineTo(x, y);
            }
            x += sliceWidth;
        }
        context.stroke();
        
        // Reset shadow
        context.shadowBlur = 0;
        context.restore();
    }

    $effect(() => {
        if (audio.analyser && canvas) {
            drawVisual = requestAnimationFrame(draw);
        }
        
        return () => {
            cancelAnimationFrame(drawVisual);
        };
    });
</script>

{#snippet canvasView()}
    <div class="flex items-stretch gap-1.5 w-full">
        <div class="flex-1 min-w-0 aspect-[2/1] relative" bind:clientWidth={w} bind:clientHeight={h}>
            <canvas
                bind:this={canvas}
                width={Math.floor(w * dpr.current)}
                height={Math.floor(h * dpr.current)}
                style="width: 100%; height: 100%;"
                class="block"
            ></canvas>
        </div>
        <div class="relative w-6 shrink-0">
            <div class="absolute inset-y-1.5 inset-x-0 flex items-center justify-center">
                <VSlider
                    class="h-full"
                    min={0}
                    max={1}
                    step={0.01}
                    aria-label="Scale"
                    disabled={autoScale}
                    bind:value={
                        () => scaleToSlider(effectiveScale),
                        (v) => {
                            scale = sliderToScale(v);
                        }
                    }
                />
            </div>
        </div>
    </div>
    <div
        class={frameless
            ? 'flex items-center justify-between gap-2 px-2 py-1.5 border-t border-border/60'
            : 'flex items-center justify-between gap-2 pt-3'}
    >
        <Toggle bind:checked={autoScale} colored={true} label="Auto" />
        <span
            class="text-[10px] font-mono text-text-secondary tabular-nums"
            class:opacity-40={autoScale}
        >
            {formatScale(effectiveScale)}×
        </span>
    </div>
{/snippet}

{#if frameless}
    {@render canvasView()}
{:else}
    <div class="bg-surface rounded-xl shadow-sm border border-border p-6 my-4 w-full max-w-3xl mx-auto flex flex-col">
        {@render canvasView()}
    </div>
{/if}
