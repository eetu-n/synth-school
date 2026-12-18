import type { SynthPatch } from "./types";

export const DEFAULT_PATCH: SynthPatch = {
    v: 1,
    nodes: [
        {
            id: "gate1",
            type: "gate",
            params: {},
            pos: [20, 310]
        },
        {
            id: "osc1",
            type: "osc",
            params: { waveform: "sawtooth", fmMode: "exp", frequency: 220, pitchDepth: 100 },
            pos: [20, 20]
        },
        {
            id: "env1",
            type: "envelope",
            params: { attack: 10, decay: 220, sustain: 0.45, release: 260 },
            pos: [270, 290]
        },
        {
            id: "flt1",
            type: "filter",
            params: { type: "lowpass", cutoff: 700, q: 2.5, slope: 2, cutoffDepth: 2400 },
            pos: [300, 10]
        },
        {
            id: "vca1",
            type: "vca",
            params: { level: 0, gainDepth: 1 },
            pos: [610, 40]
        },
        {
            id: "scope1",
            type: "scope",
            params: {},
            pos: [610, 270]
        },
        {
            id: "out1",
            type: "output",
            params: { volume: 0.8 },
            pos: [900, 60]
        }
    ],
    edges: [
        ["gate1.out", "env1.gate"],
        ["osc1.out", "flt1.in"],
        ["flt1.out", "vca1.in"],
        ["flt1.out", "scope1.in"],
        ["env1.out", "flt1.cutoff"],
        ["env1.out", "vca1.gain"],
        ["vca1.out", "out1.in"]
    ]
};
