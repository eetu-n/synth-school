import { midiToHz, parseAbc, type AbcTune } from "$lib/audio/abc";
import type EnvelopeNode from "$lib/audio/nodes/EnvelopeNode";
import type OscNode from "$lib/audio/nodes/OscNode";

const RETRIGGER_GAP_SEC = 0.04;
const MAX_RETRIGGER_GAP_RATIO = 0.25;

const MELODIES: readonly AbcTune[] = Object.values(
    import.meta.glob<string>("./melodies/*.abc", {
        query: "?raw",
        import: "default",
        eager: true
    })
).map(parseAbc);

function pickRandomMelody(): AbcTune | null {
    if (MELODIES.length === 0) return null;
    return MELODIES[Math.floor(Math.random() * MELODIES.length)];
}

/**
 * Web Audio timeline scheduler driving an `OscNode` and `EnvelopeNode` from ABC notation.
 * Plays a random melody from `melodies/` when `play` is called without a source.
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

    play(source?: string | AbcTune, tempoBpm?: number): void {
        const tune =
            source === undefined
                ? pickRandomMelody()
                : typeof source === "string"
                  ? parseAbc(source)
                  : source;
        if (!tune) return;

        const bpm = Math.max(1, tempoBpm ?? tune.tempoBpm);
        const wholeNoteSec = 240 / bpm;

        const now = this.context.currentTime;
        this.osc.cancelFrequencySchedule(now);
        this.env.gateOff(now);

        let t = now;
        for (let i = 0; i < tune.events.length; i++) {
            const event = tune.events[i];
            const dur = event.duration * wholeNoteSec;
            if (event.midi !== null) {
                const next = tune.events[i + 1];
                const gap =
                    next?.midi === event.midi
                        ? Math.min(RETRIGGER_GAP_SEC, dur * MAX_RETRIGGER_GAP_RATIO)
                        : 0;
                this.osc.scheduleFrequency(midiToHz(event.midi), t);
                this.env.gateOn(t);
                this.env.gateOff(t + dur - gap);
            }
            t += dur;
        }
    }

    playRandom(tempoBpm?: number): void {
        this.play(undefined, tempoBpm);
    }

    stop(atTime = this.context.currentTime): void {
        this.osc.cancelFrequencySchedule(atTime);
        this.env.gateOff(atTime);
    }
}
