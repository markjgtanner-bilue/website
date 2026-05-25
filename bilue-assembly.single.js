/**
 * Bilue Assembly Component — single-file browser module
 * -----------------------------------------------------
 * Upload this file to GitHub and load it with:
 * <script type="module" src="https://cdn.jsdelivr.net/gh/YOUR-USER/YOUR-REPO@main/bilue-assembly.single.js"></script>
 *
 * Required HTML IDs/classes are the same as the original multi-file version:
 * #assembly-component, #assembly-canvas, #config-count, #hud-hint,
 * #instructions-toggle, #inspector, #insp-pin, #coord-x/y/z,
 * #insp-id/version/model/prompt/tools/guardrails/policy/data/score/coord/hash,
 * #explored-count, #askai-bar, #askai-chips, #askai-sheet, etc.
 */

import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.161.0/build/three.module.js';
import { EffectComposer } from 'https://cdn.jsdelivr.net/npm/three@0.161.0/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'https://cdn.jsdelivr.net/npm/three@0.161.0/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'https://cdn.jsdelivr.net/npm/three@0.161.0/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'https://cdn.jsdelivr.net/npm/three@0.161.0/examples/jsm/postprocessing/OutputPass.js';

// -----------------------------------------------------------------------------
// Data
// -----------------------------------------------------------------------------
const MODELS = [
  'Claude Opus 4.7', 'Claude Sonnet 4.6', 'Claude Haiku 4.5', 'Claude Opus 4.6',
  'GPT-5', 'GPT-5 Turbo', 'GPT-4o', 'o3-mini', 'o4-pro',
  'Gemini 2.5 Pro', 'Gemini 2.5 Flash', 'Gemini Ultra 2',
  'Grok-4', 'Grok-3 Beta',
  'Llama 4 405B', 'Llama 4 70B', 'Llama 3.3 Instruct',
  'Mistral Large 3', 'DeepSeek-V3', 'Qwen-3 Max'
];

const PROMPT_VERSIONS = [
  'PRM-base-v2.1', 'PRM-cot-v3.0', 'PRM-react-v1.8', 'PRM-tot-v2.4',
  'PRM-direct-v1.2', 'PRM-stepwise-v3.1', 'PRM-socratic-v2.0', 'PRM-rag-v4.2'
];

const TOOL_VERSIONS = [
  'tool-search@6.325', 'tool-search@6.412', 'tool-search@7.001',
  'tool-rag@2.18.0', 'tool-rag@2.19.3', 'tool-sql@4.7.2',
  'tool-bash@1.12.0', 'tool-fetch@3.8.1', 'tool-code@9.4.0'
];

const GUARDRAILS = [
  'gr-strict-v1.4', 'gr-balanced-v2.1', 'gr-creative-v1.0',
  'gr-pii-shield-v3.2', 'gr-toxicity-v2.5', 'gr-jailbreak-v4.1',
  'gr-redteam-v1.9', 'gr-compliance-v3.0'
];

const POLICIES = [
  'POL-101', 'POL-104', 'POL-118', 'POL-122', 'POL-130',
  'POL-147', 'POL-203', 'POL-211', 'POL-224', 'POL-238',
  'POL-302', 'POL-317', 'POL-405', 'POL-412', 'POL-507'
];

const DATA_SETS = [
  'golden-set-v1.4', 'golden-set-v2.0', 'eval-corpus-q4',
  'prod-traffic-30d', 'redteam-suite-v3', 'adversarial-v1.2',
  'synthetic-edge-v2', 'longtail-v4.1'
];

// -----------------------------------------------------------------------------
// Shared state
// -----------------------------------------------------------------------------
const state = {
  panOffsetX: 0, panOffsetY: 0, panOffsetZ: 0,
  panTargetX: 0, panTargetY: 0, panTargetZ: 0,
  panVelX: 0, panVelY: 0, panVelZ: 0,
  zoom: 35, zoomTarget: 35,
  isDragging: false,
  dragMoved: 0,
  lastPointerTime: 0,
  isIdle: true,
  idleTime: 0,
  idleAngle: 0,
  wakeTransitionTime: 1,
  wakeStartQuat: null,
  wakeStartPos: null,
  selectedCube: null,
  selectedEdges: null,
  exploredCount: 0,
  explored: new Set(),
  isPinned: false,
  inspectorHideTimer: null,
  inspectorShowTimer: null,
  elapsed: 0,
  cameraYaw: 0,
  cameraPitch: 0,
  cameraYawVel: 0,
  cameraPitchVel: 0,
  keys: { w: false, a: false, s: false, d: false },
};

