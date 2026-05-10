/**
 * TTSProvider — text-to-speech for the read-aloud feature on kids.swistory.com.
 *
 * Phase 3 only. Interface placeholder so Phase 1 and Phase 2 builds can
 * pre-compile against the type without dragging in a runtime dependency.
 *
 * DO NOT implement until the kids-app quadruple gate is signed
 * (see `apps/kids/README.md`).
 */
export interface TTSOptions {
  voice: string;
  speed?: number;
  pitch?: number;
  language?: string;
}

export interface TTSResult {
  audioUrl: string;       // R2 URL after upload
  durationMs: number;
  costUsd: number;
}

export interface TTSProvider {
  synthesize(text: string, options: TTSOptions): Promise<TTSResult>;
}
