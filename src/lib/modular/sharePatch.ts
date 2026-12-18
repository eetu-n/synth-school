import { createNodeId, formatPortRef, parsePortRef } from "./graph";
import { MODULES } from "./modules";
import { sanitizePatch } from "./storage";
import type {
    ModuleType,
    ParamValue,
    PatchNodeSpec,
    SynthPatch
} from "./types";

const PATCH_HASH_PARAM = "patch";
const TUPLE_FORMAT_VERSION = 1;
const POS_QUANT_PX = 10;
const MAX_DECOMPRESSED_BYTES = 262_144;

interface ModuleCodec {
    id: number;
    inputs: readonly string[];
    outputs: readonly string[];
    params: readonly string[];
    enums?: Readonly<Record<string, readonly ParamValue[]>>;
}

// Append-only ID mappings so shared links remain valid as new modules, ports, or params are added.
const MODULE_CODECS: Readonly<Record<ModuleType, ModuleCodec>> = {
    osc: {
        id: 0,
        inputs: ["voct", "pitch"],
        outputs: ["out"],
        params: ["waveform", "fmMode", "frequency", "pitchDepth"],
        enums: {
            waveform: ["sine", "triangle", "sawtooth", "square"],
            fmMode: ["exp", "linear"]
        }
    },
    supersaw: {
        id: 1,
        inputs: ["voct", "pitch"],
        outputs: ["out"],
        params: ["fmMode", "frequency", "voices", "spread", "pitchDepth"],
        enums: {
            fmMode: ["exp", "linear"]
        }
    },
    noise: {
        id: 2,
        inputs: [],
        outputs: ["out"],
        params: ["level"]
    },
    filter: {
        id: 3,
        inputs: ["in", "cutoff"],
        outputs: ["out"],
        params: ["type", "cutoff", "q", "slope", "cutoffDepth"],
        enums: {
            type: ["lowpass", "highpass", "bandpass"],
            slope: [1, 2, 4]
        }
    },
    vca: {
        id: 4,
        inputs: ["in", "gain"],
        outputs: ["out"],
        params: ["level", "gainDepth"]
    },
    lfo: {
        id: 5,
        inputs: [],
        outputs: ["out"],
        params: ["shape", "rate"],
        enums: {
            shape: ["sine", "triangle", "sawtooth", "square"]
        }
    },
    gate: {
        id: 6,
        inputs: [],
        outputs: ["out"],
        params: []
    },
    midi: {
        id: 7,
        inputs: [],
        outputs: ["pitch", "gate", "vel"],
        params: ["channel"]
    },
    envelope: {
        id: 8,
        inputs: ["gate"],
        outputs: ["out"],
        params: ["attack", "decay", "sustain", "release"]
    },
    scope: {
        id: 9,
        inputs: ["in"],
        outputs: ["out"],
        params: []
    },
    frequency: {
        id: 10,
        inputs: ["in"],
        outputs: ["out"],
        params: []
    },
    output: {
        id: 11,
        inputs: ["in"],
        outputs: [],
        params: ["volume"]
    }
};

const CODEC_ID_TO_TYPE = new Map<number, ModuleType>(
    (Object.entries(MODULE_CODECS) as Array<[ModuleType, ModuleCodec]>).map(([type, codec]) => [
        codec.id,
        type
    ])
);

function packTuplePatch(patch: SynthPatch) {
    const idToIndex = new Map<string, number>();
    const nodeTypes: ModuleType[] = [];
    const packedNodes: Array<Array<number | string>> = [];

    for (const node of patch.nodes) {
        if (!Object.hasOwn(MODULE_CODECS, node.type)) continue;
        const codec = MODULE_CODECS[node.type];
        const def = MODULES[node.type];
        const qx = node.pos ? Math.round(node.pos[0] / POS_QUANT_PX) : 0;
        const qy = node.pos ? Math.round(node.pos[1] / POS_QUANT_PX) : 0;
        const tuple: Array<number | string> = [codec.id, qx, qy];

        for (let paramIdx = 0; paramIdx < codec.params.length; paramIdx++) {
            const key = codec.params[paramIdx];
            if (!Object.hasOwn(node.params, key)) continue;
            const value = node.params[key];
            const paramDef = def.params[key];
            if (paramDef && value === paramDef.default) continue;
            const enumOpts = codec.enums?.[key];
            const encodedValue = enumOpts
                ? enumOpts.indexOf(value)
                : typeof value === "number"
                  ? Math.round(value * 1e4) / 1e4
                  : value;
            if (enumOpts && encodedValue === -1) continue;
            tuple.push(paramIdx, encodedValue);
        }

        idToIndex.set(node.id, packedNodes.length);
        nodeTypes.push(node.type);
        packedNodes.push(tuple);
    }

    const packedEdges: number[] = [];
    for (const edge of patch.edges) {
        const src = parsePortRef(edge[0]);
        const tgt = parsePortRef(edge[1]);
        if (!src || !tgt) continue;

        const srcIdx = idToIndex.get(src.nodeId);
        const tgtIdx = idToIndex.get(tgt.nodeId);
        if (srcIdx === undefined || tgtIdx === undefined) continue;

        const srcPortIdx = MODULE_CODECS[nodeTypes[srcIdx]].outputs.indexOf(src.portId);
        const tgtPortIdx = MODULE_CODECS[nodeTypes[tgtIdx]].inputs.indexOf(tgt.portId);
        if (srcPortIdx < 0 || tgtPortIdx < 0) continue;

        packedEdges.push(srcIdx, srcPortIdx, tgtIdx, tgtPortIdx);
    }

    return [TUPLE_FORMAT_VERSION, packedNodes, packedEdges];
}

