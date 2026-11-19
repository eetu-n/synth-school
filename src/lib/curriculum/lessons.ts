import type { ModuleNode } from '$lib/modular/types';

export const CURRICULUM_MODULES: ModuleNode[] = [
  {
    id: 'oscillators',
    phase: 1,
    title: 'Oscillators',
    description: 'Learn about the parts of a synthesizer that create the sound',
    href: '/lessons/oscillators/1-intro',
    targets: ['filters']
  },
  {
    id: 'filters',
    phase: 2,
    title: 'Filters',
    description: 'Learn how to affect the sound created from an oscillator',
    href: '/lessons/filters/1-intro',
    outputs: 2,
    targets: ['envelopes', 'lfos']
  },
  {
    id: 'envelopes',
    phase: 3,
    title: 'Envelopes',
    description: 'A type of automation that ',
    href: '/lessons/envelopes/1-intro',
    targets: ['synthQuiz']
  },
  {
    id: 'lfos',
    phase: 3,
    title: 'LFOs',
    description: 'TODO',
    href: '/lessons/lfo/1-intro',
    targets: ['synthQuiz']
  },
  {
    id: 'synthQuiz',
    phase: 4,
    title: 'Synth Match',
    description: 'TODO',
    href: '/lessons/synthQuiz',
    targets: []
  }
];