// -----------------------------------------------------------------------------
// Scene/grid globals
// -----------------------------------------------------------------------------
let assemblyContainer;
let scene;
let camera;
let renderer;
let composer;
let cubeGroup;
let particles;
let cubes = [];

const GRID = 11;
const SPACING = 3.2;
const CUBE_SIZE = 1.4;

// -----------------------------------------------------------------------------
// Utilities
// -----------------------------------------------------------------------------
function setText(id, value) {
  const el = document.getElementById(id);
  if (el) el.textContent = value;
}

function mulberry32(seed) {
  return function () {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

function hashCoord(x, y, z) {
  return ((x * 73856093) ^ (y * 19349663) ^ (z * 83492791)) >>> 0;
}

function pick(arr, rng) {
  return arr[Math.floor(rng() * arr.length)];
}

function generateConfig(x, y, z) {
  const seed = hashCoord(x + 1000, y + 1000, z + 1000);
  const rng = mulberry32(seed);
  const major = Math.abs(x) % 9 + 1;
  const minor = Math.abs(y) % 12;
  const patch = Math.abs(z) % 99;
  return {
    id: `CFG-${(seed % 65536).toString(16).toUpperCase().padStart(4, '0')}`,
    version: `v${major}.${minor}.${patch}`,
    model: pick(MODELS, rng),
    prompt: pick(PROMPT_VERSIONS, rng),
    tools: pick(TOOL_VERSIONS, rng),
    guardrails: pick(GUARDRAILS, rng),
    policy: pick(POLICIES, rng),
    data: pick(DATA_SETS, rng),
    score: (0.72 + rng() * 0.27).toFixed(4),
    hash: `0x${(seed % 0xFFFF).toString(16).toUpperCase().padStart(4, '0')}`,
    coord: `[${x},${y},${z}]`,
  };
}

// -----------------------------------------------------------------------------
// Scene
// -----------------------------------------------------------------------------
function initScene() {
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x010810);
  scene.fog = new THREE.Fog(0x010810, 18, 75);

  camera = new THREE.PerspectiveCamera(55, 16 / 7, 0.1, 300);
  camera.position.set(0, 0, 35);

  const canvas = document.getElementById('assembly-canvas');
  renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));

  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(assemblyContainer.clientWidth, assemblyContainer.clientHeight),
    0.18,
    0.4,
    0.25,
  );
  composer.addPass(bloomPass);
  composer.addPass(new OutputPass());

  resizeAssembly();
  window.addEventListener('resize', resizeAssembly);
}

function resizeAssembly() {
  const rect = assemblyContainer.getBoundingClientRect();
  renderer.setSize(rect.width, rect.height, false);
  composer.setSize(rect.width, rect.height);
  camera.aspect = rect.width / rect.height;
  camera.updateProjectionMatrix();
}

// -----------------------------------------------------------------------------
// Grid
// -----------------------------------------------------------------------------
function colorForCoord(x, y, z) {
  const t1 = (x + GRID) / (GRID * 2);
  const t2 = (z + GRID) / (GRID * 2);
  const violet = new THREE.Color(0x8C8CF2);
  const blue = new THREE.Color(0x0073E6);
  const sky = new THREE.Color(0x22D3EE);
  const c = new THREE.Color();
  c.copy(violet).lerp(blue, t1);
  c.lerp(sky, t2 * 0.4);
  return c;
}

