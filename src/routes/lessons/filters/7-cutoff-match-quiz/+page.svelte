<script lang="ts">
    import FilterMatchQuiz from "$lib/components/quiz/FilterMatchQuiz.svelte";
</script>

<FilterMatchQuiz
    question="Try to match the filter cutoff to the example"
    match={["type", "cutoff"]}
    questionCount={5}
    requireStreak={true}
    allowMoreQuestions={true}
    showDirectionHints={true}
    showFrequency={false}
/>
