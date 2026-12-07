import type RoutedAudioNode from '$lib/audio/framework/RoutedAudioNode';
import RouterNode from '$lib/audio/framework/RouterNode';

export const audioState = $state({
    context: null as AudioContext | null,
    destinationNode: null as RoutedAudioNode<AudioDestinationNode> | null,
    masterNode: null as RoutedAudioNode<GainNode> | null,
    preMasterNode: null as RouterNode | null,
    masterGain: 0.9,
    masterMuted: false,
    isStarting: false,
    error: null as string | null,
    loadingCount: 0
});

export const audioLoadingState = {
    get isLoading() {
        return audioState.isStarting || audioState.loadingCount > 0;
    },
    increment() {
        audioState.loadingCount++;
    },
    decrement() {
        audioState.loadingCount = Math.max(0, audioState.loadingCount - 1);
    }
};
