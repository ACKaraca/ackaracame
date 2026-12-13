import type * as ThreeModule from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const renderSpy = vi.fn();
const composerDisposeSpy = vi.fn();
const rendererDisposeSpy = vi.fn();
const textureLoadCallbacks: Array<(texture: ThreeModule.Texture) => void> = [];

vi.mock('three', async () => {
  const actual = await vi.importActual<typeof ThreeModule>('three');
  class MockWebGLRenderer {
    domElement = document.createElement('canvas');
    outputColorSpace = actual.SRGBColorSpace;
    setPixelRatio = vi.fn();
    setSize = vi.fn();
    dispose = rendererDisposeSpy;
  }
  class MockTextureLoader {
    load = vi.fn((_url: string, onLoad?: (texture: ThreeModule.Texture) => void) => {
      if (onLoad) textureLoadCallbacks.push(onLoad);
    });
  }
  return {
    ...actual,
    WebGLRenderer: MockWebGLRenderer,
    TextureLoader: MockTextureLoader,
  };
});

vi.mock('three/examples/jsm/postprocessing/EffectComposer.js', () => ({
  EffectComposer: class MockEffectComposer {
    addPass = vi.fn();
    setSize = vi.fn();
    render = renderSpy;
    dispose = composerDisposeSpy;
  },
}));

vi.mock('three/examples/jsm/postprocessing/RenderPass.js', () => ({
  RenderPass: class MockRenderPass {},
}));

vi.mock('three/examples/jsm/postprocessing/OutputPass.js', () => ({
  OutputPass: class MockOutputPass {},
}));

vi.mock('three/examples/jsm/postprocessing/UnrealBloomPass.js', async () => {
  const { Vector2 } = await vi.importActual<typeof ThreeModule>('three');
  return {
    UnrealBloomPass: class MockUnrealBloomPass {
      enabled = true;
      resolution = new Vector2(1, 1);
    },
  };
});

import * as THREE from 'three';
import { createCorridorScene, type CorridorSceneItem } from './CorridorScene';

const SAMPLE_ITEMS: CorridorSceneItem[] = [
  { label: 'Profile', kind: 'note', aspect: 16 / 10, palette: ['#ffffff', '#888888'], eyebrow: 'Bio', body: 'Hello' },
  { label: 'Work', kind: 'page', aspect: 16 / 10, palette: ['#ffffff', '#444444'], placement: 'overhead' },
  { label: 'Project A', kind: 'image', image: '/project-a.webp', aspect: 16 / 10, palette: ['#dddddd', '#222222'], door: true },
];

