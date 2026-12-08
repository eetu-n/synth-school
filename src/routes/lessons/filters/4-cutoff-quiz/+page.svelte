<script lang="ts">
    import FilterCompareQuiz, { type FilterOption } from "$lib/components/quiz/FilterCompareQuiz.svelte";
    import type { QuizOption } from "$lib/quiz/types";

    const options: QuizOption<FilterOption>[] = [
        { id: "low", value: { cutoff: 400 }, isCorrect: true },
        { id: "high", value: { cutoff: 2000 }, isCorrect: false }
    ];
</script>

<FilterCompareQuiz
    question="Which filter cutoff is lower?"
    {options}
/>
