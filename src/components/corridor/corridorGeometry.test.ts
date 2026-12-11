import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { panelTexture, type PanelArt } from './corridorGeometry';

interface MockContext2D {
  fillStyle: string | CanvasGradient;
  strokeStyle: string | CanvasGradient;
  lineWidth: number;
  font: string;
  textAlign: CanvasTextAlign;
  textBaseline: CanvasTextBaseline;
  createLinearGradient: ReturnType<typeof vi.fn>;
  fillRect: ReturnType<typeof vi.fn>;
  strokeRect: ReturnType<typeof vi.fn>;
  fillText: ReturnType<typeof vi.fn>;
  measureText: ReturnType<typeof vi.fn>;
}

const createMockContext = (): MockContext2D => ({
  fillStyle: '',
  strokeStyle: '',
  lineWidth: 1,
  font: '',
  textAlign: 'left',
  textBaseline: 'top',
  createLinearGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
  fillRect: vi.fn(),
  strokeRect: vi.fn(),
  fillText: vi.fn(),
  measureText: vi.fn((text: string) => ({ width: text.length * 12 })),
});

const deferred = () => {
  let resolve!: () => void;
  const promise = new Promise<void>((res) => {
    resolve = res;
  });
  return { promise, resolve };
};

const flushMicrotasks = async () => {
  await Promise.resolve();
  await Promise.resolve();
};

const NOTE_ART: PanelArt = {
  label: 'Architecture & Code',
  kind: 'note',
  aspect: 16 / 10,
  palette: ['#ff6600', '#0066ff'],
  eyebrow: 'Profile',
  body: 'Designing spatial interfaces.',
};

const IMAGE_ART: PanelArt = {
  label: 'Cover',
  kind: 'image',
  aspect: 16 / 10,
  palette: ['#111111', '#333333'],
};

describe('panelTexture', () => {
  let context: MockContext2D;
  let originalFontsDescriptor: PropertyDescriptor | undefined;

  const setDocumentFonts = (value: { status: FontFaceSetLoadStatus; ready: Promise<unknown> } | undefined) => {
    Object.defineProperty(document, 'fonts', {
      configurable: true,
      writable: true,
      value,
    });
  };

  beforeEach(() => {
    context = createMockContext();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as unknown as CanvasRenderingContext2D);
    originalFontsDescriptor = Object.getOwnPropertyDescriptor(document, 'fonts');
  });

  afterEach(() => {
    vi.restoreAllMocks();
    if (originalFontsDescriptor) {
      Object.defineProperty(document, 'fonts', originalFontsDescriptor);
    } else {
      delete (document as unknown as { fonts?: unknown }).fonts;
    }
  });

  it('draws once and falls back cleanly when document.fonts is unavailable', async () => {
    setDocumentFonts(undefined);
    const texture = panelTexture(NOTE_ART);
    await flushMicrotasks();

    expect(context.fillRect).toHaveBeenCalledTimes(1);
    texture.dispose();
  });

  it('skips scheduling a font redraw when fonts are already loaded', async () => {
    const ready = Promise.resolve();
    setDocumentFonts({ status: 'loaded', ready });

    const texture = panelTexture(NOTE_ART);
    await flushMicrotasks();

    expect(context.fillRect).toHaveBeenCalledTimes(1);
    texture.dispose();
  });

  it('redraws once when fonts finish loading for non-image panels', async () => {
    const fontsReady = deferred();
    setDocumentFonts({ status: 'loading', ready: fontsReady.promise });

    const texture = panelTexture(NOTE_ART);
    expect(context.fillRect).toHaveBeenCalledTimes(1);

    fontsReady.resolve();
    await flushMicrotasks();

    expect(context.fillRect).toHaveBeenCalledTimes(2);
    texture.dispose();
  });

  it('skips the font redraw if the texture is disposed before fonts resolve', async () => {
    const fontsReady = deferred();
    setDocumentFonts({ status: 'loading', ready: fontsReady.promise });

    const texture = panelTexture(NOTE_ART);
    expect(context.fillRect).toHaveBeenCalledTimes(1);

    texture.dispose();
    fontsReady.resolve();
    await flushMicrotasks();

    expect(context.fillRect).toHaveBeenCalledTimes(1);
  });

  it('never schedules a font redraw for image placeholder panels', async () => {
    const fontsReady = deferred();
    setDocumentFonts({ status: 'loading', ready: fontsReady.promise });

    const texture = panelTexture(IMAGE_ART);
    expect(context.fillRect).toHaveBeenCalledTimes(1);

    fontsReady.resolve();
    await flushMicrotasks();

    expect(context.fillRect).toHaveBeenCalledTimes(1);
    texture.dispose();
  });
});
