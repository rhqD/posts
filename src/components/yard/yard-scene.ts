// @ts-nocheck
// Ported from the yabai_home three.js preview. The scene is imperative by nature;
// typing every three.js call would add noise without catching real bugs.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { beijingClock, solarPosition, YARD_SITE } from './yard-solar';
import { createYardEnvironment } from './yard-environment';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { bindClimateModel } from './yard-climate';
import type { ClimateState } from './climate-state';
import { YARD_LIGHTS_URL } from './yard-assets';

export async function createYardScene(root: HTMLElement, opts: { pillClass?: string; lampClass?: string; locateClass?: string; badgeClass?: string; onClimateOpen?: () => void; onClimateReady?: (ready: boolean) => void; onDeviceChange?: (key: string, patch: Record<string, unknown>, previous: boolean | Record<string, unknown>) => void } = {}) {







const $ = (selector: string) => root.querySelector(selector) as HTMLElement;
const models = {
  light: { url: '/models/yard-web.glb', report: '/models/yard-web.report.json', label: '纯色轻量版' },

};
// glTF is Y-up: Blender (X,Y,Z) becomes (X,Z,-Y). North is +Z here.
const b = (x, y, z) => new THREE.Vector3(x, z, -y);
let renderer, scene, camera, controls, model, fullBounds;
let onResize: (() => void) | undefined;
let preparingLights = false;
let activeView = 'all', transition = null, loadId = 0, dirty = true, cameraDirty = true, dragging = false;
let sun, hemisphere;
let sunTimer;
let lastSunShadowDir = new THREE.Vector3(), hasSunShadow = false, sunShadowPending = false;
const sunEvents = new AbortController();
let floodlight = null, floodlightState = { on: false }, floodlightLens = null, pointerDown = null, floodlightProfile = null;
let spotPool = [], gatePool = [];
let interactiveObjects = [], interiorObjects = [];
let interiorShown = true;
const buildingCenter = b(4.5, 19.5, 5.5);
let climateModel: ReturnType<typeof bindClimateModel> = null;
let climateReadings: ClimateState = {};
const lampRaycaster = new THREE.Raycaster();
const NO_CAST_SHADOW = /^(Attic_Books_Merged|Attic_Props_Merged|Pond_Iris_Merged|Pond_Koi_Merged|Interior_1F_Merged|Interior_2F_Merged|Door_Numbers_Merged|Right_Garden_Lawn_Blades|Lawn_.*|Osmanthus_Pine_Bark_Mulch|West_Border_Flowers|North_Border_Delphiniums|Garden_Soil_Scanned|Pond_Water.*|.*_Glass.*)$/;
const INTERIOR_ONLY = /^(Attic_Books_Merged|Attic_Props_Merged|Attic_Furniture_Merged|Interior_2F_Merged|40477340_bookcase.*|Office_Chair.*|Desk_Leg.*|P2S_Glass)$/;
// Both this manifest and its model use content-addressed URLs. A new build
// never follows a cached fixed-name pointer from an older deployment.
const LIGHTS = await fetch(YARD_LIGHTS_URL).then(r => {
  if (!r.ok) throw new Error('模型配置暂时无法获取，请稍后重试');
  return r.json();
});
const MODEL = LIGHTS.model ?? { url: '/models/yard-web.glb', report: '/models/yard-web.report.json' };
models.light.url = MODEL.url;
models.light.report = MODEL.report;
const extraLights = Object.fromEntries(LIGHTS.groups.map(({ key, label, ...g }) => [key, { ...g, offset: new THREE.Vector3(...(g.offset ?? [])) }]));
// Lamps listed here are backed by a real device. Everything else stays a pure
// scene animation and never touches the network.
const liveDevices = new Set<string>();
const lampList = document.getElementById('lamp-list');
lampList.innerHTML = LIGHTS.groups.map(({ key, label }) =>
  `<div class="${opts.lampClass || ''}" role="group" aria-label="${label}"><button class="${opts.pillClass || 'pill'} lamp" data-light-group="${key}" role="switch" aria-checked="false" aria-label="${label}开关" disabled>${label}</button><button class="${opts.locateClass || ''}" data-lamp-view="${key}" aria-label="查看灯具：${label}" title="定位到${label}" disabled><span aria-hidden="true">↗</span></button></div>`
).join('');
// A lamp is a state object, not a boolean: fixtures differ in what they expose
// (switch only, or also brightness / colour temperature / colour). Rendering
// reads whatever is present and ignores the rest, so a new capability is an
// additive change instead of another special case.
// Every scene object that can be driven by a device carries a state object and
// a semantic type; the renderer dispatches on the type and reads whatever
// fields are present. "light" is the only renderer today.
Object.values(extraLights).forEach(group => Object.assign(group, { state: { type: 'light', on: false }, lights: [], emitters: [] }));

const boundDeviceKeys = new Set<string>();
function updateDeviceIndicators() {
  const buttons = [$('#floodlight'), ...root.querySelectorAll('[data-light-group]')];
  for (const button of buttons) {
    if (!button) continue;
    const key = button.id === 'floodlight' ? 'floodlight' : button.dataset.lightGroup;
    const bound = boundDeviceKeys.has(key);
    const live = liveDevices.has(key);
    const group = button.parentElement;
    group.dataset.device = live ? 'live' : bound ? 'bound' : 'virtual';
    button.dataset.label ||= button.getAttribute('aria-label') || button.textContent.trim();
    let badge = button.querySelector('[data-device-badge]');
    if (bound && !badge) {
      badge = document.createElement('span');
      badge.dataset.deviceBadge = '';
      badge.className = opts.badgeClass || '';
      badge.setAttribute('aria-hidden', 'true');
      badge.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="m10 13 4-4m-5 6-1 1a4 4 0 0 1-5.7-5.6l3-3a4 4 0 0 1 5.7 0m2 2 1-1a4 4 0 0 1 5.7 5.6l-3 3a4 4 0 0 1-5.7 0"/></svg>';
      button.appendChild(badge);
    }
    if (!bound && badge) badge.remove();
    const description = live ? '控制真实设备' : bound ? '已绑定真实设备，当前仅预览' : '场景预览';
    button.setAttribute('aria-label', `${button.dataset.label} · ${description}`);
    if (!button.disabled) button.title = description;
  }
}
updateDeviceIndicators();

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const presets = {
  ac: { position: b(7.55,15.22,7.06), target: b(8.82,14.61,7.34), fov: 38, portraitFov: 72, interior: true },
  waterfall: { position: new THREE.Vector3(-32, 18, -66), target: new THREE.Vector3(-57, 6, -104), fov: 44 },
  waterside: { position: b(18,-48,31), target: b(-17,16,2) },
  landscape: { position: b(32,-48,23), target: b(-7,16,7.5), fov: 42 },
  yard: { position: b(14,-8,14), target: b(4.5,4.8,1.3), noRiver: true },
  pond: { position: b(4.5,2.4,3.6), target: b(1.45,6.3,.03), noRiver: true },
  garden: { position: b(2,-1.5,6.2), target: b(7.45,4.6,1.6), noRiver: true },
  top: { position: b(4.5,3.8,21), target: b(4.5,4.5,0), noRiver: true },
  attic: { position: b(3.5,22.3,9.5), target: b(1,24.7,8.85), fov: 65, interior: true },
  lamp: { position: b(6.4,9.8,3.3), target: b(8.85,7.95,2.05), noRiver: true },
  entry: { position: b(7.5,8.3,3.1), target: b(4.5,13.12,2.35), noRiver: true },
  gate: { position: b(4.5,8.5,4.7), target: b(5.2,-.06,2.2), noRiver: true },
  terrace: { position: b(8,13.8,11.2), target: b(4.5,18,9.1) },
  atticDesk: { position: b(3.5,19.8,9.45), target: b(2.27,21.3,9.0), fov: 65, interior: true },
  atticFloor: { position: b(3.5,22.3,9.45), target: b(2.88,24.9,9.2), fov: 60, interior: true },
  balcony: { position: b(0.6,12.25,5.75), target: b(4.3,12.75,7.5), fov: 68, interior: true },
  rearDoor: { position: b(4.5,28.6,1.9), target: b(4.5,25.6,3.7), fov: 55, noRiver: true }
};
function fail(error) {
  console.error(error);
  $('#loading').hidden = false; $('#spinner').hidden = true; $('#progress').hidden = true;
  $('#load-title').textContent = '模型暂时无法打开';
  $('#load-message').textContent = `请确认已执行导出命令，并通过本地 HTTP 地址访问。${error.message || error}`;
  $('#retry').hidden = false;
}
function materialsOf(object) { return Array.isArray(object.material) ? object.material : object.material ? [object.material] : []; }
function dispose(root) {
  const geometries = new Set(), materials = new Set();
  root.traverse(o => { if (o.geometry) geometries.add(o.geometry); materialsOf(o).forEach(m => materials.add(m)); });
  geometries.forEach(g => g.dispose()); materials.forEach(m => m.dispose());
}
function selectView(name, immediate = false) {
  activeView = name;
  root.querySelectorAll('[data-view]').forEach(el => el.setAttribute('aria-pressed', String(el.dataset.view === name)));
  let preset = presets[name];
  if (name === 'all' && fullBounds) {
    const size = fullBounds.getSize(new THREE.Vector3()), center = fullBounds.getCenter(new THREE.Vector3());
    const radius = Math.max(size.x, size.y, size.z) * 1.25;
    preset = { target: center, position: center.clone().add(new THREE.Vector3(.7,.7,1).normalize().multiplyScalar(radius)) };
  }
  if (!preset) return;
  const target = preset.target.clone();
  const position = preset.position.clone().sub(target).multiplyScalar(!preset.interior && camera.aspect < .9 ? 1.35 : 1).add(target);
  camera.fov = ['landscape', 'waterside'].includes(name) ? (camera.aspect < .9 ? 58 : 42) : ((camera.aspect < .9 ? preset.portraitFov : undefined) || preset.fov || 40); camera.updateProjectionMatrix();
  controls.minDistance = preset.interior ? .2 : 1;
  controls.maxPolarAngle = Math.PI * (name === 'ac' ? .66 : .495);
  if (immediate || reducedMotion || preset.interior) { camera.position.copy(position); controls.target.copy(target); controls.update(); transition = null; }
  else transition = { from: camera.position.clone(), to: position, fromTarget: controls.target.clone(), toTarget: target, start: performance.now() };
  cameraDirty = true;
  if (!preset.interior && sunShadowPending && sun?.intensity > 0) {
    sun.shadow.needsUpdate = true;
    sunShadowPending = false;
  }
  dirty = true;
}
function resize() {
  camera.aspect = root.clientWidth / root.clientHeight; camera.updateProjectionMatrix();
  renderer.setSize(root.clientWidth, root.clientHeight); cameraDirty = true; dirty = true;
}
// Colour of a lamp given its state. Fixtures that expose colour or colour
// temperature get their own hue; the rest fall back to the warm default.
const LAMP_WARM = 0xffe6bf;
function lampColor(state) {
  if (state.color != null) return new THREE.Color(state.color);
  if (state.colorTemperature != null) {
    // eWeLink reports 0..100 from cold to warm.
    const t = THREE.MathUtils.clamp(state.colorTemperature / 100, 0, 1);
    return new THREE.Color().setHSL(0.10 - 0.03 * t, 0.45, 0.60 + 0.14 * t);
  }
  return new THREE.Color(LAMP_WARM);
}
// Intensity scales with brightness when the fixture reports it.
function lampIntensity(base, state) {
  if (!state.on) return 0;
  const b = state.brightness == null ? 1 : THREE.MathUtils.clamp(state.brightness / 100, 0, 1);
  return base * b;
}
// Fixed light pool: keeps shader light/shadow counts constant so toggling any
// combination of lamps never triggers WebGL/Metal shader recompilation.
function ensureLightPool() {
  if (!spotPool.length) {
    // 2 shadowed SpotLights dynamically leased to the 2 active spot fixtures
    // closest to the camera (e.g. atticDesk+atticFloor, balcony East+West).
    for (let i = 0; i < 2; i++) {
      const light = new THREE.SpotLight(LAMP_WARM, 0, 8, THREE.MathUtils.degToRad(80), .85, 2);
      light.castShadow = true;
      light.shadow.autoUpdate = false;
      light.shadow.needsUpdate = true;
      light.shadow.mapSize.set(512, 512);
      light.shadow.camera.near = .02;
      light.shadow.camera.far = 9;
      light.shadow.bias = -.0001;
      light.shadow.normalBias = .015;
      light.userData.owner = null;
      scene.add(light, light.target);
      spotPool.push(light);
    }
  }
  if (!gatePool.length) {
    for (let i = 0; i < 2; i++) {
      const light = new THREE.PointLight(LAMP_WARM, 0, 7, 2);
      light.castShadow = false;
      scene.add(light);
      gatePool.push(light);
    }
  }
}
function syncLightPool() {
  if (!camera || !spotPool.length) return;
  const activeSpots = [];
  for (const [key, group] of Object.entries(extraLights)) {
    if (!group.state?.on || !group.fixtures?.length) continue;
    if (key === 'gate') continue;
    const color = lampColor(group.state);
    const intensity = lampIntensity(group.intensity, group.state);
    for (const fixture of group.fixtures) {
      activeSpots.push({
        id: fixture.id,
        fixture,
        color,
        intensity,
        distSq: fixture.position.distanceToSquared(camera.position),
      });
    }
  }
  activeSpots.sort((a, b) => a.distSq - b.distSq);

  // Keep existing shadowed-slot ownership stable when still active so shadows
  // don't needlessly re-render as the user orbits the camera.
  const chosen = activeSpots.slice(0, spotPool.length);
  const assigned = new Array(spotPool.length).fill(null);
  const remaining = [];
  for (const item of chosen) {
    const existing = spotPool.findIndex((l, idx) => !assigned[idx] && l.userData.owner === item.id);
    if (existing >= 0) assigned[existing] = item;
    else remaining.push(item);
  }
  // Prefer shadowed slots (0..1) for newly turned-on fixtures.
  for (const item of remaining) {
    const slot = assigned.findIndex(v => v === null);
    if (slot >= 0) assigned[slot] = item;
  }
  for (let i = 0; i < spotPool.length; i++) {
    const light = spotPool[i];
    const item = assigned[i];
    if (!item) {
      light.intensity = 0;
      light.userData.owner = null;
      continue;
    }
    const switched = light.userData.owner !== item.id;
    light.intensity = item.intensity;
    light.color.copy(item.color);
    if (switched) {
      const f = item.fixture;
      light.position.copy(f.position);
      light.target.position.copy(f.target);
      light.target.updateMatrixWorld();
      light.distance = f.range;
      light.angle = f.angle;
      light.penumbra = f.penumbra;
      light.userData.owner = item.id;
      if (light.castShadow) {
        light.shadow.camera.far = f.range;
        light.shadow.camera.updateProjectionMatrix();
        light.shadow.needsUpdate = true;
      }
    }
  }

  const gate = extraLights.gate;
  const gateOn = Boolean(gate?.state?.on && gate?.fixtures?.length);
  const gateColor = gateOn ? lampColor(gate.state) : null;
  const gateIntensity = gateOn ? lampIntensity(gate.intensity, gate.state) : 0;
  for (let i = 0; i < gatePool.length; i++) {
    const light = gatePool[i];
    const fixture = gate?.fixtures?.[i];
    if (gateOn && fixture) {
      light.position.copy(fixture.position);
      light.distance = fixture.range;
      light.color.copy(gateColor);
      light.intensity = gateIntensity;
    } else {
      light.intensity = 0;
    }
  }
}
function renderFloodlight() {
  const state = floodlightState;
  $('#floodlight').setAttribute('aria-checked', String(state.on));
  if (floodlight) {
    floodlight.visible = true;
    floodlight.intensity = lampIntensity(LIGHTS.floodlight.intensity, state);
    floodlight.color.copy(lampColor(state));
  }
  if (floodlightLens) materialsOf(floodlightLens).forEach(m => {
    m.color.set(state.on ? 0xffedc9 : 0xc1c7c7);
    if (state.on) m.emissive.copy(lampColor(state)); else m.emissive.set(0x000000);
    m.emissiveIntensity = state.on ? 3 : 0;
  });
  dirty = true;
}

function rectangularLightProfile() {
  // Continuous rectangular falloff with a dim, broad spill component.
  // No flat bright plateau or sharp rectangle-to-black transition.
  const size = 256, pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const horizontal = Math.abs((x + .5) / size * 2 - 1);
    const vertical = Math.abs((y + .5) / size * 2 - 1);
    const core = Math.exp(-.5 * ((horizontal / .45) ** 4 + (vertical / .26) ** 4));
    const spill = .10 * Math.exp(-.5 * ((horizontal / .72) ** 2 + (vertical / .48) ** 2));
    const coneFade = 1 - THREE.MathUtils.smoothstep(Math.hypot(horizontal, vertical), .8, 1);
    const mask = (core + spill) / 1.10 * coneFade;
    const i = (y * size + x) * 4;
    pixels[i] = pixels[i + 1] = pixels[i + 2] = Math.round(mask * 255); pixels[i + 3] = 255;
  }
  const texture = new THREE.DataTexture(pixels, size, size);
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}
function bindFloodlight() {
  if (floodlight) { scene.remove(floodlight, floodlight.target); floodlight.dispose(); floodlight = null; }
  floodlightLens = model.getObjectByName(LIGHTS.floodlight.lens);
  const housing = model.getObjectByName(LIGHTS.floodlight.housing);
  const available = Boolean(floodlightLens && housing);
  $('#floodlight').disabled = !available;
  $('#floodlight-view').disabled = !available;
  if (!available) return;
  // Clone only the lens so changing emission never affects shared materials.
  floodlightLens.material = Array.isArray(floodlightLens.material) ? floodlightLens.material.map(m => m.clone()) : floodlightLens.material.clone();
  model.updateMatrixWorld(true);
  const lensPosition = floodlightLens.getWorldPosition(new THREE.Vector3());
  const direction = lensPosition.clone().sub(housing.getWorldPosition(new THREE.Vector3())).normalize();
  // Derive direction from exported fixture positions; no duplicated wall coordinates.
  // The cone encloses a wider rectangular profile; the map defines its edges.
  floodlight = new THREE.SpotLight(0xffe1ae, 0, 12, THREE.MathUtils.degToRad(45), 0, 2);
  floodlightProfile ||= rectangularLightProfile();
  floodlight.map = floodlightProfile;
  floodlight.position.copy(lensPosition).addScaledVector(direction, .015);
  floodlight.target.position.copy(floodlight.position).addScaledVector(direction, 12);
  floodlight.visible = true;
  floodlight.castShadow = true;
  floodlight.shadow.autoUpdate = false; floodlight.shadow.needsUpdate = true;
  floodlight.shadow.mapSize.set(1024, 1024);
  floodlight.shadow.camera.near = .025; floodlight.shadow.camera.far = 12;
  floodlight.shadow.bias = -.0001; floodlight.shadow.normalBias = .015;
  scene.add(floodlight, floodlight.target);
  renderFloodlight();
}
function renderLightDevice(key) {
  const group = extraLights[key];
  const state = group.state;
  const button = $(`[data-light-group="${key}"]`);
  button.setAttribute('aria-checked', String(state.on));
  group.emitters.forEach(mesh => materialsOf(mesh).forEach(m => {
    m.color.set(state.on ? 0xffedcf : 0xc9cece);
    if (state.on) m.emissive.copy(lampColor(state)); else m.emissive.set(0x000000);
    m.emissiveIntensity = state.on ? 2.3 : 0;
  }));
  syncLightPool();
  dirty = true;
}
// Renderers keyed by device type. Adding a device kind means adding one entry
// here, not threading another branch through the click and sync paths.
const RENDERERS = {
  light: (key) => renderLightDevice(key),
};
function renderDevice(key) {
  const group = extraLights[key];
  if (!group) return;
  (RENDERERS[group.state.type] || RENDERERS.light)(key);
}
// Registry of scene objects a device can drive. Keyed by the same key the
// binding table uses. The floodlight lives outside extraLights, and this is what
// keeps that fact from leaking into every caller.
const DEVICES = {};
function registerDevice(key, get, set, render) {
  DEVICES[key] = { get, set, render };
  return key;
}
function setDeviceState(key, patch) {
  const device = DEVICES[key];
  if (!device) return null;
  const previous = device.get();
  device.set({ ...previous, ...patch });
  device.render();
  return previous;
}

