import { getContext, setContext } from "svelte";
import { browser, dev } from "$app/environment";

const DEV_MODE_CONTEXT_KEY = Symbol("devMode");
const STORAGE_KEY = "synth-school:dev-unlock";

export interface DevModeController {
    readonly unlocked: boolean;
    syncFromSearchParams(searchParams: URLSearchParams): void;
    setUnlocked(value: boolean): void;
    toggle(): void;
}

function readExplicitDevParam(searchParams: URLSearchParams): boolean | undefined {
    if (!searchParams.has("dev")) return undefined;
    const raw = searchParams.get("dev")?.trim().toLowerCase() ?? "";
    if (raw === "" || raw === "true" || raw === "1") return true;
    if (raw === "false" || raw === "0") return false;
    return undefined;
}

/**
 * Parses the `dev` URL query parameter, falling back to `fallback` (defaults to `dev`) when absent or unrecognized.
 */
export function parseDevParam(searchParams: URLSearchParams, fallback = dev): boolean {
    return readExplicitDevParam(searchParams) ?? fallback;
}

function readStoredUnlock(): boolean | undefined {
    if (!browser) return undefined;
    try {
        const stored = sessionStorage.getItem(STORAGE_KEY);
        if (stored === "true") return true;
        if (stored === "false") return false;
    } catch {
        // Ignore storage restrictions
    }
    return undefined;
}

class DevModeState implements DevModeController {
    unlocked = $state(false);
    private readonly defaultUnlocked: boolean;
    private initializedFromStorage = false;

    constructor(initialSearchParams?: URLSearchParams, defaultUnlocked = dev) {
        this.defaultUnlocked = defaultUnlocked;
        this.unlocked = initialSearchParams
            ? parseDevParam(initialSearchParams, defaultUnlocked)
            : defaultUnlocked;
    }

    syncFromSearchParams(searchParams: URLSearchParams): void {
        const explicit = readExplicitDevParam(searchParams);
        if (explicit !== undefined) {
            this.setUnlocked(explicit);
            this.initializedFromStorage = true;
            return;
        }

        if (browser && !this.initializedFromStorage) {
            this.initializedFromStorage = true;
            this.unlocked = readStoredUnlock() ?? this.defaultUnlocked;
        }
    }

    setUnlocked(value: boolean): void {
        this.unlocked = value;
        if (!browser) return;

        try {
            if (value === this.defaultUnlocked) {
                sessionStorage.removeItem(STORAGE_KEY);
            } else {
                sessionStorage.setItem(STORAGE_KEY, String(value));
            }
        } catch {
            // Ignore storage restrictions
        }
    }

    toggle(): void {
        this.setUnlocked(!this.unlocked);
    }
}

/**
 * Creates and registers per-request dev-mode navigation state in Svelte context.
 */
export function createDevModeContext(
    initialSearchParams?: URLSearchParams,
    defaultUnlocked = dev
): DevModeController {
    const state = new DevModeState(initialSearchParams, defaultUnlocked);
    setContext(DEV_MODE_CONTEXT_KEY, state);
    return state;
}

/**
 * Retrieves the active dev-mode navigation state from Svelte context.
 */
export function getDevMode(): DevModeController {
    const ctx = getContext<DevModeController | undefined>(DEV_MODE_CONTEXT_KEY);
    if (ctx) return ctx;

    return {
        get unlocked() {
            return dev;
        },
        syncFromSearchParams() {},
        setUnlocked() {},
        toggle() {}
    };
}
