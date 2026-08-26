// Global audio manager for persisting music across page navigation
// Audio files are lazy-loaded only when music is started to reduce initial bundle size

// LocalStorage keys for persistence
const MUSIC_PREF_KEY = "gitlab-wrapped-music-enabled";
const MUSIC_TRACK_KEY = "gitlab-wrapped-current-track";
const MUSIC_TIME_KEY = "gitlab-wrapped-track-time";

// Lazy-loaded music tracks - only loaded when needed
let musicTracks: string[] | null = null;

async function loadMusicTracks(): Promise<string[]> {
    if (musicTracks) return musicTracks;

    // Dynamic imports - only load audio files when music is actually started
    const [arcadeBeat, loveMyConsole, soHappy, returnOf8bit] = await Promise.all([
        import("../assets/8bit/arcade-beat-323176.mp3").then((m) => m.default),
        import("../assets/8bit/i-love-my-8-bit-game-console-301272.mp3").then((m) => m.default),
        import("../assets/8bit/so-happy-with-my-8-bit-game-301275.mp3").then((m) => m.default),
        import("../assets/8bit/the-return-of-the-8-bit-era-301292.mp3").then((m) => m.default),
    ]);

    // Convert absolute URLs to relative paths for astro-relative-links compatibility
    musicTracks = [arcadeBeat, loveMyConsole, soHappy, returnOf8bit].map((url) => {
        const filename = url.split("/").pop();
        return `./_astro/${filename}`;
    });

    return musicTracks;
}

// Singleton audio manager
class AudioManager {
    private static instance: AudioManager;
    private audioElement: HTMLAudioElement | null = null;
    private currentTrackIndex = 0;
    private _isPlaying = false;
    private saveInterval: ReturnType<typeof setInterval> | null = null;

    private constructor() {
        // Private constructor for singleton
    }

    static getInstance(): AudioManager {
        if (!AudioManager.instance) {
            AudioManager.instance = new AudioManager();
        }
        return AudioManager.instance;
    }

    get isPlaying(): boolean {
        return this._isPlaying;
    }

    loadPreference(): boolean | null {
        try {
            const pref = localStorage.getItem(MUSIC_PREF_KEY);
            return pref !== null ? pref === "true" : null;
        } catch {
            return null;
        }
    }

    savePreference(enabled: boolean): void {
        try {
            localStorage.setItem(MUSIC_PREF_KEY, String(enabled));
        } catch {
            // localStorage not available
        }
    }

    private saveState(): void {
        try {
            localStorage.setItem(MUSIC_TRACK_KEY, String(this.currentTrackIndex));
            if (this.audioElement) {
                localStorage.setItem(MUSIC_TIME_KEY, String(this.audioElement.currentTime));
            }
        } catch {
            // localStorage not available
        }
    }

    private loadState(): { trackIndex: number; time: number } | null {
        try {
            const trackIndex = localStorage.getItem(MUSIC_TRACK_KEY);
            const time = localStorage.getItem(MUSIC_TIME_KEY);
            if (trackIndex !== null) {
                return {
                    trackIndex: parseInt(trackIndex, 10),
                    time: time ? parseFloat(time) : 0,
                };
            }
        } catch {
            // localStorage not available
        }
        return null;
    }

    async start(resume = true): Promise<void> {
        if (this.audioElement && this._isPlaying) return;

        // If we already have an audio element but it's paused, just resume
        if (this.audioElement && !this._isPlaying) {
            this.audioElement.play();
            this._isPlaying = true;
            this.savePreference(true);
            this.startSaveInterval();
            return;
        }

        // Lazy load audio files only when music is first started
        const tracks = await loadMusicTracks();

        // Load saved state or pick random track
        const savedState = resume ? this.loadState() : null;
        if (savedState) {
            this.currentTrackIndex = savedState.trackIndex;
        } else {
            this.currentTrackIndex = Math.floor(Math.random() * tracks.length);
        }

        this.audioElement = new Audio(tracks[this.currentTrackIndex]);
        this.audioElement.volume = 0.3;
        this.audioElement.loop = false;

        // Resume from saved time if available
        if (savedState && savedState.time > 0) {
            this.audioElement.currentTime = savedState.time;
        }

        // When track ends, play the next one
        this.audioElement.addEventListener("ended", () => {
            this.currentTrackIndex = (this.currentTrackIndex + 1) % tracks.length;
            if (this.audioElement) {
                this.audioElement.src = tracks[this.currentTrackIndex];
                this.audioElement.play();
            }
            this.saveState();
        });

        this.audioElement.play();
        this._isPlaying = true;
        this.savePreference(true);
        this.startSaveInterval();
    }

    private startSaveInterval(): void {
        if (this.saveInterval) return;
        // Save state every 3 seconds
        this.saveInterval = setInterval(() => {
            if (this._isPlaying) {
                this.saveState();
            }
        }, 3000);
    }

    private stopSaveInterval(): void {
        if (this.saveInterval) {
            clearInterval(this.saveInterval);
            this.saveInterval = null;
        }
    }

    stop(): void {
        this.saveState();
        if (this.audioElement) {
            this.audioElement.pause();
            this.audioElement.currentTime = 0;
        }
        this._isPlaying = false;
        this.savePreference(false);
        this.stopSaveInterval();
    }

    pause(): void {
        this.saveState();
        if (this.audioElement) {
            this.audioElement.pause();
        }
        this._isPlaying = false;
        this.stopSaveInterval();
    }

    async toggle(): Promise<boolean> {
        if (this._isPlaying) {
            this.stop();
            return false;
        } else {
            await this.start();
            return true;
        }
    }
}

// Export singleton instance
export const audioManager = AudioManager.getInstance();
