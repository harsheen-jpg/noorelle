import * as THREE from 'three';

let cachedSoftwareGl: boolean | null = null;

export function detectSoftwareWebGL(): boolean {
  if (cachedSoftwareGl !== null) return cachedSoftwareGl;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) {
      cachedSoftwareGl = true;
      return true;
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    cachedSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    return cachedSoftwareGl;
  } catch {
    cachedSoftwareGl = true;
    return true;
  }
}

/**
 * Generates a high-contrast jeweller's light-tent environment map via PMREMGenerator.
 * Deep charcoal-obsidian baffles preserve rich, saturated Yellow Gold and Rose Gold midtones,
 * while razor-sharp studio softbox ribbons and point glints ignite crisp diamond fire and metal reflections.
 */
export function applyStudioEnvironment(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene
): THREE.Texture {
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x090707);

  // Deep obsidian interior dome (~68% dark) so polished metals and diamonds have authentic shadow contrast
  const domeGeo = new THREE.SphereGeometry(22, 32, 24);
  const domeMat = new THREE.MeshBasicMaterial({
    color: 0x0b0808,
    side: THREE.BackSide,
  });
  envScene.add(new THREE.Mesh(domeGeo, domeMat));

  // Subtle warm skin/travertine lower bounce so gold & rose gold keep warm under-band richness
  const floorGeo = new THREE.CircleGeometry(15, 32);
  const floorMat = new THREE.MeshBasicMaterial({ color: 0x4a3126 });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -6.5;
  envScene.add(floor);

  const addPanel = (
    w: number,
    h: number,
    pos: [number, number, number],
    lookAt: [number, number, number],
    color: number,
    intensity: number
  ) => {
    const geo = new THREE.PlaneGeometry(w, h);
    const c = new THREE.Color(color).multiplyScalar(intensity);
    const mat = new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.lookAt(lookAt[0], lookAt[1], lookAt[2]);
    envScene.add(mesh);
  };

  // Narrow crisp overhead specular ribbon (carves clean bright band highlight without bleaching)
  addPanel(5.5, 1.8, [0, 11, 2.5], [0, 0, 0], 0xffffff, 3.6);
  // Crisp key vertical studio strip (warm neutral)
  addPanel(1.35, 9.5, [8.5, 3.8, 6.2], [0, 0, 0], 0xfff5e4, 4.4);
  // Cool secondary fill ribbon opposite key
  addPanel(1.6, 8.2, [-8.8, 3.2, 4.8], [0, 0, 0], 0xddeaff, 3.2);
  // Warm champagne horizon back-rim ribbon
  addPanel(9.5, 1.2, [0, 2.0, -9.8], [0, 0, 0], 0xf5d6bc, 3.0);
  // Subtle lower warm-amber bounce strip
  addPanel(6.5, 1.4, [2.0, -4.5, 7.5], [0, 0, 0], 0xe8bfa0, 1.4);

  // Tight, intense jewel pinpoint glints at varied angles for crisp diamond table & star scintillation
  addPanel(1.05, 1.05, [3.6, 8.2, 7.4], [0, 0, 0], 0xffffff, 7.5);
  addPanel(0.95, 0.95, [-3.8, 7.4, 7.6], [0, 0, 0], 0xf2f7ff, 7.0);
  addPanel(0.85, 0.85, [0.4, 3.2, 10.2], [0, 0, 0], 0xffffff, 5.2);
  addPanel(0.9, 0.9, [5.8, -1.2, 8.2], [0, 0, 0], 0xfff2de, 4.5);
  addPanel(0.9, 0.9, [-5.6, 1.0, 8.4], [0, 0, 0], 0xe8f2ff, 4.5);

  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  pmremGenerator.compileEquirectangularShader();
  const envTexture = pmremGenerator.fromScene(envScene, 0.016).texture;
  scene.environment = envTexture;

  pmremGenerator.dispose();
  disposeObject3D(envScene);
  return envTexture;
}

export function createSoftShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      size * 0.06,
      size / 2,
      size / 2,
      size * 0.48
    );
    grad.addColorStop(0, 'rgba(30, 18, 16, 0.48)');
    grad.addColorStop(0.5, 'rgba(30, 18, 16, 0.16)');
    grad.addColorStop(1, 'rgba(30, 18, 16, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function disposeObject3D(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      geometries.add(mesh.geometry);
    }
    if (mesh.material) {
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach((m) => materials.add(m));
      } else {
        materials.add(mesh.material);
      }
    }
  });

  geometries.forEach((g) => g.dispose());
  materials.forEach((m) => m.dispose());
}