describe('CorridorScene demand-driven lifecycle', () => {
  let now = 1000;
  let nextFrameId = 1;
  let pendingFrames: Map<number, FrameRequestCallback>;
  let resizeCallback: ResizeObserverCallback | null = null;
  let hidden = false;
  const activeScenes: Array<{ dispose: () => void }> = [];

  const setDocumentHidden = (value: boolean) => {
    hidden = value;
    document.dispatchEvent(new Event('visibilitychange'));
  };

  const stepFrame = (stepMs = 16) => {
    const entries = [...pendingFrames.entries()];
    pendingFrames.clear();
    now += stepMs;
    for (const [, callback] of entries) callback(now);
    return entries.length;
  };

  const runUntilIdle = (maxFrames = 600, stepMs = 16) => {
    let executed = 0;
    while (pendingFrames.size > 0 && executed < maxFrames) {
      executed += stepFrame(stepMs);
    }
    return executed;
  };

  const createTestScene = () => {
    const container = document.createElement('div');
    const pill = document.createElement('div');
    document.body.append(container, pill);

    const getBoundingClientRect = vi.fn(() => ({
      left: 0, top: 0, right: 1280, bottom: 720, width: 1280, height: 720, x: 0, y: 0, toJSON: () => ({}),
    }));
    container.getBoundingClientRect = getBoundingClientRect;

    const clientWidthSpy = vi.fn(() => 1280);
    const clientHeightSpy = vi.fn(() => 720);
    Object.defineProperty(container, 'clientWidth', { configurable: true, get: clientWidthSpy });
    Object.defineProperty(container, 'clientHeight', { configurable: true, get: clientHeightSpy });

    const scene = createCorridorScene({
      container,
      pill,
      items: SAMPLE_ITEMS,
      dark: true,
      reducedMotion: false,
      onHover: vi.fn(),
      onSelect: vi.fn(),
      onActivate: vi.fn(),
      onDismiss: vi.fn(),
      headerMenu: [{ label: 'Work', href: '/work' }],
      footerMenu: [{ label: 'Privacy', href: '/privacy' }],
      onMenu: vi.fn(),
    });

    activeScenes.push(scene);
    return { scene, container, pill, getBoundingClientRect, clientWidthSpy, clientHeightSpy };
  };

  beforeEach(() => {
    now = 1000;
    nextFrameId = 1;
    pendingFrames = new Map();
    resizeCallback = null;
    hidden = false;
    renderSpy.mockClear();
    composerDisposeSpy.mockClear();
    rendererDisposeSpy.mockClear();
    textureLoadCallbacks.length = 0;

    vi.spyOn(performance, 'now').mockImplementation(() => now);
    vi.stubGlobal('requestAnimationFrame', vi.fn((callback: FrameRequestCallback) => {
      const id = nextFrameId++;
      pendingFrames.set(id, callback);
      return id;
    }));
    vi.stubGlobal('cancelAnimationFrame', vi.fn((id: number) => {
      pendingFrames.delete(id);
    }));
    vi.stubGlobal('ResizeObserver', class MockResizeObserver {
      constructor(callback: ResizeObserverCallback) {
        resizeCallback = callback;
      }
      observe = vi.fn();
      disconnect = vi.fn();
      unobserve = vi.fn();
    });
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
  });

  afterEach(() => {
    while (activeScenes.length > 0) activeScenes.pop()?.dispose();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
  });

  it('sleeps automatically once initial motion converges and avoids DOM layout reads in tick', () => {
    const { scene, getBoundingClientRect, clientWidthSpy, clientHeightSpy } = createTestScene();
    expect(pendingFrames.size).toBe(1);

    // Clear counts from initial resize() so we only count reads performed inside tick().
    getBoundingClientRect.mockClear();
    clientWidthSpy.mockClear();
    clientHeightSpy.mockClear();

    const framesToSettle = runUntilIdle(400);
    expect(framesToSettle).toBeGreaterThan(0);
    expect(framesToSettle).toBeLessThan(400);
    expect(pendingFrames.size).toBe(0);

    expect(getBoundingClientRect).not.toHaveBeenCalled();
    expect(clientWidthSpy).not.toHaveBeenCalled();
    expect(clientHeightSpy).not.toHaveBeenCalled();

    const rendersAtRest = renderSpy.mock.calls.length;
    expect(stepFrame()).toBe(0);
    expect(renderSpy.mock.calls.length).toBe(rendersAtRest);

    scene.dispose();
  });

  it('wakes on scene mutations, pointer events, and resize, then sleeps again', () => {
    const { scene, container } = createTestScene();
    runUntilIdle();
    expect(pendingFrames.size).toBe(0);

    scene.setProgress(0.35);
    expect(pendingFrames.size).toBe(1);
    expect(runUntilIdle()).toBeLessThan(600);
    expect(pendingFrames.size).toBe(0);

    scene.look(1);
    expect(pendingFrames.size).toBe(1);
    expect(runUntilIdle()).toBeLessThan(600);
    expect(pendingFrames.size).toBe(0);

    scene.focus(0);
    expect(pendingFrames.size).toBe(1);
    expect(runUntilIdle()).toBeLessThan(600);
    expect(pendingFrames.size).toBe(0);

    scene.focus(null);
    expect(pendingFrames.size).toBe(1);
    expect(runUntilIdle()).toBeLessThan(600);
    expect(pendingFrames.size).toBe(0);

    const rendersBeforeTheme = renderSpy.mock.calls.length;
    scene.setTheme(false);
    expect(pendingFrames.size).toBe(1);
    expect(runUntilIdle(10)).toBe(1);
    expect(renderSpy.mock.calls.length).toBe(rendersBeforeTheme + 1);
    expect(pendingFrames.size).toBe(0);

    container.dispatchEvent(new MouseEvent('pointermove', { clientX: 640, clientY: 360 }));
    expect(pendingFrames.size).toBe(1);
    expect(runUntilIdle()).toBeLessThan(600);
    expect(pendingFrames.size).toBe(0);

    container.dispatchEvent(new MouseEvent('pointerleave'));
    expect(pendingFrames.size).toBe(1);
    expect(runUntilIdle()).toBeLessThan(600);
    expect(pendingFrames.size).toBe(0);

    resizeCallback?.([], {} as ResizeObserver);
    expect(pendingFrames.size).toBe(1);
    expect(runUntilIdle(10)).toBe(1);
    expect(pendingFrames.size).toBe(0);

    // Async texture load finishing after sleep wakes the scene for a redraw frame.
    const rendersBeforeTexture = renderSpy.mock.calls.length;
    expect(textureLoadCallbacks.length).toBeGreaterThan(0);
    textureLoadCallbacks[0]?.(new THREE.Texture());
    expect(pendingFrames.size).toBe(1);
    expect(runUntilIdle(10)).toBe(1);
    expect(renderSpy.mock.calls.length).toBe(rendersBeforeTexture + 1);
    expect(pendingFrames.size).toBe(0);

    scene.dispose();
  });

  it('pauses and resumes cleanly on document visibilitychange', () => {
    const { scene } = createTestScene();
    expect(pendingFrames.size).toBe(1);

    setDocumentHidden(true);
    expect(pendingFrames.size).toBe(0);

    // Mutations while hidden must not schedule rAF frames.
    scene.setProgress(0.5);
    expect(pendingFrames.size).toBe(0);

    // Returning to visible wakes the loop with a fresh timestamp.
    now += 10_000;
    setDocumentHidden(false);
    expect(pendingFrames.size).toBe(1);
    stepFrame(16);
    expect(renderSpy).toHaveBeenLastCalledWith(0.016);

    scene.dispose();
  });

  it('honors setPaused(true/false) and resets delta after a long pause', () => {
    const { scene } = createTestScene();
    expect(pendingFrames.size).toBe(1);

    scene.setPaused(true);
    expect(pendingFrames.size).toBe(0);

    scene.setProgress(0.4);
    expect(pendingFrames.size).toBe(0);

    now += 60_000;
    scene.setPaused(false);
    expect(pendingFrames.size).toBe(1);
    stepFrame(16);
    expect(renderSpy).toHaveBeenLastCalledWith(0.016);

    scene.dispose();
    // Visibility changes after dispose must not wake the loop.
    setDocumentHidden(true);
    setDocumentHidden(false);
    expect(pendingFrames.size).toBe(0);
  });
});
