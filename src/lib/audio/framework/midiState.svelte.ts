import { untrack } from "svelte";
import { browser } from "$app/environment";

export interface MidiInputDevice {
    id: string;
    name: string;
}

export type MidiStatus = "idle" | "requesting" | "ready" | "unsupported" | "denied";

export type MidiMessageEventData =
    | {
          kind: "message";
          deviceId: string;
          status: number;
          channel: number;
          data1: number;
          data2: number;
      }
    | {
          kind: "disconnect";
          deviceId: string;
      };

type MidiListener = (event: MidiMessageEventData) => void;

/**
 * Shared reactive Web MIDI manager tracking connected inputs and dispatching channel messages.
 */
class MidiState {
    status = $state<MidiStatus>("idle");
    inputs = $state.raw<MidiInputDevice[]>([]);

    private midiAccess: MIDIAccess | null = null;
    private requestPromise: Promise<void> | null = null;
    private listeners = new Set<MidiListener>();
    private inputListeners = new Map<
        string,
        { port: MIDIInput; handler: (event: MIDIMessageEvent) => void }
    >();

    requestAccess(): Promise<void> {
        if (!browser) return Promise.resolve();
        if (this.midiAccess) {
            this.status = "ready";
            this.syncInputs();
            return Promise.resolve();
        }
        if (this.requestPromise) return this.requestPromise;

        if (typeof navigator === "undefined" || typeof navigator.requestMIDIAccess !== "function") {
            this.status = "unsupported";
            return Promise.resolve();
        }

        this.status = "requesting";
        this.requestPromise = navigator
            .requestMIDIAccess()
            .then((access) => {
                this.midiAccess = access;
                this.status = "ready";
                access.addEventListener("statechange", () => {
                    this.syncInputs();
                });
                this.syncInputs();
            })
            .catch(() => {
                this.status = "denied";
            })
            .finally(() => {
                this.requestPromise = null;
            });

        return this.requestPromise;
    }

    subscribe(listener: MidiListener): () => void {
        this.listeners.add(listener);
        if (browser && untrack(() => this.status === "idle")) {
            void this.requestAccess();
        }
        return () => {
            this.listeners.delete(listener);
        };
    }

    private emit(event: MidiMessageEventData): void {
        for (const listener of this.listeners) {
            listener(event);
        }
    }

    private handleMidiMessage(deviceId: string, event: MIDIMessageEvent): void {
        const data = event.data;
        if (!data || data.length < 2) return;

        const statusByte = data[0];
        if (statusByte < 0x80 || statusByte >= 0xf0) return;

        this.emit({
            kind: "message",
            deviceId,
            status: statusByte & 0xf0,
            channel: (statusByte & 0x0f) + 1,
            data1: data[1] ?? 0,
            data2: data[2] ?? 0
        });
    }

    private syncInputs(): void {
        if (!this.midiAccess) return;

        const nextList: MidiInputDevice[] = [];
        const nextIds = new Set<string>();

        for (const port of this.midiAccess.inputs.values()) {
            if (port.state !== "connected") continue;

            nextIds.add(port.id);
            nextList.push({
                id: port.id,
                name: port.name || port.manufacturer || "MIDI Input"
            });

            const existing = this.inputListeners.get(port.id);
            if (existing && existing.port !== port) {
                existing.port.removeEventListener("midimessage", existing.handler);
                this.inputListeners.delete(port.id);
            }

            if (!this.inputListeners.has(port.id)) {
                const deviceId = port.id;
                const handler = (event: MIDIMessageEvent) => {
                    this.handleMidiMessage(deviceId, event);
                };
                port.addEventListener("midimessage", handler);
                this.inputListeners.set(port.id, { port, handler });
            }

            if (port.connection === "closed") {
                void port.open().catch(() => {
                    // Ignore device open failure
                });
            }
        }

        for (const [id, entry] of this.inputListeners) {
            if (!nextIds.has(id) || entry.port.state !== "connected") {
                entry.port.removeEventListener("midimessage", entry.handler);
                this.inputListeners.delete(id);
                this.emit({ kind: "disconnect", deviceId: id });
            }
        }

        this.inputs = nextList;
    }
}

export const midiState = new MidiState();