function unpackTuplePatch(raw: unknown): SynthPatch | null {
    if (!Array.isArray(raw) || raw.length !== 3 || raw[0] !== TUPLE_FORMAT_VERSION) {
        return null;
    }

    const rawNodes = raw[1];
    const rawEdges = raw[2];
    if (!Array.isArray(rawNodes) || !Array.isArray(rawEdges)) {
        return null;
    }

    const patch: SynthPatch = { v: 1, nodes: [], edges: [] };
    const nodeSlots: Array<PatchNodeSpec | null> = [];

    for (const entry of rawNodes) {
        if (!Array.isArray(entry) || entry.length < 3) {
            nodeSlots.push(null);
            continue;
        }
        const type = typeof entry[0] === "number" ? CODEC_ID_TO_TYPE.get(entry[0]) : undefined;
        if (!type) {
            nodeSlots.push(null);
            continue;
        }

        const codec = MODULE_CODECS[type];
        const qx = typeof entry[1] === "number" && Number.isFinite(entry[1]) ? entry[1] : 0;
        const qy = typeof entry[2] === "number" && Number.isFinite(entry[2]) ? entry[2] : 0;
        const params: Record<string, ParamValue> = {};

        for (let i = 3; i + 1 < entry.length; i += 2) {
            const paramIdx = entry[i];
            if (
                typeof paramIdx !== "number" ||
                !Number.isInteger(paramIdx) ||
                paramIdx < 0 ||
                paramIdx >= codec.params.length
            ) {
                continue;
            }
            const key = codec.params[paramIdx];
            const rawValue = entry[i + 1];
            const enumOpts = codec.enums?.[key];
            if (
                enumOpts &&
                typeof rawValue === "number" &&
                Number.isInteger(rawValue) &&
                rawValue >= 0 &&
                rawValue < enumOpts.length
            ) {
                params[key] = enumOpts[rawValue];
            } else if (typeof rawValue === "number" || typeof rawValue === "string") {
                params[key] = rawValue;
            }
        }

        const spec: PatchNodeSpec = {
            id: createNodeId(patch, type),
            type,
            params,
            pos: [Math.round(qx * POS_QUANT_PX), Math.round(qy * POS_QUANT_PX)]
        };
        patch.nodes.push(spec);
        nodeSlots.push(spec);
    }

    for (let i = 0; i + 3 < rawEdges.length; i += 4) {
        const srcIdx = rawEdges[i];
        const srcPortIdx = rawEdges[i + 1];
        const tgtIdx = rawEdges[i + 2];
        const tgtPortIdx = rawEdges[i + 3];
        if (
            typeof srcIdx !== "number" ||
            typeof srcPortIdx !== "number" ||
            typeof tgtIdx !== "number" ||
            typeof tgtPortIdx !== "number" ||
            !Number.isInteger(srcIdx) ||
            !Number.isInteger(srcPortIdx) ||
            !Number.isInteger(tgtIdx) ||
            !Number.isInteger(tgtPortIdx)
        ) {
            continue;
        }

        const srcNode = nodeSlots[srcIdx];
        const tgtNode = nodeSlots[tgtIdx];
        if (!srcNode || !tgtNode) continue;

        const srcPortId = MODULE_CODECS[srcNode.type].outputs[srcPortIdx];
        const tgtPortId = MODULE_CODECS[tgtNode.type].inputs[tgtPortIdx];
        if (!srcPortId || !tgtPortId) continue;

        patch.edges.push([formatPortRef(srcNode.id, srcPortId), formatPortRef(tgtNode.id, tgtPortId)]);
    }

    return sanitizePatch(patch);
}

function toArrayBufferBytes(src: Uint8Array): Uint8Array<ArrayBuffer> {
    const copy = new Uint8Array(new ArrayBuffer(src.length));
    copy.set(src);
    return copy;
}

