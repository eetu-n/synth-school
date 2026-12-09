<script lang="ts">
    import FilterCompareQuiz from "$lib/components/quiz/FilterCompareQuiz.svelte";
</script>

<FilterCompareQuiz
    question="Which lowpass filter has a lower cutoff?"
    questionCount={3}
    requireStreak={true}
    allowMoreQuestions={true}
    random={{ compare: "cutoff", goal: "lowest" }}
    showFrequency={true}
/>
