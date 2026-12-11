import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import {
  CAMERA_START, DENSE_SPACING, FOG_FAR, HYDRATE_RANGE, SPACING, corridorLayout, easeInOutCubic, flightSeconds,
  isWithinHydrationRange, type CorridorLayout, type Placement, type Surface,
} from './corridorLayout';
import {
  CELL, HALF_HEIGHT, HALF_WIDTH, branchCurve, buildShell, createFrame, frameAt, mainCurve, panelTexture, placement, sharedHaloTexture,
  type Hole, type PanelArt,
} from './corridorGeometry';
import { createMenuStrip, type MenuItem } from './corridorMenu';

export interface CorridorSceneItem extends PanelArt {
  image?: string;
  placement?: Placement;
  /** Main-corridor project panels sit in front of a doorway that opens into their own corridor. */
  door?: boolean;
  /** An extra gallery image hung overhead between items; it opens this item. */
  extra?: { image: string; aspect: number };
  /** Hangs close to neighbouring tight items (a group of related notes). */
  tight?: boolean;
}

export interface CorridorSceneOptions {
  container: HTMLElement;
  pill: HTMLElement;
  items: CorridorSceneItem[];
  dark: boolean;
  reducedMotion: boolean;
  onHover: (index: number | null) => void;
  onSelect: (index: number) => void;
  /** Click on the focused panel itself. */
  onActivate: (index: number) => void;
  /** Click on empty space around a focused panel. */
  onDismiss: () => void;
  /** Links on the bevelled strips that ride along the top-left and bottom-right corners. */
  headerMenu: MenuItem[];
  footerMenu: MenuItem[];
  onMenu: (href: string) => void;
  /** Distance between items in the main corridor. */
  spacing?: number;
}

export interface CorridorScene {
  /** Follow the scroll position (smoothed) in the corridor you are in. */
  setProgress: (progress: number) => void;
  /** Fly along the current corridor to a progress value with an eased, timed flight. */
  flyTo: (progress: number) => void;
  focus: (index: number | null) => void;
  dive: (index: number) => Promise<void>;
  /** Slide a main-corridor panel away and fly into a new corridor behind it. */
  enterBranch: (index: number, items: CorridorSceneItem[]) => Promise<void>;
  /** Walk back out of the side corridor; resolves once the main corridor is active again. */
  exitBranch: () => Promise<void>;
  /** Turn the walking gaze toward a wall (-1 left, 1 right) or back down the corridor (0). */
  look: (side: -1 | 0 | 1) => void;
  setTheme: (dark: boolean) => void;
  /** Suspend or resume the render loop (e.g. while a full-screen overlay covers the stage). */
  setPaused: (paused: boolean) => void;
  setReducedMotion: (reduced: boolean) => void;
  dispose: () => void;
}

const FOV = 62;
const PORTRAIT_HFOV = 64;
const PORTRAIT_MAX_FOV = 92;
// Portrait glance: strongest when a wall panel is this far ahead, fading out over the range.
const GLANCE_LEAD = 7;
const GLANCE_RANGE = 6;
// How far the wall buttons turn the gaze: frames the wall panel at the current stop.
const LOOK_ANGLE = THREE.MathUtils.degToRad(40);
const UP_AXIS = new THREE.Vector3(0, 1, 0);

interface Pose { position: THREE.Vector3; quaternion: THREE.Quaternion }

interface Panel {
  index: number;
  distance: number;
  hydrated: boolean;
  hydrate: () => void;
  mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  halo: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  base: Float32Array;
  width: number;
  height: number;
  home: THREE.Vector3;
  normal: THREE.Vector3;
  up: THREE.Vector3;
  right: THREE.Vector3;
  bend: number;
  appliedBend: number;
  glow: number;
  slide: number;
  slideTarget: number;
}

interface Corridor {
  curve: THREE.Curve<THREE.Vector3>;
  layout: CorridorLayout;
  group: THREE.Group;
  panels: Panel[];
  pickables: THREE.Mesh[];
  doors: Map<number, { group: THREE.Group; start: THREE.Vector3; direction: THREE.Vector3 }>;
  progress: number;
  target: number;
  flight: { from: number; to: number; start: number; duration: number } | null;
  disposed: boolean;
}

const themeColors = (dark: boolean) => ({
  background: new THREE.Color(dark ? '#030303' : '#f3f2ee'),
  wall: new THREE.Color(dark ? '#0d0c0c' : '#ebe9e3'),
  line: new THREE.Color(dark ? '#ffffff' : '#111111'),
  lineOpacity: dark ? 0.82 : 0.5,
});

const lookMatrix = new THREE.Matrix4();
const lookQuaternion = (eye: THREE.Vector3, target: THREE.Vector3, up: THREE.Vector3, out: THREE.Quaternion) =>
  out.setFromRotationMatrix(lookMatrix.lookAt(eye, target, up));

