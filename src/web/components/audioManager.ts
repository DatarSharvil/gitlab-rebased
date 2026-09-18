const MUSIC_PREF_KEY = 'gitlab-rebased-music-enabled';
const MUSIC_TRACK_KEY = 'gitlab-rebased-current-track';
const MUSIC_TIME_KEY = 'gitlab-rebased-track-time';

const VOLUME = 0.3;

export interface HeldPlayback {
  readonly trackIndex: number;
  readonly time: number;
}

/** The spellings `saveState` writes, which is the whole of what a held position may be. */
const AN_INDEX = /^\d+$/;
const A_SECOND = /^\d+(?:\.\d+)?$/;

// `localStorage` is the reader's own, so it answers with whatever anything on the origin put there.
export const heldPlayback = (trackIndex: string | null, time: string | null, tracks: number): HeldPlayback | null => {
  if (trackIndex === null || !AN_INDEX.test(trackIndex)) return null;

  const held = Number(trackIndex);
  const at = time !== null && A_SECOND.test(time) ? Number(time) : 0;

  if (held >= tracks) return null;
  return { trackIndex: held, time: at };
};

const soundtrack = (): HTMLAudioElement[] => [...document.querySelectorAll<HTMLAudioElement>('#soundtrack audio')];

class AudioManager {
  private static instance: AudioManager;
  private playing: HTMLAudioElement | null = null;
  private currentTrackIndex = 0;
  private _isPlaying = false;
  private saveInterval: ReturnType<typeof setInterval> | null = null;

  private constructor() {}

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
      return pref !== null ? pref === 'true' : null;
    } catch {
      return null;
    }
  }

  savePreference(enabled: boolean): void {
    try {
      localStorage.setItem(MUSIC_PREF_KEY, String(enabled));
    } catch {}
  }

  private saveState(): void {
    try {
      localStorage.setItem(MUSIC_TRACK_KEY, String(this.currentTrackIndex));
      if (this.playing) {
        localStorage.setItem(MUSIC_TIME_KEY, String(this.playing.currentTime));
      }
    } catch {}
  }

  private loadState(tracks: number): HeldPlayback | null {
    try {
      return heldPlayback(localStorage.getItem(MUSIC_TRACK_KEY), localStorage.getItem(MUSIC_TIME_KEY), tracks);
    } catch {
      return null;
    }
  }

  async start(resume = true): Promise<void> {
    if (this._isPlaying) return;

    const tracks = soundtrack();

    if (tracks.length === 0) return;

    if (this.playing === null) {
      const held = resume ? this.loadState(tracks.length) : null;

      for (const track of tracks) {
        track.volume = VOLUME;
        track.loop = false;
        track.addEventListener('ended', () => void this.playNext(tracks));
      }

      this.currentTrackIndex = held?.trackIndex ?? Math.floor(Math.random() * tracks.length);
      this.playing = tracks[this.currentTrackIndex];
      if (held !== null && held.time > 0) this.playing.currentTime = held.time;
    }

    await this.playCurrent();
  }

  private async playNext(tracks: HTMLAudioElement[]): Promise<void> {
    this.currentTrackIndex = (this.currentTrackIndex + 1) % tracks.length;
    this.playing = tracks[this.currentTrackIndex];
    this.saveState();
    await this.playCurrent();
  }

  /** Playing is a request a browser can refuse, over an autoplay policy or a track it cannot decode. */
  private async playCurrent(): Promise<void> {
    if (this.playing === null) return;

    try {
      await this.playing.play();
    } catch {
      this._isPlaying = false;
      this.stopSaveInterval();
      return;
    }

    this._isPlaying = true;
    this.savePreference(true);
    this.startSaveInterval();
  }

  private startSaveInterval(): void {
    if (this.saveInterval) return;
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
    if (this.playing) {
      this.playing.pause();
      this.playing.currentTime = 0;
    }
    this._isPlaying = false;
    this.savePreference(false);
    this.stopSaveInterval();
  }

  pause(): void {
    this.saveState();
    if (this.playing) {
      this.playing.pause();
    }
    this._isPlaying = false;
    this.stopSaveInterval();
  }

  async toggle(): Promise<boolean> {
    if (this._isPlaying) {
      this.stop();
      return false;
    }
    await this.start();
    return this._isPlaying;
  }
}

export const audioManager = AudioManager.getInstance();
