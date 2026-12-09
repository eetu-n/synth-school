<script lang="ts">
    import FilterCompareQuiz from "$lib/components/quiz/FilterCompareQuiz.svelte";
</script>

<FilterCompareQuiz
    question="Which highpass filter cutoff is lower?"
    questionCount={3}
    requireStreak={true}
    allowMoreQuestions={true}
    audioMode="audible"
    random={{ compare: "cutoff", goal: "lowest", fixed: { type: "highpass" } }}
    showFrequency={true}
/>
