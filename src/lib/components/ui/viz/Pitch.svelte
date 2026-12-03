<script lang="ts">
    import type AutomationNode from "$lib/audio/framework/AutomationNode";
    import { getAutomationSources } from "$lib/audio/framework/useAutomationNode.svelte";
    import type OscNode from "$lib/audio/nodes/OscNode";
    import { useDpr } from "$lib/utils/dpr.svelte";

    interface Props {
        oscNode?: OscNode | null;
        envelopeNode?: AutomationNode<any> | null;
        durationSec?: number;
        minHz?: number;
        maxHz?: number;
        gainThreshold?: number;
    }

    interface PitchSample {
        t: number;
        hz: number | null;
    }

    interface AnalyserTap {
        analyser: AnalyserNode;
        buf: Float32Array<ArrayBuffer>;
    }

    const FFT_SIZE = 2048;
    const SUB_STEP_SEC = 1 / 240;
    const MAX_GAP_SEC = 0.2;

    const PITCH_MARKS: ReadonlyArray<{ label: string; hz: number; major: boolean }> = (() => {
        const marks: Array<{ label: string; hz: number; major: boolean }> = [];
        for (let octave = 2; octave <= 7; octave++) {
            const cMidi = 12 * (octave + 1);
            marks.push({
                label: `C${octave}`,
                hz: 440 * Math.pow(2, (cMidi - 69) / 12),
                major: true
            });
            if (octave <= 6) {
                const aMidi = cMidi + 9;
                marks.push({
                    label: `A${octave}`,
                    hz: 440 * Math.pow(2, (aMidi - 69) / 12),
                    major: false
                });
            }
        }
        return marks;
    })();

    let {
        oscNode = null,
        envelopeNode = null,
        durationSec = 5,
        minHz = 130.81,
        maxHz = 1046.5,
        gainThreshold = 0.005
    }: Props = $props();

    let canvas = $state<HTMLCanvasElement | null>(null);
    let w = $state(800);
    let h = $state(400);
    const dpr = useDpr();

    const taps = new Map<AudioNode, AnalyserTap>();
    let freqSources: AudioNode[] = [];
    let detuneSources: AudioNode[] = [];
    let envSource: AudioNode | null = null;

    let history: PitchSample[] = [];
    let lastSampleTime: number | null = null;
    let drawFrameId: number | null = null;

    let timeLabels = $derived.by(() => {
        const steps = Math.max(1, Math.round(durationSec));
        const list: Array<{ text: string; leftPct: number; align: "start" | "center" | "end" }> = [];
        for (let i = 0; i <= steps; i++) {
            const offset = Math.round((durationSec * (steps - i)) / steps);
            const text = offset === 0 ? "0s" : `-${offset}s`;
            const leftPct = (i / steps) * 100;
            const align = i === 0 ? "start" : i === steps ? "end" : "center";
            list.push({ text, leftPct, align });
        }
        return list;
    });

    function clearTaps() {
        for (const [srcNode, tap] of taps) {
            try {
                srcNode.disconnect(tap.analyser);
            } catch {
                // Ignore if already disconnected
            }
        }
        taps.clear();
        freqSources = [];
        detuneSources = [];
        envSource = null;
    }

    function syncTaps(osc: OscNode | null, env: AutomationNode<any> | null) {
        if (!osc || osc.context.state === "closed") {
            clearTaps();
            return;
        }

        const ctx = osc.context;
        const nextFreqSources = getAutomationSources(osc.frequencyParam)
            .map((s) => s.audioNode)
            .filter((n): n is AudioNode => n !== null);
        const nextDetuneSources = getAutomationSources(osc.detuneParam)
            .map((s) => s.audioNode)
            .filter((n): n is AudioNode => n !== null);
        const nextEnvSource = env?.audioNode ?? null;

        const needed = new Set<AudioNode>([
            ...nextFreqSources,
            ...nextDetuneSources,
            ...(nextEnvSource ? [nextEnvSource] : [])
        ]);

        for (const [srcNode, tap] of taps) {
            if (!needed.has(srcNode)) {
                try {
                    srcNode.disconnect(tap.analyser);
                } catch {
                    // Ignore if already disconnected
                }
                taps.delete(srcNode);
            }
        }

        for (const srcNode of needed) {
            if (!taps.has(srcNode)) {
                const analyser = ctx.createAnalyser();
                analyser.fftSize = FFT_SIZE;
                srcNode.connect(analyser);
                taps.set(srcNode, {
                    analyser,
                    buf: new Float32Array(new ArrayBuffer(FFT_SIZE * 4))
                });
            }
        }

        freqSources = nextFreqSources;
        detuneSources = nextDetuneSources;
        envSource = nextEnvSource;
    }

    function readTapAt(srcNode: AudioNode, index: number): number {
        const tap = taps.get(srcNode);
        return tap ? tap.buf[index] : 0;
    }

    function sampleNow(osc: OscNode) {
        const ctx = osc.context;
        const freqParam = osc.frequencyParam;
        const detuneParam = osc.detuneParam;
        if (!freqParam || !detuneParam || ctx.state !== "running") return;

        for (const tap of taps.values()) {
            tap.analyser.getFloatTimeDomainData(tap.buf);
        }

        const now = ctx.currentTime;
        if (lastSampleTime === null) {
            lastSampleTime = now - SUB_STEP_SEC;
        } else if (now - lastSampleTime > MAX_GAP_SEC) {
            history.push({ t: lastSampleTime + 0.001, hz: null });
            lastSampleTime = now - SUB_STEP_SEC;
        }

        let subTime = lastSampleTime + SUB_STEP_SEC;
        while (subTime <= now + 1e-6) {
            const clampedTime = Math.min(subTime, now);
            const samplesBack = Math.round((now - clampedTime) * ctx.sampleRate);
            const idx = Math.max(0, Math.min(FFT_SIZE - 1, FFT_SIZE - 1 - samplesBack));

            const envGain = envSource ? readTapAt(envSource, idx) : 1;
            if (envSource && envGain <= gainThreshold) {
                history.push({ t: clampedTime, hz: null });
            } else {
                let freq = freqParam.value;
                for (const src of freqSources) freq += readTapAt(src, idx);

                let detune = detuneParam.value;
                for (const src of detuneSources) detune += readTapAt(src, idx);

                const liveHz = freq * Math.pow(2, detune / 1200);
                history.push({ t: clampedTime, hz: liveHz > 0 ? liveHz : null });
            }

            lastSampleTime = clampedTime;
            subTime += SUB_STEP_SEC;
        }

        const cutoff = now - durationSec - 0.1;
        while (history.length > 0 && history[0].t < cutoff) {
            history.shift();
        }
    }

    function drawFrame(now: number) {
        if (!canvas) return;
        const context = canvas.getContext("2d");
        if (!context) return;

        const width = w;
        const height = h;
        const safeMinHz = Math.max(1, minHz);
        const safeMaxHz = Math.max(safeMinHz * 1.01, maxHz);
        const logRange = Math.log2(safeMaxHz / safeMinHz);

        context.clearRect(0, 0, canvas.width, canvas.height);
        context.save();
        context.scale(dpr.current, dpr.current);

        const style = getComputedStyle(canvas);
        const surfaceColor = style.getPropertyValue("--color-surface").trim() || "#1e293b";
        const gridColor = style.getPropertyValue("--color-grid").trim() || "#475569";
        const signalColor = style.getPropertyValue("--color-primary").trim() || "#2dd4bf";
        const labelColor = style.getPropertyValue("--color-text-secondary").trim() || "#94a3b8";

        context.fillStyle = surfaceColor;
        context.fillRect(0, 0, width, height);

        // Scrolling vertical 1-second grid lines
        context.strokeStyle = gridColor;
        context.lineWidth = 1;
        context.globalAlpha = 0.45;
        const firstSec = Math.ceil(now - durationSec);
        const lastSec = Math.floor(now);
        for (let sec = firstSec; sec <= lastSec; sec++) {
            const x = width * (1 - (now - sec) / durationSec);
            context.beginPath();
            context.moveTo(x, 0);
            context.lineTo(x, height);
            context.stroke();
        }

        // Logarithmic horizontal pitch grid lines & labels
        context.font = "10px monospace";
        context.textAlign = "left";
        context.textBaseline = "middle";
        for (const mark of PITCH_MARKS) {
            if (mark.hz < safeMinHz * 0.99 || mark.hz > safeMaxHz * 1.01) continue;
            const y = height * (1 - Math.log2(mark.hz / safeMinHz) / logRange);

            context.strokeStyle = gridColor;
            context.lineWidth = mark.major ? 1.5 : 1;
            context.globalAlpha = mark.major ? 0.65 : 0.35;
            context.beginPath();
            context.moveTo(0, y);
            context.lineTo(width, y);
            context.stroke();

            context.globalAlpha = mark.major ? 0.85 : 0.55;
            context.fillStyle = labelColor;
            const labelY = Math.max(10, Math.min(height - 8, y));
            context.fillText(mark.label, 6, labelY);
        }

        context.globalAlpha = 1.0;

        if (history.length > 0) {
            context.beginPath();
            context.strokeStyle = signalColor;
            context.lineWidth = 2.5;
            context.lineJoin = "round";
            context.lineCap = "round";
            context.shadowBlur = 6;
            context.shadowColor = signalColor;

            let inSegment = false;
            for (const sample of history) {
                if (sample.hz === null) {
                    inSegment = false;
                    continue;
                }
                const x = width * (1 - (now - sample.t) / durationSec);
                const y = height * (1 - Math.log2(sample.hz / safeMinHz) / logRange);
                if (!inSegment) {
                    context.moveTo(x, y);
                    inSegment = true;
                } else {
                    context.lineTo(x, y);
                }
            }
            context.stroke();
            context.shadowBlur = 0;
        }

        context.restore();
    }

    $effect(() => {
        void oscNode;
        history = [];
        lastSampleTime = null;
    });

    $effect(() => {
        syncTaps(oscNode, envelopeNode);
    });

    $effect(() => {
        return () => {
            clearTaps();
        };
    });

    $effect(() => {
        const osc = oscNode;
        // Re-render idle grid when canvas dimensions or axis range change
        void canvas;
        void w;
        void h;
        void dpr.current;
        void durationSec;
        void minHz;
        void maxHz;

        if (!osc) {
            drawFrame(0);
            return;
        }

        let active = true;
        function tick() {
            if (!active || !osc) return;
            if (osc.context.state === "running") {
                sampleNow(osc);
                drawFrame(osc.context.currentTime);
            } else {
                drawFrame(0);
            }
            drawFrameId = requestAnimationFrame(tick);
        }

        drawFrameId = requestAnimationFrame(tick);

        return () => {
            active = false;
            if (drawFrameId !== null) {
                cancelAnimationFrame(drawFrameId);
                drawFrameId = null;
            }
        };
    });
</script>

<div class="bg-surface rounded-xl shadow-sm border border-border p-6 my-4 w-full max-w-3xl mx-auto flex flex-col">
    <div class="w-full aspect-[2/1] relative mb-2" bind:clientWidth={w} bind:clientHeight={h}>
        <canvas
            bind:this={canvas}
            width={Math.floor(w * dpr.current)}
            height={Math.floor(h * dpr.current)}
            style="width: 100%; height: 100%;"
            class="block"
        ></canvas>
    </div>

    <div class="relative w-full h-4 px-0 select-none overflow-hidden">
        {#each timeLabels as label}
            <div
                class="absolute top-0 text-[10px] font-bold text-text-secondary uppercase tracking-tight
                       {label.align === 'start'
                           ? ''
                           : label.align === 'end'
                             ? '-translate-x-full'
                             : '-translate-x-1/2'}"
                style="left: {label.leftPct}%"
            >
                {label.text}
            </div>
        {/each}
    </div>
</div>
