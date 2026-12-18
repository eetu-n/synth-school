export type PortKind = "audio" | "cv" | "gate";

export interface PortDef {
    id: string;
    kind: PortKind;
    label: string;
}

export type ParamValue = number | string;

export interface NumberParamDef {
    kind: "number";
    label: string;
    default: number;
    min: number;
    max: number;
    step?: number;
    scale?: "linear" | "log" | "exp";
    unit?: string;
    unitByParam?: { param: string; map: Readonly<Record<string, string>> };
}

export interface EnumOption {
    value: ParamValue;
    label: string;
}

export interface EnumParamDef {
    kind: "enum";
    label: string;
    default: ParamValue;
    options: readonly EnumOption[];
}

export interface StringParamDef {
    kind: "string";
    label: string;
    default: string;
}

export type ParamDef = NumberParamDef | EnumParamDef | StringParamDef;

export type ModuleType =
    | "osc"
    | "supersaw"
    | "noise"
    | "filter"
    | "vca"
    | "lfo"
    | "gate"
    | "midi"
    | "envelope"
    | "scope"
    | "frequency"
    | "output";

export interface ModuleDef {
    type: ModuleType;
    label: string;
    idPrefix: string;
    inputs: readonly PortDef[];
    outputs: readonly PortDef[];
    params: Readonly<Record<string, ParamDef>>;
}

export interface PatchNodeSpec {
    id: string;
    type: ModuleType;
    params: Record<string, ParamValue>;
    pos?: [number, number];
}

/** `"nodeId.portId"` source/target endpoint pair. */
export type PatchEdgeSpec = [source: string, target: string];

export interface SynthPatch {
    v: 1;
    nodes: PatchNodeSpec[];
    edges: PatchEdgeSpec[];
}

export interface PortRef {
    nodeId: string;
    portId: string;
}