function makeEdgeMaterial(color) {
  return new THREE.LineBasicMaterial({
    color,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
}

function makeFaceMaterial(color) {
  return new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.04,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

function initGrid() {
  setText('config-count', (GRID * GRID * GRID).toLocaleString());

  cubeGroup = new THREE.Group();
  scene.add(cubeGroup);

  const boxGeo = new THREE.BoxGeometry(CUBE_SIZE, CUBE_SIZE, CUBE_SIZE);
  const edgesGeo = new THREE.EdgesGeometry(boxGeo);
  cubes = [];

  const half = Math.floor(GRID / 2);
  for (let x = -half; x <= half; x++) {
    for (let y = -half; y <= half; y++) {
      for (let z = -half; z <= half; z++) {
        const color = colorForCoord(x, y, z);
        const edges = new THREE.LineSegments(edgesGeo, makeEdgeMaterial(color));
        const face = new THREE.Mesh(boxGeo, makeFaceMaterial(color));

        const px = x * SPACING;
        const py = y * SPACING;
        const pz = z * SPACING;
        edges.position.set(px, py, pz);
        face.position.set(px, py, pz);
        face.userData = { x, y, z, isCube: true, edgesRef: edges, baseColor: color.clone() };

        cubeGroup.add(face);
        cubeGroup.add(edges);
        cubes.push({ face, edges, x, y, z, baseColor: color.clone() });
      }
    }
  }

  const particleGeo = new THREE.BufferGeometry();
  const PARTICLE_COUNT = 400;
  const positions = new Float32Array(PARTICLE_COUNT * 3);
  const colors = new Float32Array(PARTICLE_COUNT * 3);

  for (let i = 0; i < PARTICLE_COUNT; i++) {
    positions[i * 3] = (Math.random() - 0.5) * 80;
    positions[i * 3 + 1] = (Math.random() - 0.5) * 60;
    positions[i * 3 + 2] = (Math.random() - 0.5) * 80;
    const tint = Math.random();
    if (tint < 0.4) { colors[i * 3] = 0; colors[i * 3 + 1] = 0.63; colors[i * 3 + 2] = 1; }
    else if (tint < 0.8) { colors[i * 3] = 0.13; colors[i * 3 + 1] = 0.83; colors[i * 3 + 2] = 0.93; }
    else { colors[i * 3] = 0.55; colors[i * 3 + 1] = 0.55; colors[i * 3 + 2] = 0.95; }
  }

  particleGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  particleGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const particleMat = new THREE.PointsMaterial({
    size: 0.08,
    vertexColors: true,
    transparent: true,
    opacity: 0.7,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  particles = new THREE.Points(particleGeo, particleMat);
  scene.add(particles);
}

// -----------------------------------------------------------------------------
// Inspector
// -----------------------------------------------------------------------------
const AUTOHIDE_MS = 5000;
const SHOW_DELAY_MS = 400;
let inspectorEl;

function initInspector() {
  inspectorEl = document.getElementById('inspector');
  const pinBtn = document.getElementById('insp-pin');

  if (pinBtn) {
    pinBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      state.isPinned = !state.isPinned;
      pinBtn.classList.toggle('pinned', state.isPinned);

      if (state.isPinned) {
        if (state.inspectorHideTimer) {
          clearTimeout(state.inspectorHideTimer);
          state.inspectorHideTimer = null;
        }
      } else if (inspectorEl?.classList.contains('visible')) {
        state.inspectorHideTimer = setTimeout(() => hideInspector(), AUTOHIDE_MS);
      }
    });
  }
}

function highlightCube(face, edges) {
  if (state.selectedCube && state.selectedCube !== face) {
    const prevBase = state.selectedCube.userData.baseColor;
    state.selectedEdges.material.color.copy(prevBase);
    state.selectedEdges.material.opacity = 0.85;
    state.selectedCube.material.color.copy(prevBase);
    state.selectedCube.material.opacity = 0.04;
    state.selectedCube.scale.set(1, 1, 1);
    state.selectedEdges.scale.set(1, 1, 1);
  }

  state.selectedCube = face;
  state.selectedEdges = edges;

  const hotColor = new THREE.Color(0x00A1FF);
  edges.material.color.copy(hotColor);
  edges.material.opacity = 1.0;
  face.material.color.copy(hotColor);
  face.material.opacity = 0.35;
  face.scale.set(1.15, 1.15, 1.15);
  edges.scale.set(1.15, 1.15, 1.15);
}

function hideInspector() {
  if (state.isPinned) return;

  if (state.inspectorShowTimer) {
    clearTimeout(state.inspectorShowTimer);
    state.inspectorShowTimer = null;
  }

  inspectorEl?.classList.remove('visible');

  if (state.selectedCube) {
    const prevBase = state.selectedCube.userData.baseColor;
    state.selectedEdges.material.color.copy(prevBase);
    state.selectedEdges.material.opacity = 0.85;
    state.selectedCube.material.color.copy(prevBase);
    state.selectedCube.material.opacity = 0.04;
    state.selectedCube.scale.set(1, 1, 1);
    state.selectedEdges.scale.set(1, 1, 1);
    state.selectedCube = null;
    state.selectedEdges = null;
  }
}

function showInspector(face) {
  const { x, y, z } = face.userData;
  const cfg = generateConfig(x, y, z);

  setText('insp-id', cfg.id);
  setText('insp-version', cfg.version);
  setText('insp-model', cfg.model);
  setText('insp-prompt', cfg.prompt);
  setText('insp-tools', cfg.tools);
  setText('insp-guardrails', cfg.guardrails);
  setText('insp-policy', cfg.policy);
  setText('insp-data', cfg.data);
  setText('insp-score', cfg.score);
  setText('insp-coord', cfg.coord);
  setText('insp-hash', cfg.hash);

  const key = `${x},${y},${z}`;
  if (!state.explored.has(key)) {
    state.explored.add(key);
    state.exploredCount++;
    setText('explored-count', state.exploredCount);
  }

  assemblyContainer.classList.remove('instructions-off');

  if (state.inspectorHideTimer) clearTimeout(state.inspectorHideTimer);
  if (state.inspectorShowTimer) clearTimeout(state.inspectorShowTimer);

  if (state.isPinned) {
    inspectorEl?.classList.add('visible');
    return;
  }

  state.inspectorShowTimer = setTimeout(() => {
    inspectorEl?.classList.add('visible');
    state.inspectorHideTimer = setTimeout(() => hideInspector(), AUTOHIDE_MS);
  }, SHOW_DELAY_MS);
}

// -----------------------------------------------------------------------------
// Controls
// -----------------------------------------------------------------------------
const raycaster = new THREE.Raycaster();
const dragStart = new THREE.Vector2();
const dragLast = new THREE.Vector2();
const _camRight = new THREE.Vector3();
const _camUp = new THREE.Vector3();

let pinchStartDist = 0;
let pinchStartZoom = 0;

function getPointerPos(e) {
  const rect = assemblyContainer.getBoundingClientRect();
  if (e.touches && e.touches.length > 0) {
    return {
      x: e.touches[0].clientX - rect.left,
      y: e.touches[0].clientY - rect.top,
      nx: ((e.touches[0].clientX - rect.left) / rect.width) * 2 - 1,
      ny: -((e.touches[0].clientY - rect.top) / rect.height) * 2 + 1,
    };
  }
  return {
    x: e.clientX - rect.left,
    y: e.clientY - rect.top,
    nx: ((e.clientX - rect.left) / rect.width) * 2 - 1,
    ny: -((e.clientY - rect.top) / rect.height) * 2 + 1,
  };
}

function onPointerDown(e) {
  if (e.touches && e.touches.length >= 2) return;
  const p = getPointerPos(e);
  state.isDragging = true;
  dragStart.set(p.x, p.y);
  dragLast.set(p.x, p.y);
  state.dragMoved = 0;
  state.panVelX = 0;
  state.panVelY = 0;
  state.panVelZ = 0;
  state.lastPointerTime = performance.now();
  if (e.touches) e.preventDefault();
}

function onPointerMove(e) {
  if (!state.isDragging) return;
  if (e.touches && e.touches.length >= 2) return;
  const p = getPointerPos(e);
  const dx = p.x - dragLast.x;
  const dy = p.y - dragLast.y;
  state.dragMoved += Math.abs(dx) + Math.abs(dy);

  _camRight.setFromMatrixColumn(camera.matrixWorld, 0);
  _camUp.setFromMatrixColumn(camera.matrixWorld, 1);

  const sensitivity = 0.04;
  const rx = (-dx * _camRight.x + dy * _camUp.x) * sensitivity;
  const ry = (-dx * _camRight.y + dy * _camUp.y) * sensitivity;
  const rz = (-dx * _camRight.z + dy * _camUp.z) * sensitivity;
  state.panTargetX += rx;
  state.panTargetY += ry;
  state.panTargetZ += rz;

  const now = performance.now();
  const dt = Math.max(1, now - state.lastPointerTime);
  state.panVelX = rx / dt * 16;
  state.panVelY = ry / dt * 16;
  state.panVelZ = rz / dt * 16;
  state.lastPointerTime = now;

  dragLast.set(p.x, p.y);
  if (e.touches) e.preventDefault();
}

function onPointerUp(e) {
  if (!state.isDragging) return;
  state.isDragging = false;

  const TAP_THRESHOLD = 8;
  if (state.dragMoved < TAP_THRESHOLD) {
    let nx, ny;
    if (e.changedTouches && e.changedTouches.length > 0) {
      const rect = assemblyContainer.getBoundingClientRect();
      nx = ((e.changedTouches[0].clientX - rect.left) / rect.width) * 2 - 1;
      ny = -((e.changedTouches[0].clientY - rect.top) / rect.height) * 2 + 1;
    } else {
      const rect = assemblyContainer.getBoundingClientRect();
      nx = (dragLast.x / rect.width) * 2 - 1;
      ny = -(dragLast.y / rect.height) * 2 + 1;
    }

    raycaster.setFromCamera(new THREE.Vector2(nx, ny), camera);
    const intersects = raycaster.intersectObjects(cubes.map(c => c.face), false);
    if (intersects.length > 0) {
      const face = intersects[0].object;
      const cube = cubes.find(c => c.face === face);
      if (cube) {
        highlightCube(cube.face, cube.edges);
        showInspector(cube.face);
      }
    } else if (!state.isPinned) {
      hideInspector();
    }
  }
}

function onTouchStart(e) {
  if (e.touches.length === 2) {
    state.isDragging = false;
    const dx = e.touches[0].clientX - e.touches[1].clientX;
    const dy = e.touches[0].clientY - e.touches[1].clientY;
    pinchStartDist = Math.hypot(dx, dy);
    pinchStartZoom = state.zoomTarget;
    e.preventDefault();
  } else {
    onPointerDown(e);
  }
}

function onTouchMove(e) {
  if (e.touches.length === 2) {
    const dx = e.touches[0].clientX - e.touches[1].clientX;
    const dy = e.touches[0].clientY - e.touches[1].clientY;
    const ratio = Math.hypot(dx, dy) / pinchStartDist;
    state.zoomTarget = Math.max(8, Math.min(70, pinchStartZoom / ratio));
    e.preventDefault();
  } else {
    onPointerMove(e);
  }
}

function onTouchEnd(e) {
  if (e.touches.length < 2) onPointerUp(e);
}

function onWheel(e) {
  e.preventDefault();
  if (state.isDragging) return;
  state.zoomTarget = Math.max(8, Math.min(70, state.zoomTarget + e.deltaY * 0.04));
}

function wakeUp() {
  if (!state.isIdle) return;
  state.isIdle = false;
  assemblyContainer.classList.remove('idle');

  const dist = camera.position.length();
  state.zoom = dist;
  state.zoomTarget = Math.max(20, Math.min(45, dist));
  state.cameraYaw = Math.atan2(camera.position.x, camera.position.z);
  state.cameraPitch = Math.asin(Math.max(-1, Math.min(1, camera.position.y / dist)));
  state.wakeTransitionTime = 1;
}

function initControls() {
  state.wakeStartQuat = new THREE.Quaternion();
  state.wakeStartPos = new THREE.Vector3();

  const isTouchDevice = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
  const hudHint = document.getElementById('hud-hint');
  if (hudHint) {
    hudHint.innerHTML = isTouchDevice
      ? '<div><span class="key">DRAG</span> pan space</div><div><span class="key">TAP</span> inspect</div><div><span class="key">PINCH</span> zoom</div>'
      : '<div><span class="key">WASD</span> orbit · tilt</div><div><span class="key">DRAG</span> pan &nbsp; <span class="key">SCROLL</span> zoom</div><div><span class="key">CLICK</span> inspect</div>';
  }

  assemblyContainer.addEventListener('mousedown', onPointerDown);
  window.addEventListener('mousemove', onPointerMove);
  window.addEventListener('mouseup', onPointerUp);
  assemblyContainer.addEventListener('wheel', onWheel, { passive: false });

  assemblyContainer.addEventListener('touchstart', onTouchStart, { passive: false });
  assemblyContainer.addEventListener('touchmove', onTouchMove, { passive: false });
  assemblyContainer.addEventListener('touchend', onTouchEnd);
  assemblyContainer.addEventListener('touchcancel', onTouchEnd);

  ['mousedown', 'touchstart', 'wheel'].forEach(ev => {
    assemblyContainer.addEventListener(ev, wakeUp, { passive: true, capture: true });
  });

  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (['w', 'a', 's', 'd'].includes(k)) {
      state.keys[k] = true;
      e.preventDefault();
      if (state.isIdle) wakeUp();
    }
  });

  window.addEventListener('keyup', (e) => {
    const k = e.key.toLowerCase();
    if (k in state.keys) state.keys[k] = false;
  });

  const toggle = document.getElementById('instructions-toggle');
  if (toggle) {
    ['mousedown', 'mouseup', 'click', 'touchstart', 'touchend', 'touchmove', 'wheel']
      .forEach(ev => toggle.addEventListener(ev, e => e.stopPropagation()));
    toggle.addEventListener('click', () => {
      assemblyContainer.classList.toggle('instructions-off');
    });
  }
}

// -----------------------------------------------------------------------------
// Ask AI bar
// -----------------------------------------------------------------------------
const buildPrompt = (url) =>
  `You are helping someone evaluate Bilue, an Australian digital product studio. ` +
  `Please fetch and summarise this page in 4-6 bullets, then offer to answer ` +
  `follow-up questions: ${url}`;

const ICON_COLOR = '7DD3FC';

const ASSISTANTS = [
  { id: 'chatgpt', label: 'ChatGPT', icon: `https://cdn.simpleicons.org/openai/${ICON_COLOR}`, buildUrl: p => `https://chatgpt.com/?hints=search&q=${encodeURIComponent(p)}` },
  { id: 'claude', label: 'Claude', icon: `https://cdn.simpleicons.org/anthropic/${ICON_COLOR}`, buildUrl: p => `https://claude.ai/new?q=${encodeURIComponent(p)}` },
  { id: 'perplexity', label: 'Perplexity', icon: `https://cdn.simpleicons.org/perplexity/${ICON_COLOR}`, buildUrl: p => `https://www.perplexity.ai/?q=${encodeURIComponent(p)}` },
  { id: 'google', label: 'Google AI', icon: `https://cdn.simpleicons.org/google/${ICON_COLOR}`, buildUrl: p => `https://www.google.com/search?udm=50&q=${encodeURIComponent(p)}` },
];

function track(event, props = {}) {
  window.dataLayer?.push({ event, ...props });
}

function renderChips(chipContainer, prompt) {
  if (!chipContainer) return;
  chipContainer.innerHTML = '';
  for (const a of ASSISTANTS) {
    const el = document.createElement('a');
    el.className = 'askai-chip';
    el.href = a.buildUrl(prompt);
    el.target = '_blank';
    el.rel = 'noopener noreferrer';
    el.setAttribute('aria-label', `Open this page in ${a.label}`);

    const img = document.createElement('img');
    img.src = a.icon;
    img.alt = '';
    img.className = 'askai-chip-icon';
    img.width = 14;
    img.height = 14;
    el.appendChild(img);

    const label = document.createElement('span');
    label.textContent = a.label;
    el.appendChild(label);

    el.addEventListener('click', () =>
      track('ask_ai_click', { assistant: a.id, page: window.location.pathname }));
    chipContainer.appendChild(el);
  }
}

async function doCopy(btnEl) {
  const title = document.title;
  const url = window.location.href;
  const body = document.querySelector('.page-wrapper')?.innerText ?? document.body.innerText;
  const md = `# ${title}\n\nSource: ${url}\n\n${body}`;
  try {
    await navigator.clipboard.writeText(md);
    track('ask_ai_copy', { page: window.location.pathname });
    if (btnEl) {
      const orig = btnEl.textContent;
      btnEl.textContent = 'Copied!';
      setTimeout(() => { btnEl.textContent = orig; }, 2000);
    }
  } catch (err) {
    console.warn('Clipboard write failed', err);
  }
}

function initAskAI() {
  if (sessionStorage.getItem('askai-dismissed') === '1') return;

  const bar = document.getElementById('askai-bar');
  const sheet = document.getElementById('askai-sheet');
  if (!bar) return;

  bar.style.display = 'flex';

  const prompt = buildPrompt(window.location.href);
  renderChips(document.getElementById('askai-chips'), prompt);
  renderChips(document.getElementById('askai-sheet-chips'), prompt);

  const openSheet = () => { sheet?.classList.add('open'); sheet?.removeAttribute('aria-hidden'); };
  const closeSheet = () => { sheet?.classList.remove('open'); sheet?.setAttribute('aria-hidden', 'true'); };

  const dismiss = () => {
    sessionStorage.setItem('askai-dismissed', '1');
    track('ask_ai_dismiss', { page: window.location.pathname });
    bar.classList.add('askai-hidden');
    closeSheet();
  };

  document.getElementById('askai-close')?.addEventListener('click', dismiss);
  document.getElementById('askai-mobile-btn')?.addEventListener('click', openSheet);
  document.getElementById('askai-sheet-close')?.addEventListener('click', closeSheet);
  document.getElementById('askai-copy')?.addEventListener('click', e => doCopy(e.currentTarget));
  document.getElementById('askai-sheet-copy')?.addEventListener('click', e => doCopy(e.currentTarget));

  sheet?.addEventListener('click', e => { if (e.target === sheet) closeSheet(); });
}

// -----------------------------------------------------------------------------
// Animation
// -----------------------------------------------------------------------------
const clock = new THREE.Clock();
const idleCamPos = new THREE.Vector3();
const identityQuat = new THREE.Quaternion();
const WAKE_TRANSITION_DURATION = 1.2;

function startAnimation() {
  function animate() {
    requestAnimationFrame(animate);
    const dt = clock.getDelta();
    state.elapsed += dt;
    const elapsed = state.elapsed;

    if (state.isIdle) {
      state.idleTime += dt;
      const CYCLE = 55;
      const OUTER_R = 38;
      const INNER_R = 4;
      const cyclePos = state.idleTime % CYCLE;

      let radius;
      if (cyclePos < 25) {
        const p = cyclePos / 25;
        const eased = p * p * (3 - 2 * p);
        radius = OUTER_R + (INNER_R - OUTER_R) * eased;
      } else if (cyclePos < 30) {
        radius = INNER_R;
      } else {
        const p = (cyclePos - 30) / 25;
        const eased = p * p * (3 - 2 * p);
        radius = INNER_R + (OUTER_R - INNER_R) * eased;
      }

      const angleSpeed = 0.04 + (1 - radius / OUTER_R) * 0.1;
      state.idleAngle += dt * angleSpeed;

      const elevation = Math.sin(state.idleTime * 0.07) * 6;
      idleCamPos.set(
        Math.cos(state.idleAngle) * radius,
        elevation,
        Math.sin(state.idleAngle) * radius,
      );

      state.panTargetX = 0; state.panTargetY = 0; state.panTargetZ = 0;
      state.panOffsetX = 0; state.panOffsetY = 0; state.panOffsetZ = 0;
    } else if (!state.isDragging) {
      state.panTargetX += state.panVelX;
      state.panTargetY += state.panVelY;
      state.panTargetZ += state.panVelZ;
      state.panVelX *= 0.93;
      state.panVelY *= 0.93;
      state.panVelZ *= 0.93;
    }

    const ease = state.isIdle ? 0.04 : 0.12;
    state.panOffsetX += (state.panTargetX - state.panOffsetX) * ease;
    state.panOffsetY += (state.panTargetY - state.panOffsetY) * ease;
    state.panOffsetZ += (state.panTargetZ - state.panOffsetZ) * ease;

    cubeGroup.position.x = state.panOffsetX;
    cubeGroup.position.y = state.panOffsetY;
    cubeGroup.position.z = state.panOffsetZ + Math.sin(elapsed * 0.15) * 3;

    cubeGroup.rotation.y = 0;
    cubeGroup.rotation.x = 0;

    if (state.isIdle) {
      camera.position.lerp(idleCamPos, 0.02);
      camera.lookAt(0, 0, 0);
      state.zoom = camera.position.length();
      state.zoomTarget = state.zoom;
    } else if (state.wakeTransitionTime < 1) {
      state.wakeTransitionTime = Math.min(1, state.wakeTransitionTime + dt / WAKE_TRANSITION_DURATION);
      const eased = state.wakeTransitionTime * state.wakeTransitionTime * (3 - 2 * state.wakeTransitionTime);

      camera.quaternion.copy(state.wakeStartQuat).slerp(identityQuat, eased);
      state.zoom += (state.zoomTarget - state.zoom) * 0.05;
      camera.position.copy(state.wakeStartPos).lerp(new THREE.Vector3(0, 0, state.zoom), eased);
    } else {
      const ACCEL = 0.003;
      const MAX_VEL = 0.06;
      const FRICTION = 0.86;

      if (state.keys.a) state.cameraYawVel -= ACCEL;
      if (state.keys.d) state.cameraYawVel += ACCEL;
      if (state.keys.w) state.cameraPitchVel += ACCEL;
      if (state.keys.s) state.cameraPitchVel -= ACCEL;

      state.cameraYawVel = Math.max(-MAX_VEL, Math.min(MAX_VEL, state.cameraYawVel));
      state.cameraPitchVel = Math.max(-MAX_VEL, Math.min(MAX_VEL, state.cameraPitchVel));

      state.cameraYaw += state.cameraYawVel;
      state.cameraPitch += state.cameraPitchVel;
      state.cameraYawVel *= FRICTION;
      state.cameraPitchVel *= FRICTION;

      const PITCH_LIMIT = Math.PI * 0.44;
      state.cameraPitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, state.cameraPitch));

      state.zoom += (state.zoomTarget - state.zoom) * 0.05;
      const dist = state.zoom;
      const cp = Math.cos(state.cameraPitch);
      camera.position.set(
        dist * cp * Math.sin(state.cameraYaw),
        dist * Math.sin(state.cameraPitch),
        dist * cp * Math.cos(state.cameraYaw),
      );
      camera.lookAt(0, 0, 0);
    }

    particles.rotation.y += dt * 0.02;
    particles.rotation.x += dt * 0.01;

    if (state.selectedCube) {
      const pulse = 1.15 + Math.sin(elapsed * 4) * 0.05;
      state.selectedCube.scale.set(pulse, pulse, pulse);
      state.selectedEdges.scale.set(pulse, pulse, pulse);
    }

    const cx = Math.round(-state.panOffsetX);
    const cy = Math.round(-state.panOffsetY);
    const cz = Math.round(state.zoom);
    setText('coord-x', (cx >= 0 ? '+' : '') + String(cx).padStart(3, '0'));
    setText('coord-y', (cy >= 0 ? '+' : '') + String(cy).padStart(3, '0'));
    setText('coord-z', (cz >= 0 ? '+' : '') + String(cz).padStart(3, '0'));

    composer.render();
  }

  animate();
}

// -----------------------------------------------------------------------------
// Boot
// -----------------------------------------------------------------------------
function initAssemblyComponent() {
  assemblyContainer = document.getElementById('assembly-component');
  const canvas = document.getElementById('assembly-canvas');

  if (!assemblyContainer || !canvas) {
    console.warn('[Bilue Assembly] Missing #assembly-component or #assembly-canvas. Script not initialised.');
    return;
  }

  initScene();
  initGrid();
  initInspector();
  initControls();
  startAnimation();
  initAskAI();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initAssemblyComponent, { once: true });
} else {
  initAssemblyComponent();
}
