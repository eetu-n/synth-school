<script lang="ts">
    import WaveformQuiz from "$lib/components/quiz/WaveformQuiz.svelte";
</script>

<WaveformQuiz
    question="Which oscillator type is this?"
    questionCount={5}
    requireStreak={true}
    allowMoreQuestions={true}
    includeAllWaveforms={true}
/>
