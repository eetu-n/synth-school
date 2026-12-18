<script lang="ts">
    import { untrack } from "svelte";
    import { midiState } from "$lib/audio/framework/midiState.svelte";
    import {
        useAutomationNode,
        type AudioParamTargets
    } from "$lib/audio/framework/useAutomationNode.svelte";
    import ConstantCvNode from "$lib/audio/nodes/ConstantCvNode";

    const MIDI_REF_NOTE = 57; // A3 = 220 Hz
    const PITCH_BEND_SEMITONES = 2;

    interface HeldNote {
        note: number;
        velocity: number;
        deviceId: string;
    }

    let {
        name = "midi",
        deviceId = "all",
        channel = 0,
        pitchTarget = null,
        velocityTarget = null,
        gate = $bindable(false),
        note = $bindable<number | null>(null),
        pitchNode = $bindable<ConstantCvNode | null>(null),
        velocityNode = $bindable<ConstantCvNode | null>(null)
    }: {
        name?: string;
        deviceId?: string;
        channel?: number;
        pitchTarget?: AudioParamTargets;
        velocityTarget?: AudioParamTargets;
        gate?: boolean;
        note?: number | null;
        pitchNode?: ConstantCvNode | null;
        velocityNode?: ConstantCvNode | null;
    } = $props();

    const pitchAudio = useAutomationNode(
        (ctx) => new ConstantCvNode(`${name}_pitch`, ctx, 0),
        () => pitchTarget
    );
    const velocityAudio = useAutomationNode(
        (ctx) => new ConstantCvNode(`${name}_vel`, ctx, 0),
        () => velocityTarget
    );

    $effect(() => {
        pitchNode = pitchAudio.current;
    });

    $effect(() => {
        velocityNode = velocityAudio.current;
    });

    let heldNotes: HeldNote[] = [];
    let lastNote: number | null = null;
    let pitchBendSemitones = 0;

    function applyPitch(midiNote: number, smooth: boolean) {
        const voct = (midiNote - MIDI_REF_NOTE + pitchBendSemitones) / 12;
        pitchAudio.current?.setValue(voct, smooth);
    }

    function clearNotes() {
        heldNotes = [];
        gate = false;
    }

    $effect(() => {
        const activeDeviceId = deviceId;
        const activeChannel = channel;

        const unsubscribe = untrack(() => {
            clearNotes();
            lastNote = null;
            note = null;
            pitchBendSemitones = 0;
            pitchAudio.current?.setValue(0, false);
            velocityAudio.current?.setValue(0, false);

            return midiState.subscribe((event) => {
                if (event.kind === "disconnect") {
                    if (activeDeviceId !== "all" && event.deviceId !== activeDeviceId) return;
                    heldNotes = heldNotes.filter((entry) => entry.deviceId !== event.deviceId);
                    if (heldNotes.length > 0) {
                        const top = heldNotes[heldNotes.length - 1];
                        lastNote = top.note;
                        note = top.note;
                        applyPitch(top.note, false);
                        gate = true;
                    } else {
                        gate = false;
                    }
                    return;
                }

                if (activeDeviceId !== "all" && event.deviceId !== activeDeviceId) return;
                if (activeChannel !== 0 && event.channel !== activeChannel) return;

                const { status, data1, data2 } = event;
                if (status === 0x90 && data2 > 0) {
                    heldNotes = heldNotes.filter(
                        (entry) => !(entry.note === data1 && entry.deviceId === event.deviceId)
                    );
                    const velocity = data2 / 127;
                    heldNotes.push({ note: data1, velocity, deviceId: event.deviceId });
                    lastNote = data1;
                    note = data1;
                    applyPitch(data1, false);
                    velocityAudio.current?.setValue(velocity, false);
                    gate = true;
                } else if (status === 0x80 || (status === 0x90 && data2 === 0)) {
                    heldNotes = heldNotes.filter(
                        (entry) => !(entry.note === data1 && entry.deviceId === event.deviceId)
                    );
                    if (heldNotes.length > 0) {
                        const top = heldNotes[heldNotes.length - 1];
                        lastNote = top.note;
                        note = top.note;
                        applyPitch(top.note, false);
                        velocityAudio.current?.setValue(top.velocity, false);
                        gate = true;
                    } else {
                        gate = false;
                    }
                } else if (status === 0xe0) {
                    const raw14 = (data2 << 7) | data1;
                    pitchBendSemitones = ((raw14 - 8192) / 8192) * PITCH_BEND_SEMITONES;
                    if (lastNote !== null) {
                        applyPitch(lastNote, true);
                    }
                } else if (status === 0xb0 && (data1 === 120 || data1 === 123)) {
                    heldNotes = heldNotes.filter((entry) => entry.deviceId !== event.deviceId);
                    gate = heldNotes.length > 0;
                }
            });
        });

        return () => {
            unsubscribe();
            untrack(() => {
                clearNotes();
                note = null;
            });
        };
    });
</script>
