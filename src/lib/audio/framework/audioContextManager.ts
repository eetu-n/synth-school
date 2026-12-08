import RoutedAudioNode from '$lib/audio/framework/RoutedAudioNode';
import RouterNode from '$lib/audio/framework/RouterNode';
import { initAudioParam } from '$lib/audio/framework/audioParam';
import { audioState } from './audioState.svelte';

let audioContext: AudioContext | null = null;
let stateChangeListener: (() => void) | null = null;
let promiseSettled = false;

let resolveAudioContext: (value: AudioContext) => void;
let rejectAudioContext: (reason?: unknown) => void;
let audioContextPromise: Promise<AudioContext>;

function createNewPromise() {
    promiseSettled = false;
    audioContextPromise = new Promise<AudioContext>((resolve, reject) => {
        resolveAudioContext = (value: AudioContext) => {
            promiseSettled = true;
            resolve(value);
        };
        rejectAudioContext = (reason?: unknown) => {
            promiseSettled = true;
            reject(reason);
        };
    });
}

// Initial promise
createNewPromise();

function removeStateChangeListener(ctx: AudioContext | null) {
    if (ctx && stateChangeListener) {
        ctx.removeEventListener('statechange', stateChangeListener);
    }
    stateChangeListener = null;
}

function createMasterBus(context: AudioContext) {
    const gainNode = context.createGain();
    initAudioParam(
        gainNode.gain,
        audioState.masterMuted ? 0 : audioState.masterGain,
        context
    );

    const preMaster = new RouterNode('pre_master_router', context);
    const master = new RoutedAudioNode('master_mixer', context, gainNode);
    const destination = new RoutedAudioNode('destination', context, context.destination);

    preMaster.connect(master);
    master.connect(destination);

    audioState.preMasterNode = preMaster;
    audioState.masterNode = master;
    audioState.destinationNode = destination;
}

function destroyMasterBus() {
    audioState.preMasterNode?.destroy();
    audioState.masterNode?.destroy();
    audioState.destinationNode?.destroy();

    audioState.preMasterNode = null;
    audioState.masterNode = null;
    audioState.destinationNode = null;
}

/**
 * Returns a promise that resolves when the shared `AudioContext` is running.
 */
export function getAudioContext(): Promise<AudioContext> {
    return audioContextPromise;
}

/**
 * Creates or resumes the shared `AudioContext`, initializes the master bus, and updates `audioState`.
 */
export function startAudioContext(): AudioContext {
    if (audioContext && audioContext.state === 'running') {
        if (!promiseSettled) {
            resolveAudioContext(audioContext);
        }
        return audioContext;
    }

    if (!audioContext || audioContext.state === 'closed') {
        if (promiseSettled) {
            createNewPromise();
        }
        audioContext = new AudioContext();
        createMasterBus(audioContext);
        audioState.context = audioContext;

        if (audioContext.state === 'running') {
            resolveAudioContext(audioContext);
            return audioContext;
        }
    } else if (promiseSettled) {
        createNewPromise();
    }

    const ctx = audioContext;
    const currentResolve = resolveAudioContext;
    const currentReject = rejectAudioContext;

    removeStateChangeListener(ctx);
    stateChangeListener = () => {
        if (ctx === audioContext && ctx.state === 'running') {
            removeStateChangeListener(ctx);
            currentResolve(ctx);
        }
    };
    ctx.addEventListener('statechange', stateChangeListener);

    if (ctx.state === 'suspended') {
        ctx.resume()
            .then(() => {
                if (ctx === audioContext && ctx.state === 'running') {
                    removeStateChangeListener(ctx);
                    currentResolve(ctx);
                }
            })
            .catch((err) => {
                if (ctx === audioContext) {
                    removeStateChangeListener(ctx);
                    currentReject(err);
                }
            });
    }

    return ctx;
}

/**
 * Starts or resumes the shared `AudioContext` while managing `audioState.isStarting` and `audioState.error`.
 */
export async function startAudio(): Promise<AudioContext | null> {
    if (audioState.isStarting) {
        try {
            return await getAudioContext();
        } catch {
            return null;
        }
    }

    audioState.isStarting = true;
    audioState.error = null;

    startAudioContext();

    try {
        return await getAudioContext();
    } catch (e: unknown) {
        audioState.error = e instanceof Error ? e.message : String(e);
        return null;
    } finally {
        audioState.isStarting = false;
    }
}

/**
 * Closes the active `AudioContext`, tears down the master bus, clears `audioState`, and resets the context promise.
 */
export function closeAudioContext(): void {
    if (!audioContext || audioContext.state === 'closed') return;

    const contextToClose = audioContext;
    removeStateChangeListener(contextToClose);
    audioContext = null;

    destroyMasterBus();

    audioState.context = null;
    audioState.isStarting = false;
    audioState.error = null;

    // Reset promise for the next start IMMEDIATELY and SYNCHRONOUSLY
    createNewPromise();

    contextToClose.close().catch(console.error);
}
