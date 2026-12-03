export interface SequenceEvent {
    midi: number | null;
    duration: number;
}

export interface AbcTune {
    title?: string;
    tempoBpm: number;
    events: SequenceEvent[];
}

const BASE_SEMITONE: Record<string, number> = {
    C: 0,
    D: 2,
    E: 4,
    F: 5,
    G: 7,
    A: 9,
    B: 11
};

const SHARP_ORDER = ["F", "C", "G", "D", "A", "E", "B"];
const FLAT_ORDER = ["B", "E", "A", "D", "G", "C", "F"];

const KEY_FIFTHS: Record<string, number> = {
    C: 0, Am: 0,
    G: 1, Em: 1,
    D: 2, Bm: 2,
    A: 3, "F#m": 3,
    E: 4, "C#m": 4,
    B: 5, "G#m": 5,
    "F#": 6, "D#m": 6,
    "C#": 7, "A#m": 7,
    F: -1, Dm: -1,
    Bb: -2, Gm: -2,
    Eb: -3, Cm: -3,
    Ab: -4, Fm: -4,
    Db: -5, Bbm: -5,
    Gb: -6, Ebm: -6,
    Cb: -7, Abm: -7
};

const ACCIDENTAL_OFFSET: Record<string, number> = {
    "^^": 2,
    "^": 1,
    "=": 0,
    "__": -2,
    "_": -1
};

function parseUnitLength(value: string): number | null {
    const frac = value.trim().match(/^(\d+)\s*\/\s*(\d+)$/);
    if (frac) {
        const num = Number(frac[1]);
        const den = Number(frac[2]);
        return num > 0 && den > 0 ? num / den : null;
    }
    const bare = value.trim().match(/^(\d+)$/);
    if (bare) {
        const num = Number(bare[1]);
        return num > 0 ? num : null;
    }
    return null;
}

function parseTempoBpm(value: string): number | null {
    const beatTempo = value.match(/(\d+)\s*\/\s*(\d+)\s*=\s*(\d+(?:\.\d+)?)/);
    if (beatTempo) {
        const num = Number(beatTempo[1]);
        const den = Number(beatTempo[2]);
        const bpm = Number(beatTempo[3]);
        if (num > 0 && den > 0 && bpm > 0) {
            return bpm * (num / den / 0.25);
        }
    }
    const bareTempo = value.match(/(\d+(?:\.\d+)?)/);
    if (bareTempo) {
        const bpm = Number(bareTempo[1]);
        return bpm > 0 ? bpm : null;
    }
    return null;
}

