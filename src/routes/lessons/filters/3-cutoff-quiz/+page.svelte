<script lang="ts">
    import FilterCompareQuiz, { type FilterOption } from "$lib/components/quiz/FilterCompareQuiz.svelte";
    import type { QuizOption } from "$lib/quiz/types";

    const options: QuizOption<FilterOption>[][] = [
        [
            { id: "low", value: { cutoff: 400 }, isCorrect: true },
            { id: "high", value: { cutoff: 2000 }, isCorrect: false }
        ],
        [
            { id: "low", value: { cutoff: 600 }, isCorrect: true },
            { id: "high", value: { cutoff: 1500 }, isCorrect: false }
        ],
        [
            { id: "low", value: { cutoff: 800 }, isCorrect: true },
            { id: "high", value: { cutoff: 1300 }, isCorrect: false }
        ]
    ];
</script>

<FilterCompareQuiz
    question="Which lowpass filter has a lower cutoff?"
    {options}
    showFrequency={true}
/>
