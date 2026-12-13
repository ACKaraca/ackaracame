import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMenuStrip, type MenuItem } from './corridorMenu';

interface MockContext2D {
  fillStyle: string;
  font: string;
  textBaseline: CanvasTextBaseline;
  clearRect: ReturnType<typeof vi.fn>;
  fillRect: ReturnType<typeof vi.fn>;
  fillText: ReturnType<typeof vi.fn>;
  measureText: ReturnType<typeof vi.fn>;
}

const createMockContext = (): MockContext2D => ({
  fillStyle: '',
  font: '',
  textBaseline: 'middle',
  clearRect: vi.fn(),
  fillRect: vi.fn(),
  fillText: vi.fn(),
  measureText: vi.fn((text: string) => ({ width: text.length * 16 })),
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

const ITEMS: MenuItem[] = [
  { label: 'Work', href: '/work' },
  { label: 'About', href: '/about' },
  { label: 'Contact', href: '/contact' },
];

describe('createMenuStrip', () => {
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
    const strip = createMenuStrip(ITEMS, 'top-left', true);
    await flushMicrotasks();

    expect(context.clearRect).toHaveBeenCalledTimes(1);
    strip.dispose();
  });

  it('skips scheduling a font redraw when fonts are already loaded', async () => {
    setDocumentFonts({ status: 'loaded', ready: Promise.resolve() });
    const strip = createMenuStrip(ITEMS, 'top-left', true);
    await flushMicrotasks();

    expect(context.clearRect).toHaveBeenCalledTimes(1);
    strip.dispose();
  });

  it('redraws once when fonts finish loading', async () => {
    const fontsReady = deferred();
    setDocumentFonts({ status: 'loading', ready: fontsReady.promise });

    const strip = createMenuStrip(ITEMS, 'bottom-right', false);
    expect(context.clearRect).toHaveBeenCalledTimes(1);

    fontsReady.resolve();
    await flushMicrotasks();

    expect(context.clearRect).toHaveBeenCalledTimes(2);
    strip.dispose();
  });

  it('skips font redraws and subsequent draw calls after disposal', async () => {
    const fontsReady = deferred();
    setDocumentFonts({ status: 'loading', ready: fontsReady.promise });

    const strip = createMenuStrip(ITEMS, 'top-left', true);
    expect(context.clearRect).toHaveBeenCalledTimes(1);

    strip.dispose();
    fontsReady.resolve();
    await flushMicrotasks();
    strip.setHover(0);
    strip.setTheme(false);

    expect(context.clearRect).toHaveBeenCalledTimes(1);
  });
});
