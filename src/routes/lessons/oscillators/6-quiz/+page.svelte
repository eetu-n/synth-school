<script lang="ts">
    import WaveformQuiz from "$lib/components/quiz/WaveformQuiz.svelte";
</script>

<WaveformQuiz
    question="Which oscillator type is this?"
    questionCount={3}
    requireStreak={true}
    allowMoreQuestions={true}
    showScope={true}
/>
