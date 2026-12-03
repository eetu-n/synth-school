import { midiToHz, parseAbc, type AbcTune } from "$lib/audio/abc";
import type EnvelopeNode from "$lib/audio/nodes/EnvelopeNode";
import type OscNode from "$lib/audio/nodes/OscNode";

/**
 * Web Audio timeline scheduler driving an `OscNode` and `EnvelopeNode` from ABC notation.
 */
export default class Sequencer {
    private context: AudioContext;
    private osc: OscNode;
    private env: EnvelopeNode;

    constructor(context: AudioContext, osc: OscNode, env: EnvelopeNode) {
        this.context = context;
        this.osc = osc;
        this.env = env;
    }

    play(source: string | AbcTune, tempoBpm?: number): void {
        const tune = typeof source === "string" ? parseAbc(source) : source;
        const bpm = Math.max(1, tempoBpm ?? tune.tempoBpm);
        const wholeNoteSec = 240 / bpm;

        const now = this.context.currentTime;
        this.osc.cancelFrequencySchedule(now);
        this.env.cancel(now);

        let t = now;
        for (const event of tune.events) {
            const dur = event.duration * wholeNoteSec;
            if (event.midi !== null) {
                this.osc.scheduleFrequency(midiToHz(event.midi), t);
                this.env.gateOn(t);
                this.env.gateOff(t + dur);
            }
            t += dur;
        }
    }

    stop(atTime = this.context.currentTime): void {
        this.osc.cancelFrequencySchedule(atTime);
        this.env.gateOff(atTime);
    }
}
