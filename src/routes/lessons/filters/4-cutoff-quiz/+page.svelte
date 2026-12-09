<script lang="ts">
    import FilterCompareQuiz from "$lib/components/quiz/FilterCompareQuiz.svelte";
</script>

<FilterCompareQuiz
    question="Which lowpass filter cutoff is lower?"
    questionCount={5}
    requireStreak={true}
    allowMoreQuestions={true}
    audioMode="audible"
    random={{ compare: "cutoff", goal: "lowest" }}
    showFrequency={false}
/>