function toBase64Url(bytes: Uint8Array): string {
    let binary = "";
    for (let i = 0; i < bytes.length; i++) {
        binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(encoded: string): Uint8Array<ArrayBuffer> | null {
    if (!encoded || !/^[A-Za-z0-9_-]+$/.test(encoded)) return null;
    const padded = encoded
        .replace(/-/g, "+")
        .replace(/_/g, "/")
        .padEnd(Math.ceil(encoded.length / 4) * 4, "=");
    try {
        const binary = atob(padded);
        const bytes = new Uint8Array(new ArrayBuffer(binary.length));
        for (let i = 0; i < binary.length; i++) {
            bytes[i] = binary.charCodeAt(i);
        }
        return bytes;
    } catch {
        return null;
    }
}

async function deflateRaw(input: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
    const stream = new Blob([input]).stream().pipeThrough(new CompressionStream("deflate-raw"));
    return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function inflateRaw(
    input: Uint8Array<ArrayBuffer>
): Promise<Uint8Array<ArrayBuffer> | null> {
    if (typeof DecompressionStream === "undefined") return null;
    try {
        const stream = new Blob([input])
            .stream()
            .pipeThrough(new DecompressionStream("deflate-raw"));
        const reader = stream.getReader();
        const chunks: Uint8Array[] = [];
        let totalBytes = 0;

        while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            if (!value) continue;
            totalBytes += value.byteLength;
            if (totalBytes > MAX_DECOMPRESSED_BYTES) {
                await reader.cancel();
                return null;
            }
            chunks.push(value);
        }

        const result = new Uint8Array(new ArrayBuffer(totalBytes));
        let offset = 0;
        for (const chunk of chunks) {
            result.set(chunk, offset);
            offset += chunk.byteLength;
        }
        return result;
    } catch {
        return null;
    }
}

/**
 * Compresses and base64url-encodes a `SynthPatch` for URL hash sharing.
 */
export async function encodePatch(patch: SynthPatch): Promise<string> {
    const json = JSON.stringify(packTuplePatch(patch));
    const rawBytes = toArrayBufferBytes(new TextEncoder().encode(json));
    const plain = `p.${toBase64Url(rawBytes)}`;
    if (typeof CompressionStream !== "undefined") {
        try {
            const compressed = `z.${toBase64Url(await deflateRaw(rawBytes))}`;
            return compressed.length < plain.length ? compressed : plain;
        } catch {
            // Fall back to uncompressed base64url payload
        }
    }
    return plain;
}

/**
 * Decodes and sanitizes a patch string produced by `encodePatch`, or returns `null`.
 */
export async function decodePatch(encoded: string): Promise<SynthPatch | null> {
    let bytes: Uint8Array<ArrayBuffer> | null = null;
    if (encoded.startsWith("z.")) {
        const compressed = fromBase64Url(encoded.slice(2));
        if (!compressed) return null;
        bytes = await inflateRaw(compressed);
    } else if (encoded.startsWith("p.")) {
        const raw = fromBase64Url(encoded.slice(2));
        if (!raw || raw.byteLength > MAX_DECOMPRESSED_BYTES) return null;
        bytes = raw;
    }
    if (!bytes) return null;

    try {
        const parsed: unknown = JSON.parse(new TextDecoder().decode(bytes));
        return Array.isArray(parsed) ? unpackTuplePatch(parsed) : sanitizePatch(parsed);
    } catch {
        return null;
    }
}

/**
 * Returns `true` when `hash` contains a non-empty `patch` parameter.
 */
export function hasHashPatch(hash: string): boolean {
    const raw = hash.startsWith("#") ? hash.slice(1) : hash;
    const value = new URLSearchParams(raw).get(PATCH_HASH_PARAM);
    return value !== null && value.length > 0;
}

/**
 * Extracts and decodes the `patch` parameter from a URL hash string.
 */
export async function decodePatchFromHash(hash: string): Promise<SynthPatch | null> {
    const raw = hash.startsWith("#") ? hash.slice(1) : hash;
    const encoded = new URLSearchParams(raw).get(PATCH_HASH_PARAM);
    if (!encoded) return null;
    return decodePatch(encoded);
}

/**
 * Returns a URL with `patch` set in its hash fragment, preserving other hash parameters.
 */
export function buildPatchHashUrl(baseUrl: string | URL, encoded: string): URL {
    const url = new URL(baseUrl);
    const params = new URLSearchParams(url.hash.replace(/^#/, ""));
    params.set(PATCH_HASH_PARAM, encoded);
    url.hash = params.toString();
    return url;
}

/**
 * Returns a URL with any `patch` hash parameter removed, or `null` when none was present.
 */
export function removePatchFromHashUrl(baseUrl: string | URL): URL | null {
    const url = new URL(baseUrl);
    const params = new URLSearchParams(url.hash.replace(/^#/, ""));
    if (!params.has(PATCH_HASH_PARAM)) return null;
    params.delete(PATCH_HASH_PARAM);
    url.hash = params.toString();
    return url;
}