// Registration must come after DEVICES exists: these run at module init, and a
// const declared later would still be in its temporal dead zone.
Object.entries(extraLights).forEach(([key, group]) => registerDevice(
  key,
  () => group.state,
  (next) => { group.state = next; },
  () => renderDevice(key),
));
registerDevice(
  'floodlight',
  () => floodlightState,
  (next) => { floodlightState = next; },
  () => renderFloodlight(),
);
function bindExtraLights() {
  ensureLightPool();
  model.updateMatrixWorld(true);
  for (const light of spotPool) { light.intensity = 0; light.userData.owner = null; }
  for (const light of gatePool) { light.intensity = 0; }
  for (const [key, group] of Object.entries(extraLights)) {
    group.fixtures = [];
    group.emitters = group.meshes.map(name => model.getObjectByName(name)).filter(Boolean);
    const available = group.emitters.length === group.meshes.length;
    const groupButton = document.querySelector('[data-light-group="' + key + '"]');
    const locateButton = $(`[data-lamp-view="${key}"]`);
    if (locateButton) locateButton.disabled = !available;
    if (groupButton) { groupButton.disabled = !available; groupButton.title = available ? '' : '当前模型缺少灯具，请重新导出'; }
    if (!available) continue;
    group.emitters.forEach((mesh, idx) => {
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map(m => m.clone()) : mesh.material.clone();
      // Diffusers transmit their own lamp light instead of occluding it.
      mesh.castShadow = false;
      const bounds = new THREE.Box3().setFromObject(mesh);
      const center = bounds.getCenter(new THREE.Vector3()).add(group.offset);
      const aim = key === 'terrace' ? new THREE.Vector3(0, -4, 1.4) : new THREE.Vector3(0, -4, 0);
      group.fixtures.push({
        id: `${key}:${idx}`,
        position: center,
        target: center.clone().add(aim),
        range: group.range || 7,
        angle: group.panel ? THREE.MathUtils.degToRad(84) : key === 'terrace' ? THREE.MathUtils.degToRad(82) : THREE.MathUtils.degToRad(80),
        penumbra: group.panel ? .92 : .85,
      });
    });
    renderDevice(key);
  }
  syncLightPool();
}
function syncInteriorVisibility() {
  if (!interiorObjects.length || !camera) return;
  const want = Boolean(presets[activeView]?.interior || camera.position.distanceTo(buildingCenter) < 18);
  if (want === interiorShown) return;
  interiorShown = want;
  for (const o of interiorObjects) o.visible = want;
}
function collectInteractiveObjects() {
  const targets = new Set();
  interiorObjects = [];
  interiorShown = true;
  if (climateModel?.unit) targets.add(climateModel.unit);
  if (!model) { interactiveObjects = [...targets]; return; }
  model.traverse(o => {
    if (o.isMesh && (INTERIOR_ONLY.test(o.name) || (o.parent && INTERIOR_ONLY.test(o.parent.name)))) {
      interiorObjects.push(o);
    }
    if (o.name.startsWith('Yard_West_Floodlight')) { targets.add(o); return; }
    for (const group of Object.values(extraLights)) {
      if (o.name === group.root || group.meshes.includes(o.name) || (group.prefix && o.name.startsWith(group.prefix))) {
        targets.add(o);
        return;
      }
    }
  });
  interactiveObjects = [...targets];
}
function clickLamp(event) {
  const start = pointerDown; pointerDown = null;
  if (!start || start.dragged || start.id !== event.pointerId || Math.hypot(event.clientX - start.x, event.clientY - start.y) > 5 || !model) return;
  const rect = renderer.domElement.getBoundingClientRect();
  const pointer = new THREE.Vector2((event.clientX - rect.left) / rect.width * 2 - 1, -(event.clientY - rect.top) / rect.height * 2 + 1);
  lampRaycaster.setFromCamera(pointer, camera);
  // Fast pre-check against interactive fixtures before testing full scene occlusion.
  if (interactiveObjects.length && !lampRaycaster.intersectObjects(interactiveObjects, true).length) return;
  const hit = lampRaycaster.intersectObject(model, true)[0];
  // Use nearest visible surface: walls and other objects can occlude the lamp.
  if (!hit) return;
  if (climateModel) {
    let object = hit.object;
    while (object && object !== model) {
      if (object === climateModel.unit) { opts.onClimateOpen?.(); return; }
      object = object.parent;
    }
  }
  if (hit.object.name.startsWith('Yard_West_Floodlight')) {
    const previous = setDeviceState('floodlight', { on: !floodlightState.on });
    if (liveDevices.has('floodlight')) opts.onDeviceChange?.('floodlight', { on: floodlightState.on }, previous);
    return;
  }
  for (const [key, group] of Object.entries(extraLights)) {
    let object = hit.object;
    while (object && object !== model) {
      if (object.name === group.root || group.meshes.includes(object.name) || (group.prefix && object.name.startsWith(group.prefix))) {
        {
          const previous = setDeviceState(key, { on: !group.state.on });
          if (liveDevices.has(key)) opts.onDeviceChange?.(key, { on: group.state.on }, previous);
        }
        return;
      }
      object = object.parent;
    }
  }
}
function applySun(instant = new Date()) {
  const { elevation, azimuth, direction: coordinates } = solarPosition(instant);
  const direction = new THREE.Vector3(...coordinates);
  const daylight = THREE.MathUtils.smoothstep(direction.y, 0, .4);
  const warmth = THREE.MathUtils.smoothstep(direction.y, 0, .65);
  sun.position.copy(sun.target.position).addScaledVector(direction, 55);
  sun.intensity = 2.6 * daylight;
  const sunMoved = !hasSunShadow || direction.angleTo(lastSunShadowDir) > THREE.MathUtils.degToRad(.25);
  if (sun.intensity > 0 && sunMoved) {
    lastSunShadowDir.copy(direction);
    hasSunShadow = true;
    if (dragging || presets[activeView]?.interior) sunShadowPending = true;
    else { sun.shadow.needsUpdate = true; sunShadowPending = false; }
  }
  sun.color.set(0xffa563).lerp(new THREE.Color(0xfff1d9), warmth);
  hemisphere.intensity = .2 + daylight * .9;
  hemisphere.color.set(0x60758e).lerp(new THREE.Color(0xd9efff), daylight);
  hemisphere.groundColor.set(0x25313a).lerp(new THREE.Color(0xb2ad76), daylight);
  scene.environmentIntensity = .06 + daylight * .39;
  const twilight = THREE.MathUtils.smoothstep(elevation, -12, 0);
  scene.background.set(0x101c2b).lerp(new THREE.Color(0x8f9a9b), twilight)
    .lerp(new THREE.Color(0x86c7ee), THREE.MathUtils.smoothstep(elevation, 0, 20));
  scene.fog?.color.copy(scene.background);
  document.documentElement.style.setProperty('--yard-sky', `#${scene.background.getHexString()}`);
  window.dispatchEvent(new Event('yard-sky-change'));
  const clock = beijingClock(instant);
  $('#sun-clock').textContent = `${clock.date} ${clock.time}`;
  $('#sun-clock').dateTime = instant.toISOString();
  $('#sun-position').textContent = elevation > 0
    ? `方位 ${azimuth.toFixed(1)}° · 高度 ${elevation.toFixed(1)}°`
    : elevation > -12 ? '晨昏 · 太阳在地平线下' : '夜间 · 太阳在地平线下';
  window.yardSunState = { mode: 'live', timestamp: instant.toISOString(), site: YARD_SITE, elevation, azimuth, direction: coordinates, intensity: sun.intensity };
  dirty = true;
}
function bindSunTime() {
  const signal = sunEvents.signal;
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) applySun(new Date());
  }, { signal });
  // Recompute from the wall clock, never accumulate frame deltas or drift.
  sunTimer = window.setInterval(() => {
    if (!document.hidden) applySun(new Date());
  }, 10_000);
}
async function loadModel(key) {
  const id = ++loadId, descriptor = models[key];
  $('#loading').hidden = false; $('#spinner').hidden = false; $('#progress').hidden = false; $('#retry').hidden = true;
  $('#load-title').textContent = '正在打开院子'; $('#load-message').textContent = '读取模型与几何数据…';
  $('#progress-fill').style.width = '0%';
  $('#floodlight').disabled = true;
  opts.onClimateReady?.(false);
  const reportPromise = fetch(descriptor.report).then(r => r.ok ? r.json() : null).catch(() => null);
  try {
    const gltf = await new Promise((resolve, reject) => loader.load(descriptor.url, resolve, e => {
      if (id !== loadId) return;
      if (e.lengthComputable) { const progress = Math.round(e.loaded/e.total*100); $('#progress-fill').style.width = progress+'%'; $('#load-message').textContent = progress === 100 ? '模型已下载，正在解码…' : `正在读取 ${progress}%`; }
    }, reject));
    if (id !== loadId) { dispose(gltf.scene); return; }
    preparingLights = true;
    climateModel?.dispose();
    climateModel = null;
    if (model) { scene.remove(model); dispose(model); }
    model = gltf.scene;
    model.traverse(o => {
      if (o.isMesh) {
        const mats = materialsOf(o);
        const transparent = mats.some(m => m.transparent);
        const skipShadow = transparent || NO_CAST_SHADOW.test(o.name) || (o.parent && NO_CAST_SHADOW.test(o.parent.name));
        o.castShadow = !skipShadow;
        o.receiveShadow = true;
        mats.forEach(m => { m.wireframe = false; });
      }
    });
    scene.add(model);
    climateModel = bindClimateModel(model);
    climateModel?.update(climateReadings);
    opts.onClimateReady?.(Boolean(climateModel));
    bindFloodlight();
    bindExtraLights();
    collectInteractiveObjects();
    updateDeviceIndicators();
    // Compile the fixed light-pool shaders once behind the loading overlay and
    // run one render so GPU/Metal pipeline states are warm before first click.
    $('#load-message').textContent = '正在准备灯光与静态阴影…';
    await renderer.compileAsync(scene, camera);
    if (id !== loadId) return;
    sun.shadow.needsUpdate = sun.intensity > 0;
    sunShadowPending = false;
    renderer.render(scene, camera);
    renderer.domElement.dataset.shaderPrograms = String(renderer.info.programs.length);
    preparingLights = false;
    cameraDirty = true;
    dirty = true;
    // Frame the building rather than any outlying interior prop.
    const building = model.getObjectByName('____15') || model;
    fullBounds = new THREE.Box3().setFromObject(building);
    // The overview needs the model bounds, which only exist after loading.
    if (activeView === 'all') selectView('all', true);
    const report = await reportPromise;
    if (id !== loadId) return;
    let triangles = report?.glb?.triangles;
    if (!triangles) { triangles = 0; model.traverse(o => { if (o.isMesh) triangles += (o.geometry.index?.count || o.geometry.attributes.position.count)/3; }); }
    $('#loading').hidden = true;
    window.yardPreviewState = { loaded: true, model: key, manifestUrl: YARD_LIGHTS_URL, modelUrl: descriptor.url, modelHash: MODEL.hash, climateAvailable: Boolean(climateModel), triangles, images: report?.glb?.images, error: null };
  } catch (error) { if (id === loadId) { preparingLights = false; window.yardPreviewState = { loaded:false, error:String(error) }; fail(error); } }
}
let loader, landscape, draco, environmentTarget;
try {
  renderer = new THREE.WebGLRenderer({ antialias:true, alpha:false, powerPreference:'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.5)); renderer.setSize(root.clientWidth, root.clientHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.02;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  $('#stage').appendChild(renderer.domElement);
  renderer.domElement.addEventListener('pointerdown', e => { pointerDown = e.button === 0 && e.isPrimary ? { x: e.clientX, y: e.clientY, id: e.pointerId } : null; });
  renderer.domElement.addEventListener('pointermove', e => { if (pointerDown && Math.hypot(e.clientX - pointerDown.x, e.clientY - pointerDown.y) > 5) pointerDown.dragged = true; });
  renderer.domElement.addEventListener('pointerup', clickLamp);
  renderer.domElement.addEventListener('pointercancel', () => { pointerDown = null; });
  scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(40, root.clientWidth / root.clientHeight, .05, 250);
  controls = new OrbitControls(camera,renderer.domElement); controls.enableDamping = true; controls.dampingFactor = .075;
  controls.minDistance = 1; controls.maxDistance = 100; controls.maxPolarAngle = Math.PI*.495;
  controls.addEventListener('change', () => { cameraDirty = true; dirty = true; });
  controls.addEventListener('start', () => { transition = null; dragging = true; });
  controls.addEventListener('end', () => {
    dragging = false;
    if (sunShadowPending && !presets[activeView]?.interior && sun?.intensity > 0) {
      sun.shadow.needsUpdate = true;
      sunShadowPending = false;
      dirty = true;
    }
  });
  hemisphere = new THREE.HemisphereLight(0xe4ebef,0xafa48a,1.15); scene.add(hemisphere);
  const environment = new RoomEnvironment(); const pmrem = new THREE.PMREMGenerator(renderer);
  environmentTarget = pmrem.fromScene(environment,.04);
  scene.environment = environmentTarget.texture;
  environment.dispose(); pmrem.dispose(); scene.environmentIntensity = .45;
  sun = new THREE.DirectionalLight(0xfff1d9,3.1); sun.target.position.copy(b(4.5,4.5,0)); sun.castShadow = true;
  sun.shadow.mapSize.set(2048,2048); Object.assign(sun.shadow.camera,{left:-19,right:19,top:19,bottom:-19,near:1,far:90});
  sun.shadow.autoUpdate = false; sun.shadow.needsUpdate = true;
  sun.shadow.bias = -.00015; sun.shadow.normalBias = .025; scene.add(sun,sun.target);
  scene.background = new THREE.Color();
  scene.fog = new THREE.FogExp2(0x86c7ee, .0025);
  applySun(); bindSunTime();
  landscape = createYardEnvironment();
  scene.add(landscape.group);
  draco = new DRACOLoader(); draco.setDecoderPath('/yard/draco/'); draco.setWorkerLimit(2);
  loader = new GLTFLoader(); loader.setDRACOLoader(draco);
  let previous = performance.now(), waterElapsed = 0;
  const viewFrustum = new THREE.Frustum();
  const viewProjection = new THREE.Matrix4();
  let climateVisible = false, riverVisible = false, waterfallVisible = false;
  renderer.setAnimationLoop(now => {
    const delta = Math.min((now-previous)/1000,.1); previous = now;
    if (transition) {
      const t = Math.min(1,(now-transition.start)/650), e = t*t*(3-2*t);
      camera.position.lerpVectors(transition.from,transition.to,e); controls.target.lerpVectors(transition.fromTarget,transition.toTarget,e);
      cameraDirty = true; dirty = true; if (t === 1) transition = null;
    }
    const changed = controls.update(delta);
    if (cameraDirty || changed) {
      camera.updateMatrixWorld();
      viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      viewFrustum.setFromProjectionMatrix(viewProjection);
      climateVisible = Boolean(climateModel && viewFrustum.intersectsObject(climateModel.unit));
      const exterior = !presets[activeView]?.interior && !presets[activeView]?.noRiver;
      riverVisible = exterior && landscape.isRiverVisible(viewFrustum);
      waterfallVisible = exterior && landscape.isWaterfallVisible(viewFrustum);
      syncInteriorVisibility();
      syncLightPool();
      cameraDirty = false;
    }
    if (!preparingLights && climateModel) {
      const visible = !document.hidden && climateVisible;
      if (climateModel.animate(now, delta, reducedMotion, visible)) dirty = true;
    }
    if (!reducedMotion && !document.hidden && (riverVisible || waterfallVisible)) {
      waterElapsed += delta;
      if (waterElapsed >= .05) {
        if (riverVisible) landscape.advanceRiver(waterElapsed);
        if (waterfallVisible) landscape.advanceWaterfall(waterElapsed);
        dirty = true;
        waterElapsed = 0;
      }
    } else {
      waterElapsed = 0;
    }
    if (!preparingLights && (dirty || changed)) {
      renderer.render(scene,camera);
      const programs = String(renderer.info.programs.length);
      if (renderer.domElement.dataset.shaderPrograms !== programs) renderer.domElement.dataset.shaderPrograms = programs;
      dirty = false;
    }
  });
  onResize = () => resize();
  window.addEventListener('resize', onResize);
  root.querySelectorAll('[data-view]').forEach(button => button.addEventListener('click',()=>selectView(button.dataset.view)));
  $('#reset').addEventListener('click',()=>selectView(activeView));
  root.querySelectorAll('[data-lamp-view]').forEach(button => button.addEventListener('click', () => {
    selectView(button.dataset.lampView === 'floodlight' ? 'lamp' : button.dataset.lampView, true);
  }));
  $('#floodlight').addEventListener('click', () => {
    // Optimistic: the 3D lamp reacts immediately, then the caller either
    // confirms with the device or hands back the previous state.
    const previous = setDeviceState('floodlight', { on: !floodlightState.on });
    if (liveDevices.has('floodlight')) opts.onDeviceChange?.('floodlight', { on: floodlightState.on }, previous);
  });
  root.querySelectorAll('[data-light-group]').forEach(button => button.addEventListener('click', () => {
    const key = button.dataset.lightGroup;
    const previous = setDeviceState(key, { on: !extraLights[key].state.on });
    if (liveDevices.has(key)) opts.onDeviceChange?.(key, { on: extraLights[key].state.on }, previous);
  }));
    $('#retry').addEventListener('click',()=>loadModel('light'));
  selectView('all',true); loadModel('light');
} catch (error) { fail(error); }
  return {
    setClimateState(state: ClimateState) {
      climateReadings = { ...state };
      climateModel?.update(climateReadings);
      dirty = true;
    },
    focusClimate() { if (climateModel) selectView('ac', true); },
    // Control and read access are separate: either permission reveals the link
    // icon, while only controllable keys send commands. Authentication itself
    // is irrelevant; the service may grant device access to anonymous visitors.
    // Accepts either a bare boolean (switch-only) or a partial state object.
    applyDeviceStates(states: Record<string, boolean | Record<string, unknown>>, linkedDeviceKeys: string[] = Object.keys(states)) {
      boundDeviceKeys.clear();
      for (const key of linkedDeviceKeys) {
        if (DEVICES[key]) boundDeviceKeys.add(key);
      }
      liveDevices.clear();
      for (const [key, value] of Object.entries(states)) {
        const patch = typeof value === 'boolean' ? { on: value } : value;
        if (!DEVICES[key]) {
          // A binding that matches nothing in the scene would otherwise fail
          // silently, which reads as "the button does nothing".
          console.warn('[yard] device binding points at an unknown object:', key);
          continue;
        }
        liveDevices.add(key);
        setDeviceState(key, patch);
      }
      updateDeviceIndicators();
    },
    setDevice(key: string, patch: boolean | Record<string, unknown>) {
      setDeviceState(key, typeof patch === 'boolean' ? { on: patch } : patch);
    },
    destroy() {
      ++loadId;
      window.clearInterval(sunTimer);
      sunEvents.abort();
      renderer?.setAnimationLoop(null);
      window.removeEventListener('resize', onResize);
      controls?.dispose();
      climateModel?.dispose();
      scene?.traverse(object => { if (object.isLight) object.dispose?.(); });
      if (model) dispose(model);
      landscape?.dispose();
      environmentTarget?.dispose();
      floodlightProfile?.dispose();
      draco?.dispose();
      renderer?.dispose();
      root.querySelector('canvas')?.remove();
    },
  };
}
