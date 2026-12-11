import type { CheckResult, Kind, OwnerData, PublicLearning, SpeechFeedback } from '../../domain/learning';

export interface PhotoCheckInput {
  unitTitle: string;
  code: string;
  prompt: string;
  answer: string;
  images: { mediaType: string; data: string }[];
}

export interface OwnerBackend {
  load: () => Promise<OwnerData>;
  save: (kind: Kind, docs: readonly { id: string }[]) => Promise<void>;
  checkPhotos: (input: PhotoCheckInput) => Promise<CheckResult>;
  speechFeedback: (input: { task: string; audioBase64: string }) => Promise<SpeechFeedback>;
  /** Base64 WAV. */
  synthesize: (text: string) => Promise<string>;
}

/**
 * In development the page runs on a browser-local store with no sign-in, so both faces can be
 * opened without production credentials. The dev module is dropped from production builds.
 */
export const LOCAL_DEV = import.meta.env.DEV && import.meta.env.VITE_LEARNING_BACKEND !== 'firebase';

export const loadPublicLearning = async (): Promise<PublicLearning | null> => (
  // import.meta.env.DEV is spelled out so production builds drop the dev module.
  import.meta.env.DEV && LOCAL_DEV ? (await import('./dev')).loadPublic() : (await import('./firebase')).loadPublic()
);
