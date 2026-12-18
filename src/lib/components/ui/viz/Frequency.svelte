<script lang="ts">
    import type RoutedAudioNode from '$lib/audio/framework/RoutedAudioNode';
    import { useAudioAnalyser } from '$lib/audio/framework/useAudioAnalyser.svelte';
    import { useDpr } from '$lib/utils/dpr.svelte';
    import { themeState } from '$lib/utils/theme.svelte';

    let { 
        inputNode = null,
        lineData,
        bandRegions,
        frameless = false
    }: { 
        inputNode?: RoutedAudioNode | null,
        lineData?: { f: number, value: number }[],
        bandRegions?: { startF: number, endF: number, label: string }[],
        frameless?: boolean
    } = $props();

    let canvas = $state<HTMLCanvasElement | null>(null);

    let w = $state(800);
    let h = $state(400);
    const dpr = useDpr();

    const audio = useAudioAnalyser(() => inputNode, {
        name: "frequency_analyzer",
        fftSize: 2 ** 14,
        smoothingTimeConstant: 0.8
    });
    let drawVisual = 0;

    const fMin = 20;
    const fMax = 20000;
    const freqRatio = fMax / fMin;
    const logRange = Math.log10(freqRatio);
    const labels = [
        { f: 100, text: "100Hz" },
        { f: 1000, text: "1kHz" },
        { f: 10000, text: "10kHz" }
    ];

    const VERTICAL_GRID_LINES = (() => {
        const lines: Array<{ normX: number; isMajor: boolean }> = [];
        for (let decade = 10; decade <= 10000; decade *= 10) {
            for (let i = 1; i <= 9; i++) {
                const f = decade * i;
                if (f < fMin || f > fMax) continue;
                lines.push({
                    normX: Math.log10(f / fMin) / logRange,
                    isMajor: i === 1 && (decade === 100 || decade === 1000 || decade === 10000)
                });
            }
        }
        return lines;
    })();

    const columnBins = $derived.by(() => {
        const colCount = Math.max(0, Math.ceil(w));
        const start = new Int32Array(colCount);
        const end = new Int32Array(colCount);
        const fftSize = audio.audioNode?.fftSize ?? 0;
        const binScale = fftSize > 0 ? fftSize / audio.sampleRate : 0;

        if (colCount > 0 && w > 0 && binScale > 0) {
            for (let x = 0; x < colCount; x++) {
                const f1 = fMin * Math.pow(freqRatio, x / w);
                const f2 = fMin * Math.pow(freqRatio, (x + 1) / w);
                const i1 = Math.floor(f1 * binScale);
                const i2 = Math.ceil(f2 * binScale);
                start[x] = i1;
                end[x] = Math.max(i1 + 1, i2);
            }
        }

        return { start, end };
    });

    function getXPos(f: number): string {
        const x = 100 * (Math.log10(f / fMin) / logRange);
        return `${x}%`;
    }

    function draw(){
        if (!canvas) return;
        const dataArray = audio.getFrequencyData();
        if (!dataArray) return;
        const context = canvas.getContext('2d');
        if (!context) return;

        drawVisual = requestAnimationFrame(draw);

        const width = w;
        const height = h;
        const bufferLength = dataArray.length;
        const bins = columnBins;

        context.clearRect(0, 0, canvas.width, canvas.height);
        context.save();
        context.scale(dpr.current, dpr.current);

        const colors = themeState.colors;

        // Background
        context.fillStyle = colors.surface;
        context.fillRect(0, 0, width, height);

        // Horizontal Grid Lines
        context.strokeStyle = colors.grid;
        for (let i = 1; i < 4; i++) {
            context.lineWidth = i === 2 ? 1.5 : 1; // Center line slightly thicker
            context.globalAlpha = i === 2 ? 0.7 : 0.5;
            context.beginPath();
            const y = (height / 4) * i;
            context.moveTo(0, y);
            context.lineTo(width, y);
            context.stroke();
        }
        
        // Vertical Grid Lines (Logarithmic), batched by weight
        for (const isMajorBatch of [false, true]) {
            context.lineWidth = isMajorBatch ? 1.5 : 1;
            context.globalAlpha = isMajorBatch ? 0.8 : 0.4;
            context.beginPath();
            for (const line of VERTICAL_GRID_LINES) {
                if (line.isMajor !== isMajorBatch) continue;
                const x = width * line.normX;
                context.moveTo(x, 0);
                context.lineTo(x, height);
            }
            context.stroke();
        }
        context.globalAlpha = 1.0;

        // Frequency Bars (Logarithmic), batched into a single path
        context.fillStyle = colors.secondary;
        context.shadowBlur = 6;
        context.shadowColor = colors.secondary;
        context.beginPath();

        for (let x = 0; x < width && x < bins.start.length; x++) {
            const start = bins.start[x];
            const end = Math.min(bins.end[x], bufferLength);
            let max = 0;

            for (let i = start; i < end; i++) {
                if (dataArray[i] > max) max = dataArray[i];
            }

            if (max > 0) {
                const barHeight = (max / 255) * (height * 0.85);
                context.rect(x, height - barHeight, 1, barHeight);
            }
        }
        context.fill();

        context.shadowBlur = 0;

        if (lineData && lineData.length > 0) {
            // Draw 0dB Reference Line
            const y0dB = height - ((40 / 60) * height * 0.85);
            context.beginPath();
            context.strokeStyle = colors.textSecondary;
            context.lineWidth = 1.5;
            context.globalAlpha = 1.0;
            context.setLineDash([6, 4]);
            context.moveTo(0, y0dB);
            context.lineTo(width, y0dB);
            context.stroke();
            context.setLineDash([]);
            context.globalAlpha = 1.0;

            context.beginPath();
            context.strokeStyle = colors.primary;
            context.lineWidth = 2.5;
            
            let started = false;
            for (let i = 0; i < lineData.length; i++) {
                const point = lineData[i];
                if (point.f < fMin || point.f > fMax) continue;
                
                const x = width * (Math.log10(point.f / fMin) / logRange);
                const y = height - (point.value * height * 0.85);
                
                if (!started) {
                    context.moveTo(x, y);
                    started = true;
                } else {
                    context.lineTo(x, y);
                }
            }
            context.stroke();
        }

        if (bandRegions && bandRegions.length > 0) {
            context.textAlign = "center";
            context.font = "bold 12px sans-serif";
            
            bandRegions.forEach(region => {
                if (region.endF < fMin || region.startF > fMax) return;
                
                const startX = region.startF <= fMin ? 0 : width * (Math.log10(region.startF / fMin) / logRange);
                const endX = region.endF >= fMax ? width : width * (Math.log10(region.endF / fMin) / logRange);
                
                let regionColor = "rgba(255, 255, 255, 0.6)";
                const lowerLabel = region.label.toLowerCase();
                if (lowerLabel.includes('passband')) {
                    regionColor = colors.passband;
                } else if (lowerLabel.includes('stopband')) {
                    regionColor = colors.stopband;
                } else if (lowerLabel.includes('transition')) {
                    regionColor = colors.transitionband;
                }

                // Draw separator lines at the boundaries (if not at edges)
                context.beginPath();
                context.strokeStyle = regionColor;
                context.lineWidth = 1.5;
                context.setLineDash([4, 4]);
                
                if (region.startF > fMin && region.startF < fMax) {
                    context.moveTo(startX, 0);
                    context.lineTo(startX, height);
                }
                if (region.endF < fMax && region.endF > fMin) {
                    context.moveTo(endX, 0);
                    context.lineTo(endX, height);
                }
                context.stroke();
                context.setLineDash([]);
                
                // Draw labels, fade out text as it runs out of space to exist
                if (region.label) {
                    const textWidth = context.measureText(region.label).width;
                    const minWidth = textWidth + 10;
                    const fadeMargin = 60;
                    const availableWidth = endX - startX;
                    const labelOpacity = Math.min(1, Math.max(0, (availableWidth - minWidth) / fadeMargin));

                    if (labelOpacity > 0.01) {
                        context.globalAlpha = labelOpacity;
                        context.fillStyle = regionColor;
                        context.fillText(region.label, (startX + endX) / 2, 16);
                        context.globalAlpha = 1.0;
                    }
                }
            });
        }
        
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

{#snippet chartView()}
    <div
        class="w-full aspect-[2/1] relative"
        class:mb-2={!frameless}
        bind:clientWidth={w}
        bind:clientHeight={h}
    >
        <canvas 
            bind:this={canvas} 
            width={Math.floor(w * dpr.current)} 
            height={Math.floor(h * dpr.current)}
            style="width: 100%; height: 100%;"
            class="block"
        ></canvas>
    </div>
    
    <!-- Frequency Labels -->
    <div
        class="relative w-full h-4 px-0 select-none overflow-hidden"
        class:my-1={frameless}
    >
        {#each labels as label}
            <div 
                class="absolute top-0 -translate-x-1/2 text-[10px] font-bold text-text-secondary uppercase tracking-tight"
                style="left: {getXPos(label.f)}"
            >
                {label.text}
            </div>
        {/each}
    </div>
{/snippet}

{#if frameless}
    {@render chartView()}
{:else}
    <div class="bg-surface rounded-xl shadow-sm border border-border p-6 my-4 w-full max-w-3xl mx-auto flex flex-col">
        {@render chartView()}
    </div>
{/if}
