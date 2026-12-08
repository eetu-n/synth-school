<script lang="ts">
    import FilterCompareQuiz from "$lib/components/quiz/FilterCompareQuiz.svelte";
</script>

<FilterCompareQuiz
    question="Comparing only the filter curves without audio, which lowpass filter cutoff is lower?"
    questionCount={3}
    allowMoreQuestions={true}
    audioMode="silent"
    random={{ compare: "cutoff", goal: "lowest" }}
    showFrequency={true}
/>
