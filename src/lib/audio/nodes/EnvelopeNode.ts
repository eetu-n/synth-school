import AutomationNode from "$lib/audio/framework/AutomationNode";
import { initAudioParam } from "$lib/audio/framework/audioParam";

export interface AdsrParams {
    attackMs: number;
    decayMs: number;
    sustain: number;
    releaseMs: number;
}

type EnvelopeSegment =
    | { kind: "set"; startTime: number; value: number }
    | { kind: "linear"; startTime: number; startValue: number; endTime: number; endValue: number }
    | { kind: "target"; startTime: number; startValue: number; target: number; timeConstant: number };

const MIN_TIME_SEC = 0.002;

/**
 * Control-voltage ADSR envelope generator backed by a `ConstantSourceNode` (`[0, 1]`).
 * Tracks scheduled segments in JS to support click-free retriggering across browsers
 * without relying on `AudioParam.cancelAndHoldAtTime`.
 */
export default class EnvelopeNode extends AutomationNode<ConstantSourceNode> {
    private attackMs: number;
    private decayMs: number;
    private sustain: number;
    private releaseMs: number;
    private segments: EnvelopeSegment[];

    constructor(name: string, context: AudioContext, params?: Partial<AdsrParams>) {
        const source = context.createConstantSource();
        const now = context.currentTime;
        initAudioParam(source.offset, 0, context);
        source.start(now);
        super(name, context, source);

        this.attackMs = params?.attackMs ?? 10;
        this.decayMs = params?.decayMs ?? 100;
        this.sustain = params?.sustain ?? 0.7;
        this.releaseMs = params?.releaseMs ?? 100;
        this.segments = [{ kind: "set", startTime: now, value: 0 }];
    }

    setParams(params: Partial<AdsrParams>): void {
        if (params.attackMs !== undefined) this.attackMs = Math.max(0, params.attackMs);
        if (params.decayMs !== undefined) this.decayMs = Math.max(0, params.decayMs);
        if (params.sustain !== undefined) this.sustain = Math.min(1, Math.max(0, params.sustain));
        if (params.releaseMs !== undefined) this.releaseMs = Math.max(0, params.releaseMs);
    }

    gateOn(atTime = this.context.currentTime): void {
        if (!this.audioNode) return;
        const offset = this.audioNode.offset;
        const startValue = this.evaluateAt(atTime);
        this.truncateFrom(atTime);

        const attackSec = Math.max(MIN_TIME_SEC, this.attackMs / 1000);
        const decayTau = Math.max(MIN_TIME_SEC, this.decayMs / 1000 / 3);
        const attackEnd = atTime + attackSec;

        offset.cancelScheduledValues(atTime);
        offset.setValueAtTime(startValue, atTime);
        offset.linearRampToValueAtTime(1, attackEnd);
        offset.setTargetAtTime(this.sustain, attackEnd, decayTau);

        this.segments.push(
            { kind: "set", startTime: atTime, value: startValue },
            {
                kind: "linear",
                startTime: atTime,
                startValue,
                endTime: attackEnd,
                endValue: 1
            },
            {
                kind: "target",
                startTime: attackEnd,
                startValue: 1,
                target: this.sustain,
                timeConstant: decayTau
            }
        );

        this.prune(this.context.currentTime);
    }

    gateOff(atTime = this.context.currentTime): void {
        if (!this.audioNode) return;
        const offset = this.audioNode.offset;
        const startValue = this.evaluateAt(atTime);
        this.truncateFrom(atTime);

        const releaseTau = Math.max(MIN_TIME_SEC, this.releaseMs / 1000 / 3);

        offset.cancelScheduledValues(atTime);
        offset.setValueAtTime(startValue, atTime);
        offset.setTargetAtTime(0, atTime, releaseTau);

        this.segments.push(
            { kind: "set", startTime: atTime, value: startValue },
            {
                kind: "target",
                startTime: atTime,
                startValue,
                target: 0,
                timeConstant: releaseTau
            }
        );

        this.prune(this.context.currentTime);
    }

    cancel(atTime = this.context.currentTime): void {
        if (!this.audioNode) return;
        const offset = this.audioNode.offset;
        const value = this.evaluateAt(atTime);
        this.truncateFrom(atTime);

        offset.cancelScheduledValues(atTime);
        offset.setValueAtTime(value, atTime);

        this.segments.push({ kind: "set", startTime: atTime, value });
        this.prune(this.context.currentTime);
    }

    override destroy(): void {
        try {
            this.audioNode?.stop();
        } catch {
            // Ignore if already stopped
        }
        super.destroy();
    }

    private evaluateAt(t: number): number {
        let active: EnvelopeSegment | null = null;
        for (const seg of this.segments) {
            if (seg.startTime <= t) {
                active = seg;
            } else {
                break;
            }
        }
        if (!active) return 0;

        switch (active.kind) {
            case "set":
                return active.value;
            case "linear": {
                const span = active.endTime - active.startTime;
                if (span <= 0 || t >= active.endTime) return active.endValue;
                const ratio = (t - active.startTime) / span;
                return active.startValue + (active.endValue - active.startValue) * ratio;
            }
            case "target": {
                const dt = Math.max(0, t - active.startTime);
                if (active.timeConstant <= 0) return active.target;
                return active.target + (active.startValue - active.target) * Math.exp(-dt / active.timeConstant);
            }
        }
    }

    private truncateFrom(atTime: number): void {
        this.segments = this.segments.filter((seg) => {
            if (seg.startTime >= atTime) return false;
            if (seg.kind === "linear" && seg.endTime >= atTime) return false;
            return true;
        });
    }

    private prune(now: number): void {
        let lastBeforeIdx = 0;
        for (let i = 0; i < this.segments.length; i++) {
            if (this.segments[i].startTime <= now) {
                lastBeforeIdx = i;
            } else {
                break;
            }
        }
        if (lastBeforeIdx > 0) {
            this.segments = this.segments.slice(lastBeforeIdx);
        }
    }
}
