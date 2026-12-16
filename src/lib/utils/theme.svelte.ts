import { browser } from '$app/environment';

export const COLOR_THEMES = [
    { id: 'default', label: 'default' },
    { id: '808', label: '808' },
    //{ id: 'minimoog', label: 'MiniD' },
    { id: 'juno-106', label: 'juno' },
    //{ id: 'tb-303', label: '909' },
    //{ id: 'vcs3', label: 'VCS 3' },
    //{ id: 'microwave', label: 'microwave' },
    //{ id: 'nord', label: 'Nordic' },
    //{ id: 'grandmother', label: 'Grandma' },
    //{ id: 'ms-20', label: 'MS-20' },
    //{ id: 'elektron', label: 'Electron' },
    //{ id: 'ppg-wave', label: 'Wave' },
    { id: 'microfreak', label: 'freak' },
    { id: 'op-1', label: 'op' }
] as const;
export type ColorThemeId = (typeof COLOR_THEMES)[number]['id'];

const DEFAULT_COLOR_THEME: ColorThemeId = 'default';
const VALID_COLOR_THEMES = new Set<string>(COLOR_THEMES.map((t) => t.id));
const UNLOCK_STORAGE_KEY = 'theme-selector-unlocked';
const UNLOCK_TAP_COUNT = 4;
const UNLOCK_WINDOW_MS = 1500;

export interface ThemeColors {
    surface: string;
    grid: string;
    primary: string;
    secondary: string;
    textPrimary: string;
    textSecondary: string;
    signalActual: string;
    signalAliased: string;
    passband: string;
    stopband: string;
    transitionband: string;
}

const DEFAULT_COLORS: ThemeColors = {
    surface: '#1e293b',
    grid: '#475569',
    primary: '#2ec4a6',
    secondary: '#df6b3b',
    textPrimary: '#f1f5f9',
    textSecondary: '#94a3b8',
    signalActual: '#df6b3b',
    signalAliased: '#d07eb0',
    passband: 'rgba(74, 222, 128, 0.8)',
    stopband: 'rgba(248, 113, 113, 0.8)',
    transitionband: 'rgba(251, 191, 36, 0.8)',
};

function readCssVar(style: CSSStyleDeclaration, name: string): string {
    return style.getPropertyValue(name).trim();
}

function readThemeColors(): ThemeColors {
    if (!browser) return DEFAULT_COLORS;

    const style = getComputedStyle(document.documentElement);
    const primary = readCssVar(style, '--color-primary') || DEFAULT_COLORS.primary;
    const signalActual = readCssVar(style, '--color-signal-actual') || primary;

    return {
        surface: readCssVar(style, '--color-surface') || DEFAULT_COLORS.surface,
        grid: readCssVar(style, '--color-grid') || readCssVar(style, '--color-border') || DEFAULT_COLORS.grid,
        primary,
        secondary: readCssVar(style, '--color-secondary') || signalActual,
        textPrimary: readCssVar(style, '--color-text-primary') || DEFAULT_COLORS.textPrimary,
        textSecondary: readCssVar(style, '--color-text-secondary') || DEFAULT_COLORS.textSecondary,
        signalActual,
        signalAliased: readCssVar(style, '--color-signal-aliased') || DEFAULT_COLORS.signalAliased,
        passband: readCssVar(style, '--color-passband') || DEFAULT_COLORS.passband,
        stopband: readCssVar(style, '--color-stopband') || DEFAULT_COLORS.stopband,
        transitionband: readCssVar(style, '--color-transitionband') || DEFAULT_COLORS.transitionband,
    };
}

class ThemeState {
    darkMode = $state(true);
    colorTheme = $state<ColorThemeId>(DEFAULT_COLOR_THEME);
    selectorUnlocked = $state(false);
    colors = $state.raw<ThemeColors>(DEFAULT_COLORS);
    private initialized = false;
    private toggleTimestamps: number[] = [];

    init(): void {
        if (!browser || this.initialized) return;
        this.initialized = true;

        try {
            this.selectorUnlocked = localStorage.getItem(UNLOCK_STORAGE_KEY) === '1';
        } catch {
            this.selectorUnlocked = false;
        }

        let candidate: string | undefined;
        if (this.selectorUnlocked) {
            candidate = document.documentElement.dataset.theme;
            if (!candidate) {
                try {
                    candidate = localStorage.getItem('color-theme') ?? undefined;
                } catch {
                    // Ignore storage restrictions
                }
            }
        }
        this.colorTheme =
            candidate && VALID_COLOR_THEMES.has(candidate)
                ? (candidate as ColorThemeId)
                : DEFAULT_COLOR_THEME;
        document.documentElement.dataset.theme = this.colorTheme;

        this.darkMode = document.documentElement.classList.contains('dark');
        this.colors = readThemeColors();
    }

    setColorTheme(themeId: ColorThemeId): void {
        if (!VALID_COLOR_THEMES.has(themeId)) return;
        this.colorTheme = themeId;
        if (!browser) return;

        document.documentElement.dataset.theme = themeId;
        this.colors = readThemeColors();
        try {
            localStorage.setItem('color-theme', themeId);
        } catch {
            // Ignore storage restrictions
        }
    }

    toggle(): void {
        this.setDarkMode(!this.darkMode);
        if (!browser || this.selectorUnlocked) return;

        const now = Date.now();
        this.toggleTimestamps = this.toggleTimestamps.filter((t) => now - t <= UNLOCK_WINDOW_MS);
        this.toggleTimestamps.push(now);
        if (this.toggleTimestamps.length >= UNLOCK_TAP_COUNT) {
            this.toggleTimestamps = [];
            this.selectorUnlocked = true;
            try {
                localStorage.setItem(UNLOCK_STORAGE_KEY, '1');
            } catch {
                // Ignore storage restrictions
            }
        }
    }

    setDarkMode(dark: boolean): void {
        this.darkMode = dark;
        if (!browser) return;

        document.documentElement.classList.toggle('dark', dark);
        this.colors = readThemeColors();
        try {
            localStorage.setItem('theme', dark ? 'dark' : 'light');
        } catch {
            // Ignore storage restrictions
        }
    }
}

export const themeState = new ThemeState();