// Panels sit a touch below full brightness so bright screenshots do not blow out under bloom.
const REST_TONE = 0.8;
const HOVER_TONE = 0.93;
const PROGRESS_EPS = 1e-5;
const PARALLAX_EPS_SQ = 1e-6;
const CAM_POS_EPS_SQ = 1e-6;
const CAM_QUAT_EPS = 1e-6;
const STATE_EPS = 0.001;

export const createCorridorScene = (options: CorridorSceneOptions): CorridorScene => {
  const { container, pill } = options;
  let reducedMotion = options.reducedMotion;
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 160);
  let colors = themeColors(options.dark);
  scene.background = colors.background;
  scene.fog = new THREE.Fog(colors.background, 14, FOG_FAR);

  const lineMaterial = new THREE.LineBasicMaterial({ color: colors.line, transparent: true, opacity: colors.lineOpacity });
  // Inward-facing opaque shell: hides the outside from within, and turns see-through when a
  // focused shot sits outside the corridor. The offset keeps it behind the grid lines.
  const wallMaterial = new THREE.MeshBasicMaterial({ color: colors.wall, side: THREE.FrontSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  const loader = new THREE.TextureLoader();
  const disposables = new Set<{ dispose: () => void }>();
  const own = <T extends { dispose: () => void }>(value: T) => { disposables.add(value); return value; };
  let disposed = false;
  let paused = false;
  let previous = performance.now();
  let frameId = 0;
  let lastPick = 0;
  let pickDirty = true;
  let tickRef: ((now: number) => void) | null = null;

  const cancelFrame = () => {
    if (!frameId) return;
    cancelAnimationFrame(frameId);
    frameId = 0;
  };

  const wake = () => {
    if (disposed || paused || document.hidden || frameId || !tickRef) return;
    previous = performance.now();
    frameId = requestAnimationFrame(tickRef);
  };
  let sceneDisposed = false;

  const hydrateNear = (corridor: Corridor, cameraDistance: number) => {
    for (const panel of corridor.panels) {
      if (!panel.hydrated && isWithinHydrationRange(panel.distance, cameraDistance, HYDRATE_RANGE)) {
        panel.hydrate();
      }
    }
  };

  const makePanel = (
    art: PanelArt,
    image: string | undefined,
    surface: Surface,
    distance: number,
    curve: THREE.Curve<THREE.Vector3>,
    index: number,
    isDisposed: () => boolean,
  ) => {
    const onWall = surface === 'left' || surface === 'right';
    const maxWidth = surface === 'end' ? 6.6 : onWall ? 6.4 : 5.6;
    const maxHeight = surface === 'end' ? 4 : onWall ? 4.2 : 3.4;
    const width = Math.min(maxWidth, maxHeight * art.aspect);
    const height = width / art.aspect;
    const place = placement(frameAt(curve, distance), surface, height);
    const geometry = own(new THREE.PlaneGeometry(width, height, 32, 1));
    const material = own(new THREE.MeshBasicMaterial({ map: null, side: THREE.DoubleSide }));
    material.color.setScalar(REST_TONE);
    const mesh = new THREE.Mesh(geometry, material);
    const right = new THREE.Vector3().crossVectors(place.up, place.normal).normalize();
    const rotation = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, place.up, place.normal));
    mesh.position.copy(place.center);
    mesh.quaternion.copy(rotation);
    mesh.userData.index = index;
    const haloMaterial = own(new THREE.MeshBasicMaterial({
      map: sharedHaloTexture(), color: new THREE.Color(art.palette[0] ?? '#ffffff'), transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    const halo = new THREE.Mesh(own(new THREE.PlaneGeometry(width * 1.6 + 1.2, height * 1.6 + 1.2)), haloMaterial);
    halo.quaternion.copy(rotation);
    halo.position.copy(place.center).addScaledVector(place.normal, -0.12);
    const panel: Panel = {
      index, distance, hydrated: false,
      hydrate: () => {
        if (panel.hydrated || isDisposed()) return;
        panel.hydrated = true;
        material.map = own(panelTexture(art, wake));
        material.needsUpdate = true;
        if (image) {
          loader.load(image, (texture) => {
            if (isDisposed()) {
              texture.dispose();
              return;
            }
            texture.colorSpace = THREE.SRGBColorSpace;
            texture.anisotropy = 8;
            if (material.map) {
              material.map.dispose();
              disposables.delete(material.map);
            }
            material.map = own(texture);
            material.needsUpdate = true;
            wake();
          });
        }
      },
      mesh, halo, base: Float32Array.from(geometry.getAttribute('position').array), width, height,
      home: place.center.clone(), normal: place.normal, up: place.up, right, bend: 0, appliedBend: 0, glow: 0, slide: 0, slideTarget: 0,
    };
    return panel;
  };

  const buildCorridor = (curve: THREE.Curve<THREE.Vector3>, layout: CorridorLayout, items: CorridorSceneItem[]): Corridor => {
    const group = new THREE.Group();
    let corridorRef: Corridor | null = null;
    const isDisposed = () => sceneDisposed || Boolean(corridorRef?.disposed);
    const panels = items.map((item, index) => makePanel(item, item.image, layout.surfaces[index]!, layout.itemDistance[index]!, curve, index, isDisposed));
    const extras: Panel[] = [];
    let overhead = 0;
    items.forEach((item, index) => {
      const distance = layout.itemDistance[index]! + layout.spacing / 2;
      if (!item.extra || index >= items.length - 1) return;
      const surface: Surface = overhead++ % 2 === 0 ? 'ceiling' : 'floor';
      extras.push(makePanel({ ...item, kind: 'image', aspect: item.extra.aspect }, item.extra.image, surface, distance, curve, index, isDisposed));
    });

    const holes: Hole[] = [];
    const doorInfo = new Map<number, { start: THREE.Vector3; direction: THREE.Vector3 }>();
    items.forEach((item, index) => {
      const surface = layout.surfaces[index];
      if (!item.door || (surface !== 'left' && surface !== 'right')) return;
      const distance = layout.itemDistance[index]!;
      const half = panels[index]!.width / 2;
      holes.push({ side: surface, from: Math.floor((distance - half) / CELL) * CELL, to: Math.ceil((distance + half) / CELL) * CELL, key: index });
      const frame = frameAt(curve, distance);
      const sign = surface === 'left' ? -1 : 1;
      doorInfo.set(index, { start: frame.point.clone().addScaledVector(frame.right, sign * HALF_WIDTH), direction: frame.right.clone().multiplyScalar(sign) });
    });

    const parts = buildShell(curve, layout.tunnelLength, holes);
    const doors = new Map<number, { group: THREE.Group; start: THREE.Vector3; direction: THREE.Vector3 }>();
    parts.forEach((part, key) => {
      own(part.faces);
      own(part.lines);
      const piece = new THREE.Group();
      piece.add(new THREE.Mesh(part.faces, wallMaterial), new THREE.LineSegments(part.lines, lineMaterial));
      group.add(piece);
      const info = doorInfo.get(key);
      if (info) doors.set(key, { group: piece, ...info });
    });
    const allPanels = [...panels, ...extras];
    allPanels.forEach((panel) => group.add(panel.halo, panel.mesh));
    scene.add(group);
    const corridor: Corridor = {
      curve, layout, group, panels: allPanels, pickables: allPanels.map((panel) => panel.mesh), doors,
      progress: 0, target: 0, flight: null, disposed: false,
    };
    corridorRef = corridor;
    hydrateNear(corridor, CAMERA_START);
    return corridor;
  };

  const placementOf = (items: CorridorSceneItem[]) => (index: number) => items[index]?.placement ?? 'wall';
  const tightOf = (items: CorridorSceneItem[]) => (index: number) => items[index]?.tight ?? false;
  const mainLayout = corridorLayout(options.items.length, placementOf(options.items), options.spacing ?? SPACING, tightOf(options.items));
  const main = buildCorridor(mainCurve(mainLayout.tunnelLength + 16), mainLayout, options.items);
  let branch: { corridor: Corridor; parent: number } | null = null;
  let active = main;

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.28, 0.5, 0.88);
  // A light background sits above any bloom threshold and would wash the whole frame out.
  bloom.enabled = options.dark;
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  const strips = [
    createMenuStrip(options.headerMenu, 'top-left', options.dark, wake),
    createMenuStrip(options.footerMenu, 'bottom-right', options.dark, wake),
  ];
  strips.forEach((strip) => scene.add(strip.mesh));
  let hoveredMenu: { strip: (typeof strips)[number]; index: number; reach: number } | null = null;
  // Curl state per strip; the grace period keeps a curled strip from snapping back as it moves under the pointer.
  const curl = strips.map(() => ({ value: 0, velocity: 0, target: 0, until: 0 }));

  let mode: 'walk' | 'focus' | 'dive' | 'transit' = 'walk';
  let focused: number | null = null;
  let diveTarget: number | null = null;
  let hovered: Panel | null = null;
  let cameraFlight: { from: Pose; start: number; duration: number } | null = null;
  // Holds the camera still while a door opens, before the flight through it starts.
  let holdCamera = false;
  const lookAt = { value: 0, target: 0 };
  const pointer = new THREE.Vector2(0, 0);
  const client = { x: 0, y: 0 };
  const rest = new THREE.Vector2(0, 0);
  const parallax = new THREE.Vector2(0, 0);
  let pointerInside = false;
  const raycaster = new THREE.Raycaster();
  const timers = new Set<number>();
  const later = (ms: number) => new Promise<void>((resolve) => {
    const id = window.setTimeout(() => { timers.delete(id); resolve(); }, ms);
    timers.add(id);
  });

  let viewWidth = 1;
  let viewHeight = 1;
  const bounds = { left: 0, top: 0, width: 1, height: 1 };

  const resize = () => {
    const width = Math.max(1, container.clientWidth || window.innerWidth);
    const height = Math.max(1, container.clientHeight || window.innerHeight);
    viewWidth = width;
    viewHeight = height;
    const rect = container.getBoundingClientRect();
    bounds.left = rect.left;
    bounds.top = rect.top;
    bounds.width = rect.width || width;
    bounds.height = rect.height || height;
    camera.aspect = width / height;
    // Portrait screens keep a usable horizontal view of the walls: widen the vertical FOV, within reason.
    const horizontal = THREE.MathUtils.degToRad(PORTRAIT_HFOV);
    camera.fov = camera.aspect >= 1 ? FOV
      : Math.min(PORTRAIT_MAX_FOV, Math.max(FOV, THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(horizontal / 2) / camera.aspect))));
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    composer.setSize(width, height);
    bloom.resolution.set(width, height);
    pickDirty = true;
    wake();
  };
  resize();
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(container);

  const walkDistance = (corridor: Corridor) => CAMERA_START + corridor.progress * (corridor.layout.cameraEnd - CAMERA_START);

  /**
   * Narrow screens cannot see both walls at once, so the gaze turns toward the wall panel coming
   * up next and swings back to the middle between panels. Weights blend, so the turn is continuous.
   */
  const glance = new THREE.Vector3();
  const glanceOffset = new THREE.Vector3();
  const wallGlance = (corridor: Corridor, distance: number, ahead: THREE.Vector3) => {
    glance.set(0, 0, 0);
    let total = 0;
    const { itemDistance, surfaces } = corridor.layout;
    for (let index = 0; index < itemDistance.length; index += 1) {
      const surface = surfaces[index];
      if (surface !== 'left' && surface !== 'right') continue;
      const weight = THREE.MathUtils.smoothstep(1 - Math.abs(itemDistance[index]! - distance - GLANCE_LEAD) / GLANCE_RANGE, 0, 1);
      if (weight <= 0) continue;
      glanceOffset.subVectors(corridor.panels[index]!.home, ahead);
      glance.addScaledVector(glanceOffset, weight * 0.85);
      total += weight;
    }
    return total > 1 ? glance.divideScalar(total) : glance;
  };

  const walkFrame = createFrame();
  const aheadFrame = createFrame();
  const stripFrame = createFrame();
  const poseScratch: Pose = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion() };
  const turnQuat = new THREE.Quaternion();
  const parallaxEuler = new THREE.Euler();
  const parallaxQuat = new THREE.Quaternion();
  const focusShift = new THREE.Vector3();
  const focusTarget = new THREE.Vector3();

  const walkPose = (corridor: Corridor): Pose => {
    const distance = walkDistance(corridor);
    const frame = frameAt(corridor.curve, distance, walkFrame);
    const ahead = frameAt(corridor.curve, distance + 6, aheadFrame).point;
    // A deliberate look at a wall replaces the automatic glance.
    if (camera.aspect < 1) ahead.addScaledVector(wallGlance(corridor, distance, ahead), 1 - Math.abs(lookAt.value));
    poseScratch.position.copy(frame.point);
    lookQuaternion(frame.point, ahead, frame.up, poseScratch.quaternion);
    if (lookAt.value !== 0) poseScratch.quaternion.multiply(turnQuat.setFromAxisAngle(UP_AXIS, -lookAt.value * LOOK_ANGLE));
    if (!reducedMotion) {
      parallaxEuler.set(-parallax.y * 0.08, -parallax.x * 0.14, 0);
      poseScratch.quaternion.multiply(parallaxQuat.setFromEuler(parallaxEuler));
    }
    return poseScratch;
  };

  const focusPose = (corridor: Corridor, index: number, diving = false): Pose => {
    const panel = corridor.panels[index]!;
    const tanHalf = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const narrow = camera.aspect < 1;
    // Wide screens park the panel on the left half; narrow screens put it above the bottom sheet.
    const share = narrow ? 0.9 : 0.5;
    const distance = diving ? 0.12 : panel.width / (share * 2 * tanHalf * camera.aspect);
    if (diving) focusShift.set(0, 0, 0);
    else if (narrow) focusShift.copy(panel.up).multiplyScalar(-panel.height * 0.75);
    else focusShift.copy(panel.right).multiplyScalar(panel.width * 0.42);
    focusTarget.copy(panel.home).add(focusShift);
    poseScratch.position.copy(focusTarget).addScaledVector(panel.normal, distance);
    lookQuaternion(poseScratch.position, focusTarget, panel.up, poseScratch.quaternion);
    return poseScratch;
  };

  const startCameraFlight = (seconds: number) => {
    cameraFlight = { from: { position: camera.position.clone(), quaternion: camera.quaternion.clone() }, start: performance.now(), duration: seconds * 1000 };
  };

  const applyBend = (panel: Panel, force = false) => {
    if (!force && Math.abs(panel.appliedBend - panel.bend) < STATE_EPS) return;
    if (panel.appliedBend === panel.bend) return;
    panel.appliedBend = panel.bend;
    const attribute = panel.mesh.geometry.getAttribute('position');
    for (let vertex = 0; vertex < attribute.count; vertex += 1) {
      const x = panel.base[vertex * 3]! / (panel.width / 2);
      // Concave screen: edges lean toward the viewer.
      attribute.setZ(vertex, panel.base[vertex * 3 + 2]! + panel.bend * panel.width * 0.08 * x * x);
    }
    attribute.needsUpdate = true;
  };

  const updatePanel = (panel: Panel, bendStep: number, glowStep: number, slideStep: number): boolean => {
    let activePanel = false;
    const isFocused = mode === 'focus' && panel.index === focused && panel === active.panels[panel.index];
    const bendTarget = isFocused ? 1 : 0;
    if (panel.bend !== bendTarget) {
      panel.bend += (bendTarget - panel.bend) * bendStep;
      if (Math.abs(bendTarget - panel.bend) < STATE_EPS) panel.bend = bendTarget;
      else activePanel = true;
      applyBend(panel, panel.bend === bendTarget);
    }
    const glowTarget = panel === hovered ? 1 : 0;
    if (panel.glow !== glowTarget) {
      panel.glow += (glowTarget - panel.glow) * glowStep;
      if (Math.abs(glowTarget - panel.glow) < STATE_EPS) panel.glow = glowTarget;
      else activePanel = true;
      panel.mesh.material.color.setScalar(REST_TONE + (HOVER_TONE - REST_TONE) * panel.glow);
      panel.halo.material.opacity = 0.12 + 0.55 * panel.glow;
    }
    if (panel.slide !== panel.slideTarget) {
      panel.slide += (panel.slideTarget - panel.slide) * slideStep;
      if (Math.abs(panel.slideTarget - panel.slide) < STATE_EPS) panel.slide = panel.slideTarget;
      else activePanel = true;
      const drop = easeInOutCubic(Math.min(1, Math.max(0, panel.slide))) * (panel.height / 2 + HALF_HEIGHT + 0.6);
      panel.mesh.position.copy(panel.home).addScaledVector(panel.up, -drop);
      panel.halo.position.copy(panel.mesh.position).addScaledVector(panel.normal, -0.12);
      pickDirty = true;
    }
    return activePanel;
  };

  const projected = new THREE.Vector3();
  let pillOpacity = '';
  let pillTransform = '';
  const updatePill = () => {
    if (!hovered || mode !== 'walk' || active.flight) {
      if (pillOpacity !== '0') {
        pillOpacity = '0';
        pill.style.opacity = '0';
      }
      return;
    }
    projected.copy(hovered.mesh.position).project(camera);
    const nextOpacity = projected.z < 1 ? '1' : '0';
    if (pillOpacity !== nextOpacity) {
      pillOpacity = nextOpacity;
      pill.style.opacity = nextOpacity;
    }
    if (nextOpacity === '1') {
      const nextTransform = `translate(${((projected.x + 1) / 2) * viewWidth}px, ${((1 - projected.y) / 2) * viewHeight}px) translate(-50%, -50%)`;
      if (pillTransform !== nextTransform) {
        pillTransform = nextTransform;
        pill.style.transform = nextTransform;
      }
    }
  };

  const pickNdc = new THREE.Vector2();
  const setPickRay = (clientX: number, clientY: number) => {
    pickNdc.set(((clientX - bounds.left) / bounds.width) * 2 - 1, -((clientY - bounds.top) / bounds.height) * 2 + 1);
    raycaster.setFromCamera(pickNdc, camera);
  };

  const pick = (clientX: number, clientY: number) => {
    setPickRay(clientX, clientY);
    const hit = raycaster.intersectObjects(active.pickables, false)[0];
    if (!hit || hit.distance > 40) return null;
    return active.panels.find((panel) => panel.mesh === hit.object) ?? null;
  };

  const pickMenu = (clientX: number, clientY: number) => {
    setPickRay(clientX, clientY);
    for (const strip of strips) {
      if (!strip.mesh.visible) continue;
      const uv = raycaster.intersectObject(strip.mesh, false)[0]?.uv;
      const index = strip.pick(uv);
      if (uv && index > -2) return { strip, index, reach: strip.reach(uv) };
    }
    return null;
  };

  const setHoveredMenu = (next: { strip: (typeof strips)[number]; index: number; reach: number } | null) => {
    if (next?.strip !== hoveredMenu?.strip || next?.index !== hoveredMenu?.index) {
      hoveredMenu?.strip.setHover(-1);
      next?.strip.setHover(next.index);
    }
    hoveredMenu = next;
  };

  const setHovered = (panel: Panel | null) => {
    if (panel === hovered) return;
    const changedIndex = panel?.index !== hovered?.index;
    hovered = panel;
    container.style.cursor = panel ? 'pointer' : '';
    if (changedIndex) options.onHover(panel?.index ?? null);
  };

  const onPointerMove = (event: PointerEvent) => {
    pointerInside = true;
    client.x = event.clientX;
    client.y = event.clientY;
    pointer.set((event.clientX / viewWidth) * 2 - 1, (event.clientY / viewHeight) * 2 - 1);
    pickDirty = true;
    wake();
  };
  const onPointerLeave = () => {
    pointerInside = false;
    pickDirty = false;
    setHovered(null);
    setHoveredMenu(null);
    wake();
  };
  const onClick = (event: MouseEvent) => {
    wake();
    if (mode === 'walk') {
      const menu = pickMenu(event.clientX, event.clientY);
      const item = menu ? (menu.strip === strips[0] ? options.headerMenu : options.footerMenu)[menu.index] : undefined;
      if (item) {
        options.onMenu(item.href);
        return;
      }
    }
    const panel = pick(event.clientX, event.clientY);
    if (mode === 'walk') {
      if (panel) options.onSelect(panel.index);
      return;
    }
    if (mode !== 'focus' || cameraFlight) return;
    const current = focused !== null ? active.panels[focused] : null;
    if (panel && current && panel.mesh === current.mesh) options.onActivate(panel.index);
    else options.onDismiss();
  };
  const onVisibilityChange = () => {
    if (document.hidden) cancelFrame();
    else wake();
  };
  container.addEventListener('pointermove', onPointerMove);
  container.addEventListener('pointerleave', onPointerLeave);
  container.addEventListener('click', onClick);
  document.addEventListener('visibilitychange', onVisibilityChange);

  const tick = (now: number) => {
    frameId = 0;
    const delta = Math.max(0, Math.min(0.05, (now - previous) / 1000));
    previous = now;
    const follow = (rate: number) => 1 - Math.exp(-delta * rate);
    let dirty = false;

    if (active.flight) {
      const t = Math.min(1, (now - active.flight.start) / active.flight.duration);
      active.progress = THREE.MathUtils.lerp(active.flight.from, active.flight.to, easeInOutCubic(t));
      if (t >= 1) active.flight = null;
      else dirty = true;
    } else if (active.progress !== active.target) {
      active.progress += (active.target - active.progress) * follow(6);
      if (Math.abs(active.target - active.progress) < PROGRESS_EPS) active.progress = active.target;
      else dirty = true;
    }

    const parallaxTarget = pointerInside ? pointer : rest;
    if (parallax.distanceToSquared(parallaxTarget) > 0) {
      parallax.lerp(parallaxTarget, follow(3));
      if (parallax.distanceToSquared(parallaxTarget) < PARALLAX_EPS_SQ) parallax.copy(parallaxTarget);
      else dirty = true;
    }

    if (lookAt.value !== lookAt.target) {
      lookAt.value += (lookAt.target - lookAt.value) * follow(reducedMotion ? 30 : 4);
      if (Math.abs(lookAt.value - lookAt.target) < STATE_EPS) lookAt.value = lookAt.target;
      else dirty = true;
    }
    hydrateNear(active, walkDistance(active));

    const pose = mode === 'dive' && diveTarget !== null ? focusPose(active, diveTarget, true)
      : mode === 'focus' && focused !== null ? focusPose(active, focused) : walkPose(active);
    if (cameraFlight) {
      const t = Math.min(1, (now - cameraFlight.start) / cameraFlight.duration);
      const eased = easeInOutCubic(t);
      camera.position.lerpVectors(cameraFlight.from.position, pose.position, eased);
      camera.quaternion.slerpQuaternions(cameraFlight.from.quaternion, pose.quaternion, eased);
      pickDirty = true;
      if (t >= 1) cameraFlight = null;
      else dirty = true;
    } else if (holdCamera) {
      dirty = true;
    } else if (mode === 'walk' || mode === 'transit') {
      const camStep = follow(12);
      const posDistSq = camera.position.distanceToSquared(pose.position);
      const quatDiff = 1 - Math.abs(camera.quaternion.dot(pose.quaternion));
      if (posDistSq > 0 || quatDiff > 0) {
        camera.position.lerp(pose.position, camStep);
        camera.quaternion.slerp(pose.quaternion, camStep);
        pickDirty = true;
        if (camera.position.distanceToSquared(pose.position) < CAM_POS_EPS_SQ && 1 - Math.abs(camera.quaternion.dot(pose.quaternion)) < CAM_QUAT_EPS) {
          camera.position.copy(pose.position);
          camera.quaternion.copy(pose.quaternion);
        } else {
          dirty = true;
        }
      }
    } else {
      camera.position.copy(pose.position);
      camera.quaternion.copy(pose.quaternion);
    }

    const bendStep = follow(4);
    const glowStep = follow(8);
    const slideStep = follow(3.5);
    for (let index = 0; index < main.panels.length; index += 1) {
      if (updatePanel(main.panels[index]!, bendStep, glowStep, slideStep)) dirty = true;
    }
    if (branch) {
      const branchPanels = branch.corridor.panels;
      for (let index = 0; index < branchPanels.length; index += 1) {
        if (updatePanel(branchPanels[index]!, bendStep, glowStep, slideStep)) dirty = true;
      }
    }

    // The corner menus ride with the walk; they step aside for focus, dives and doorways.
    const showMenus = mode === 'walk' && camera.aspect > 0.9;
    const distance = walkDistance(active);
    for (let stripIndex = 0; stripIndex < strips.length; stripIndex += 1) {
      const strip = strips[stripIndex]!;
      strip.mesh.visible = showMenus;
      if (showMenus) strip.place(frameAt(active.curve, distance + strip.centerOffset, stripFrame));
      const state = curl[stripIndex]!;
      // The further along the strip the pointer travels, the harder it curls.
      if (hoveredMenu?.strip === strip) {
        state.until = now + 700;
        state.target = Math.max(state.target * 0.98, 0.25 + 0.75 * hoveredMenu.reach);
      }
      if (!showMenus || now >= state.until) state.target = 0;
      else if (hoveredMenu?.strip !== strip) dirty = true;
      if (state.value !== state.target || state.velocity !== 0) {
        // Under-damped spring: the strip flexes past its target and settles, like a ribbon.
        state.velocity += ((state.target - state.value) * 38 - state.velocity * 5.5) * delta;
        state.value += state.velocity * delta;
        // Never flex back through the wall.
        if (state.value < 0) state.value = state.velocity = 0;
        if (Math.abs(state.target - state.value) < STATE_EPS && Math.abs(state.velocity) < STATE_EPS) {
          state.value = state.target;
          state.velocity = 0;
        } else {
          dirty = true;
        }
        strip.setBend(state.value);
      }
    }

    if (mode === 'walk' && pointerInside && !active.flight) {
      if (pickDirty) {
        if (now - lastPick > 50) {
          lastPick = now;
          pickDirty = false;
          const menu = pickMenu(client.x, client.y);
          const prevHovered = hovered;
          const prevMenu = hoveredMenu;
          setHoveredMenu(menu);
          setHovered(menu ? null : pick(client.x, client.y));
          if (menu && menu.index >= 0) container.style.cursor = 'pointer';
          if (hovered !== prevHovered || hoveredMenu?.strip !== prevMenu?.strip || hoveredMenu?.index !== prevMenu?.index) dirty = true;
        } else {
          dirty = true;
        }
      }
    } else if (mode !== 'walk') {
      if (hovered) {
        setHovered(null);
        dirty = true;
      }
      if (hoveredMenu) {
        setHoveredMenu(null);
        dirty = true;
      }
    }
    updatePill();
    composer.render(delta);
    if (dirty && !paused && !document.hidden && !disposed && !frameId) frameId = requestAnimationFrame(tick);
  };
  tickRef = tick;
  wake();

  const disposeCorridor = (corridor: Corridor) => {
    corridor.disposed = true;
    scene.remove(corridor.group);
    corridor.group.traverse((object) => {
      if (object instanceof THREE.Mesh || object instanceof THREE.LineSegments) {
        const geometry = object.geometry as THREE.BufferGeometry;
        geometry.dispose();
        disposables.delete(geometry);
        const material = object.material as THREE.Material & { map?: THREE.Texture | null };
        if (material === wallMaterial || material === lineMaterial) return;
        if (material.map && material.map !== sharedHaloTexture()) {
          material.map.dispose();
          disposables.delete(material.map);
        }
        material.dispose();
        disposables.delete(material);
      }
    });
  };

  return {
    setProgress: (next) => {
      active.target = THREE.MathUtils.clamp(next, 0, 1);
      // A scroll that does not match the running flight is the user taking over.
      if (active.flight && Math.abs(active.target - active.flight.to) > 0.002) active.flight = null;
      pickDirty = true;
      wake();
    },
    flyTo: (next) => {
      const to = THREE.MathUtils.clamp(next, 0, 1);
      active.target = to;
      active.flight = { from: active.progress, to, start: performance.now(), duration: flightSeconds(active.progress, to) * 1000 };
      hydrateNear(active, CAMERA_START + to * (active.layout.cameraEnd - CAMERA_START));
      pickDirty = true;
      wake();
    },
    focus: (index) => {
      if (mode === 'transit' || (index === focused && mode === (index === null ? 'walk' : 'focus'))) return;
      if (index !== null) {
        const panel = active.panels[index];
        panel?.hydrate();
        if (panel) hydrateNear(active, panel.distance);
      }
      startCameraFlight(index === null ? 1.1 : 1.4);
      focused = index;
      mode = index === null ? 'walk' : 'focus';
      pickDirty = true;
      wake();
    },
    dive: (index) => {
      active.panels[index]?.hydrate();
      startCameraFlight(1.1);
      mode = 'dive';
      diveTarget = index;
      pickDirty = true;
      wake();
      return later(1050);
    },
    enterBranch: async (index, items) => {
      const door = main.doors.get(index);
      const panel = main.panels[index];
      if (!door || !panel || active !== main) return;
      if (branch) disposeCorridor(branch.corridor);
      const layout = corridorLayout(items.length, placementOf(items), DENSE_SPACING, tightOf(items));
      const corridor = buildCorridor(branchCurve(door.start, door.direction, layout.tunnelLength + 16), layout, items);
      branch = { corridor, parent: index };
      mode = 'transit';
      focused = null;
      panel.slideTarget = 1;
      door.group.visible = false;
      active = corridor;
      holdCamera = true;
      pickDirty = true;
      wake();
      await later(350);
      if (disposed) return;
      holdCamera = false;
      startCameraFlight(1.9);
      pickDirty = true;
      wake();
      await later(1900);
      if (disposed) return;
      if (active === corridor) {
        mode = 'walk';
        pickDirty = true;
        wake();
      }
    },
    exitBranch: async () => {
      if (!branch || active !== branch.corridor) return;
      const { corridor, parent } = branch;
      mode = 'transit';
      focused = null;
      pickDirty = true;
      wake();
      if (corridor.progress > 0.01) {
        const seconds = flightSeconds(corridor.progress, 0);
        corridor.target = 0;
        corridor.flight = { from: corridor.progress, to: 0, start: performance.now(), duration: seconds * 1000 };
        wake();
        await later(seconds * 1000);
        if (disposed) return;
      }
      active = main;
      startCameraFlight(1.7);
      pickDirty = true;
      wake();
      void later(1700).then(async () => {
        if (disposed || active !== main) return;
        mode = 'walk';
        const panel = main.panels[parent];
        if (panel) panel.slideTarget = 0;
        pickDirty = true;
        wake();
        await later(1100);
        if (disposed || branch?.corridor !== corridor) return;
        main.doors.get(parent)!.group.visible = true;
        disposeCorridor(corridor);
        branch = null;
        wake();
      });
    },
    look: (side) => {
      lookAt.target = side;
      pickDirty = true;
      wake();
    },
    setTheme: (dark) => {
      colors = themeColors(dark);
      scene.background = colors.background;
      (scene.fog as THREE.Fog).color = colors.background;
      wallMaterial.color = colors.wall;
      lineMaterial.color = colors.line;
      lineMaterial.opacity = colors.lineOpacity;
      bloom.enabled = dark;
      strips.forEach((strip) => strip.setTheme(dark));
      wake();
    },
    setPaused: (nextPaused) => {
      if (nextPaused === paused) return;
      paused = nextPaused;
      if (paused) cancelFrame();
      else wake();
    },
    setReducedMotion: (reduced) => {
      reducedMotion = reduced;
      wake();
    },
    dispose: () => {
      disposed = true;
      sceneDisposed = true;
      main.disposed = true;
      if (branch) branch.corridor.disposed = true;
      strips.forEach((strip) => strip.dispose());
      cancelFrame();
      timers.forEach((id) => window.clearTimeout(id));
      resizeObserver.disconnect();
      container.removeEventListener('pointermove', onPointerMove);
      container.removeEventListener('pointerleave', onPointerLeave);
      container.removeEventListener('click', onClick);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      disposables.forEach((item) => item.dispose());
      sharedHaloTexture().dispose();
      lineMaterial.dispose();
      wallMaterial.dispose();
      composer.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
};