function parseKeyAccidentals(value: string): Map<string, number> {
    const accidentals = new Map<string, number>();
    const match = value.trim().match(/^([A-Ga-g][#b]?)(?:\s*(maj(?:or)?|m(?:in(?:or)?)?))?/i);
    if (!match) return accidentals;

    const rawRoot = match[1];
    const root = rawRoot[0].toUpperCase() + rawRoot.slice(1);
    const mode = match[2]?.toLowerCase() ?? "";
    const isMinor = mode.startsWith("m") && !mode.startsWith("maj");
    const fifths = KEY_FIFTHS[isMinor ? `${root}m` : root] ?? 0;

    if (fifths > 0) {
        for (let i = 0; i < fifths; i++) accidentals.set(SHARP_ORDER[i], 1);
    } else if (fifths < 0) {
        for (let i = 0; i < -fifths; i++) accidentals.set(FLAT_ORDER[i], -1);
    }
    return accidentals;
}

function readDurationFactor(input: string, start: number): { factor: number; nextIndex: number } {
    const match = input.slice(start).match(/^(\d+)?(\/+(\d+)?)?/);
    if (!match || match[0].length === 0) {
        return { factor: 1, nextIndex: start };
    }

    const num = match[1] ? Number(match[1]) : 1;
    const slashes = match[2];
    let den = 1;
    if (slashes) {
        if (match[3] && slashes.length === 1 + match[3].length) {
            den = Number(match[3]);
        } else {
            den = Math.pow(2, slashes.length);
        }
    }

    return {
        factor: den > 0 ? num / den : num,
        nextIndex: start + match[0].length
    };
}

/**
 * Converts a MIDI note number to frequency in Hz (`A4 = 69 = 440 Hz`).
 */
export function midiToHz(midi: number): number {
    return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Parses an ABC tune into events (`duration` in whole notes, `midi: null` for rests)
 * and `tempoBpm` normalized to quarter-note BPM (default `120`).
 */
export function parseAbc(source: string): AbcTune {
    let title: string | undefined;
    let unitLength = 0.125;
    let tempoBpm = 120;
    let keyAccidentals = new Map<string, number>();
    let measureAccidentals = new Map<string, number>();
    let inBody = false;

    const events: SequenceEvent[] = [];
    let pendingTie = false;
    let nextMultiplier = 1;

    function applyField(tag: string, rawValue: string): void {
        const value = rawValue.trim();
        switch (tag.toUpperCase()) {
            case "T":
                if (title === undefined && value.length > 0) title = value;
                break;
            case "L": {
                const parsed = parseUnitLength(value);
                if (parsed !== null) unitLength = parsed;
                break;
            }
            case "Q": {
                const parsed = parseTempoBpm(value);
                if (parsed !== null) tempoBpm = parsed;
                break;
            }
            case "K":
                keyAccidentals = parseKeyAccidentals(value);
                measureAccidentals.clear();
                inBody = true;
                break;
        }
    }

    for (const rawLine of source.split(/\r?\n/)) {
        const line = rawLine.replace(/%.*$/, "").trim();
        if (!line) continue;

        const headerMatch = line.match(/^([A-Za-z]):(.*)$/);
        if (headerMatch) {
            applyField(headerMatch[1], headerMatch[2]);
            continue;
        }

        if (!inBody) continue;

        let i = 0;
        while (i < line.length) {
            const ch = line[i];

            if (/\s/.test(ch)) {
                i++;
                continue;
            }

            if (ch === "[") {
                const inlineMatch = line.slice(i).match(/^\[([A-Za-z]):([^\]]*)\]/);
                if (inlineMatch) {
                    applyField(inlineMatch[1], inlineMatch[2]);
                    i += inlineMatch[0].length;
                    continue;
                }
            }

            if (ch === "!") {
                const decorationMatch = line.slice(i).match(/^![^!\s]+!/);
                if (decorationMatch) {
                    i += decorationMatch[0].length;
                    continue;
                }
            }

            if (ch === "|") {
                measureAccidentals.clear();
                i++;
                continue;
            }

            if (ch === "-") {
                pendingTie = true;
                i++;
                continue;
            }

            if (ch === ">") {
                if (events.length > 0) events[events.length - 1].duration *= 1.5;
                nextMultiplier = 0.5;
                i++;
                continue;
            }

            if (ch === "<") {
                if (events.length > 0) events[events.length - 1].duration *= 0.5;
                nextMultiplier = 1.5;
                i++;
                continue;
            }

            if (ch === "z" || ch === "x") {
                const { factor, nextIndex } = readDurationFactor(line, i + 1);
                events.push({ midi: null, duration: unitLength * factor * nextMultiplier });
                nextMultiplier = 1;
                pendingTie = false;
                i = nextIndex;
                continue;
            }

            const noteMatch = line.slice(i).match(/^(\^\^|\^|__|_|=)?([A-Ga-g])([',]*)/);
            if (noteMatch) {
                const accToken = noteMatch[1];
                const letter = noteMatch[2];
                const octaveMods = noteMatch[3];
                const upper = letter.toUpperCase();

                let octave = letter === upper ? 4 : 5;
                for (const mod of octaveMods) {
                    octave += mod === "'" ? 1 : -1;
                }

                const pitchKey = `${upper}${octave}`;
                let acc: number;
                if (accToken) {
                    acc = ACCIDENTAL_OFFSET[accToken];
                    measureAccidentals.set(pitchKey, acc);
                } else {
                    acc = measureAccidentals.get(pitchKey) ?? keyAccidentals.get(upper) ?? 0;
                }

                const midi = 12 * (octave + 1) + BASE_SEMITONE[upper] + acc;
                const { factor, nextIndex } = readDurationFactor(line, i + noteMatch[0].length);
                const duration = unitLength * factor * nextMultiplier;
                nextMultiplier = 1;

                if (pendingTie && events.length > 0 && events[events.length - 1].midi === midi) {
                    events[events.length - 1].duration += duration;
                } else {
                    events.push({ midi, duration });
                }
                pendingTie = false;
                i = nextIndex;
                continue;
            }

            i++;
        }
    }

    return { title, tempoBpm, events };
}
