import type {
    ModuleDef,
    ModuleType,
    NumberParamDef,
    ParamDef,
    ParamValue,
    PortDef
} from "./types";

export const MODULES: Readonly<Record<ModuleType, ModuleDef>> = {
    osc: {
        type: "osc",
        label: "Oscillator",
        idPrefix: "osc",
        inputs: [
            { id: "voct", kind: "cv", label: "V/Oct" },
            { id: "pitch", kind: "cv", label: "Pitch" }
        ],
        outputs: [{ id: "out", kind: "audio", label: "Out" }],
        params: {
            waveform: {
                kind: "enum",
                label: "Wave",
                default: "sawtooth",
                options: [
                    { value: "sine", label: "Sine" },
                    { value: "triangle", label: "Tri" },
                    { value: "sawtooth", label: "Saw" },
                    { value: "square", label: "Sq" }
                ]
            },
            fmMode: {
                kind: "enum",
                label: "FM",
                default: "exp",
                options: [
                    { value: "exp", label: "Exp" },
                    { value: "linear", label: "Lin" }
                ]
            },
            frequency: {
                kind: "number",
                label: "Freq",
                default: 220,
                min: 20,
                max: 20000,
                step: 1,
                scale: "log",
                unit: "Hz"
            },
            pitchDepth: {
                kind: "number",
                label: "Pitch CV",
                default: 100,
                min: 0,
                max: 2400,
                step: 1,
                unit: "ct",
                unitByParam: {
                    param: "fmMode",
                    map: {
                        exp: "ct",
                        linear: "Hz"
                    }
                }
            }
        }
    },
    supersaw: {
        type: "supersaw",
        label: "SuperSaw",
        idPrefix: "saw",
        inputs: [
            { id: "voct", kind: "cv", label: "V/Oct" },
            { id: "pitch", kind: "cv", label: "Pitch" }
        ],
        outputs: [{ id: "out", kind: "audio", label: "Out" }],
        params: {
            fmMode: {
                kind: "enum",
                label: "FM",
                default: "exp",
                options: [
                    { value: "exp", label: "Exp" },
                    { value: "linear", label: "Lin" }
                ]
            },
            frequency: {
                kind: "number",
                label: "Freq",
                default: 220,
                min: 20,
                max: 20000,
                step: 1,
                scale: "log",
                unit: "Hz"
            },
            voices: {
                kind: "number",
                label: "Voices",
                default: 7,
                min: 1,
                max: 100,
                step: 1
            },
            spread: {
                kind: "number",
                label: "Spread",
                default: 25,
                min: 0,
                max: 100,
                step: 1,
                unit: "ct"
            },
            pitchDepth: {
                kind: "number",
                label: "Pitch CV",
                default: 100,
                min: 0,
                max: 2400,
                step: 1,
                unit: "ct",
                unitByParam: {
                    param: "fmMode",
                    map: {
                        exp: "ct",
                        linear: "Hz"
                    }
                }
            }
        }
    },
    noise: {
        type: "noise",
        label: "Noise",
        idPrefix: "noise",
        inputs: [],
        outputs: [{ id: "out", kind: "audio", label: "Out" }],
        params: {
            level: {
                kind: "number",
                label: "Level",
                default: 0.5,
                min: 0,
                max: 1,
                step: 0.01
            }
        }
    },
    filter: {
        type: "filter",
        label: "Filter",
        idPrefix: "flt",
        inputs: [
            { id: "in", kind: "audio", label: "In" },
            { id: "cutoff", kind: "cv", label: "Cutoff" }
        ],
        outputs: [{ id: "out", kind: "audio", label: "Out" }],
        params: {
            type: {
                kind: "enum",
                label: "Type",
                default: "lowpass",
                options: [
                    { value: "lowpass", label: "LP" },
                    { value: "highpass", label: "HP" },
                    { value: "bandpass", label: "BP" }
                ]
            },
            cutoff: {
                kind: "number",
                label: "Cutoff",
                default: 1200,
                min: 20,
                max: 12000,
                step: 1,
                scale: "log",
                unit: "Hz"
            },
            q: {
                kind: "number",
                label: "Res",
                default: 1,
                min: 0.5,
                max: 20,
                step: 0.5
            },
            slope: {
                kind: "enum",
                label: "Slope",
                default: 1,
                options: [
                    { value: 1, label: "12 dB" },
                    { value: 2, label: "24 dB" },
                    { value: 4, label: "48 dB" }
                ]
            },
            cutoffDepth: {
                kind: "number",
                label: "Cutoff CV",
                default: 2400,
                min: 0,
                max: 4800,
                step: 10,
                unit: "ct"
            }
        }
    },
    vca: {
        type: "vca",
        label: "VCA",
        idPrefix: "vca",
        inputs: [
            { id: "in", kind: "audio", label: "In" },
            { id: "gain", kind: "cv", label: "Gain" }
        ],
        outputs: [{ id: "out", kind: "audio", label: "Out" }],
        params: {
            level: {
                kind: "number",
                label: "Level",
                default: 0.5,
                min: 0,
                max: 1,
                step: 0.01
            },
            gainDepth: {
                kind: "number",
                label: "Gain CV",
                default: 1,
                min: 0,
                max: 1,
                step: 0.01
            }
        }
    },
    lfo: {
        type: "lfo",
        label: "LFO",
        idPrefix: "lfo",
        inputs: [],
        outputs: [{ id: "out", kind: "cv", label: "CV" }],
        params: {
            shape: {
                kind: "enum",
                label: "Shape",
                default: "sine",
                options: [
                    { value: "sine", label: "Sine" },
                    { value: "triangle", label: "Tri" },
                    { value: "sawtooth", label: "Saw" },
                    { value: "square", label: "Sq" }
                ]
            },
            rate: {
                kind: "number",
                label: "Rate",
                default: 2,
                min: 0.1,
                max: 20000,
                step: 0.1,
                scale: "log",
                unit: "Hz"
            }
        }
    },
    gate: {
        type: "gate",
        label: "Gate",
        idPrefix: "gate",
        inputs: [],
        outputs: [{ id: "out", kind: "gate", label: "Gate" }],
        params: {}
    },
    midi: {
        type: "midi",
        label: "MIDI",
        idPrefix: "midi",
        inputs: [],
        outputs: [
            { id: "pitch", kind: "cv", label: "V/Oct" },
            { id: "gate", kind: "gate", label: "Gate" },
            { id: "vel", kind: "cv", label: "Vel" }
        ],
        params: {
            device: {
                kind: "string",
                label: "Input",
                default: "all"
            },
            channel: {
                kind: "number",
                label: "Ch",
                default: 0,
                min: 0,
                max: 16,
                step: 1
            }
        }
    },
    envelope: {
        type: "envelope",
        label: "Envelope",
        idPrefix: "env",
        inputs: [{ id: "gate", kind: "gate", label: "Gate" }],
        outputs: [{ id: "out", kind: "cv", label: "CV" }],
        params: {
            attack: {
                kind: "number",
                label: "Attack",
                default: 10,
                min: 1,
                max: 2000,
                step: 1,
                scale: "exp",
                unit: "ms"
            },
            decay: {
                kind: "number",
                label: "Decay",
                default: 150,
                min: 1,
                max: 2000,
                step: 1,
                scale: "exp",
                unit: "ms"
            },
            sustain: {
                kind: "number",
                label: "Sustain",
                default: 0.7,
                min: 0,
                max: 1,
                step: 0.01
            },
            release: {
                kind: "number",
                label: "Release",
                default: 200,
                min: 1,
                max: 3000,
                step: 1,
                scale: "exp",
                unit: "ms"
            }
        }
    },
    scope: {
        type: "scope",
        label: "Scope",
        idPrefix: "scope",
        inputs: [{ id: "in", kind: "audio", label: "In" }],
        outputs: [{ id: "out", kind: "audio", label: "Thru" }],
        params: {}
    },
    frequency: {
        type: "frequency",
        label: "Frequency",
        idPrefix: "freq",
        inputs: [{ id: "in", kind: "audio", label: "In" }],
        outputs: [{ id: "out", kind: "audio", label: "Thru" }],
        params: {}
    },
    output: {
        type: "output",
        label: "Output",
        idPrefix: "out",
        inputs: [{ id: "in", kind: "audio", label: "In" }],
        outputs: [],
        params: {
            volume: {
                kind: "number",
                label: "Volume",
                default: 0.8,
                min: 0,
                max: 1,
                step: 0.01
            }
        }
    }
};

export const MODULE_LIST: readonly ModuleDef[] = Object.values(MODULES);

function normalizeParamValue(def: ParamDef, raw: unknown): ParamValue {
    if (def.kind === "number") {
        const n = typeof raw === "number" ? raw : Number.NaN;
        if (!Number.isFinite(n)) return def.default;
        return Math.min(def.max, Math.max(def.min, n));
    }
    if (def.kind === "string") {
        return typeof raw === "string" ? raw : def.default;
    }
    return def.options.some((opt) => opt.value === raw) ? (raw as ParamValue) : def.default;
}

/**
 * Returns a fresh parameter map populated with default values for `type`.
 */
export function getDefaultParams(type: ModuleType): Record<string, ParamValue> {
    const def = MODULES[type];
    const params: Record<string, ParamValue> = {};
    for (const [key, paramDef] of Object.entries(def.params)) {
        params[key] = paramDef.default;
    }
    return params;
}

/**
 * Resolves a node's parameter map against `MODULES[type]`, filling missing keys with defaults
 * and clamping out-of-range numbers.
 */
export function resolveNodeParams(
    type: ModuleType,
    overrides?: Readonly<Record<string, unknown>>
): Record<string, ParamValue> {
    const def = MODULES[type];
    const resolved: Record<string, ParamValue> = {};
    for (const [key, paramDef] of Object.entries(def.params)) {
        resolved[key] =
            overrides && Object.hasOwn(overrides, key)
                ? normalizeParamValue(paramDef, overrides[key])
                : paramDef.default;
    }
    return resolved;
}

/**
 * Looks up an input or output port definition on `type`.
 */
export function getPortDef(
    type: ModuleType,
    portId: string,
    direction: "input" | "output"
): PortDef | undefined {
    const list = direction === "input" ? MODULES[type].inputs : MODULES[type].outputs;
    return list.find((port) => port.id === portId);
}

/**
 * Resolves the display unit for a numeric parameter, accounting for mode-dependent units.
 */
export function getParamUnit(
    def: NumberParamDef,
    params: Readonly<Record<string, ParamValue>>
): string {
    if (def.unitByParam) {
        const mode = String(params[def.unitByParam.param] ?? "");
        if (Object.hasOwn(def.unitByParam.map, mode)) {
            return def.unitByParam.map[mode];
        }
    }
    return def.unit ?? "";
}
