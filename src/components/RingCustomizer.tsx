import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import { Bookmark, Camera, Eye, RotateCcw, ShoppingBag, Trash2 } from 'lucide-react';
import {
  BAND_STYLES,
  CARAT_WEIGHTS,
  DEFAULT_RING_CONFIG,
  DIAMOND_COLOR_META,
  DIAMOND_COLORS,
  DIAMOND_SHAPES,
  METAL_TYPES,
  RING_SIZES,
  SETTING_STYLES,
  calculateCustomRingPrice,
  formatInr,
} from '../data/catalog';
import { buildRingGroup, exportRingToGLB } from '../three/ringBuilder';
import {
  applyStudioEnvironment,
  createSoftShadowTexture,
  detectSoftwareWebGL,
  disposeObject3D,
} from '../three/threeUtils';
import { DiamondColor, DiamondShape, MetalType, RingConfig, SettingStyle } from '../types';

interface RingCustomizerProps {
  config: RingConfig;
  onChangeConfig: (next: RingConfig) => void;
  onTryInAR: (glbBuffer: ArrayBuffer) => void;
  onAddToBag: (config: RingConfig, priceInr: number) => void;
}

interface SavedDesign {
  id: string;
  label: string;
  config: RingConfig;
  priceInr: number;
  savedAt: number;
}

const SAVED_DESIGNS_KEY = 'noorelle_saved_designs_v1';

const METAL_SWATCHES: Record<MetalType, string> = {
  'Yellow Gold': 'linear-gradient(135deg, #F2D078 0%, #C89328 100%)',
  'White Gold': 'linear-gradient(135deg, #FAFBFD 0%, #D2D8E0 100%)',
  'Rose Gold': 'linear-gradient(135deg, #F2B5A2 0%, #BF6E58 100%)',
  Silver: 'linear-gradient(135deg, #DEE3EA 0%, #9FA9B6 100%)',
};

const DiamondColorSwatch: React.FC<{ color: DiamondColor }> = ({ color }) => {
  const meta = DIAMOND_COLOR_META[color];
  return (
    <span
      className="relative inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border shadow-inner"
      style={{ background: meta.swatchGradient, borderColor: meta.borderTint }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 20 20" className="h-4 w-4 opacity-75" fill="none">
        <polygon
          points="10,2 15.5,5.5 17.5,10 15.5,14.5 10,18 4.5,14.5 2.5,10 4.5,5.5"
          stroke={meta.facetHighlight}
          strokeWidth="0.9"
        />
        <polygon
          points="10,5.5 13.5,8 13.5,12 10,14.5 6.5,12 6.5,8"
          stroke={meta.facetHighlight}
          strokeWidth="0.7"
        />
      </svg>
    </span>
  );
};

const CutIcon: React.FC<{ shape: DiamondShape; active: boolean }> = ({ shape, active }) => {
  const stroke = active ? '#FAF8F6' : '#3F2622';
  return (
    <svg viewBox="0 0 28 28" className="h-6 w-6 shrink-0" fill="none" stroke={stroke} strokeWidth="1.4">
      {shape === 'Round' && (
        <>
          <circle cx="14" cy="14" r="9.5" />
          <polygon points="14,7.5 18.5,10 20.5,14 18.5,18 14,20.5 9.5,18 7.5,14 9.5,10" strokeWidth="1" />
        </>
      )}
      {shape === 'Oval' && (
        <>
          <ellipse cx="14" cy="14" rx="7.2" ry="10.2" />
          <ellipse cx="14" cy="14" rx="4.2" ry="6.2" strokeWidth="1" />
        </>
      )}
      {shape === 'Princess' && (
        <>
          <rect x="5.5" y="5.5" width="17" height="17" rx="1.2" />
          <rect x="9.5" y="9.5" width="9" height="9" strokeWidth="1" />
          <line x1="5.5" y1="5.5" x2="9.5" y2="9.5" strokeWidth="0.9" />
          <line x1="22.5" y1="5.5" x2="18.5" y2="9.5" strokeWidth="0.9" />
          <line x1="5.5" y1="22.5" x2="9.5" y2="18.5" strokeWidth="0.9" />
          <line x1="22.5" y1="22.5" x2="18.5" y2="18.5" strokeWidth="0.9" />
        </>
      )}
      {shape === 'Emerald' && (
        <>
          <polygon points="9,4.5 19,4.5 22,7.5 22,20.5 19,23.5 9,23.5 6,20.5 6,7.5" />
          <polygon points="10.5,8 17.5,8 19,9.5 19,18.5 17.5,20 10.5,20 9,18.5 9,9.5" strokeWidth="1" />
        </>
      )}
      {shape === 'Pear' && (
        <>
          <path d="M14 4 C14 4, 21.5 12.5, 21.5 17 C21.5 21.2, 18.1 24, 14 24 C9.9 24, 6.5 21.2, 6.5 17 C6.5 12.5, 14 4, 14 4 Z" />
          <path d="M14 8.5 C14 8.5, 18.2 14, 18.2 17 C18.2 19.3, 16.3 20.8, 14 20.8 C11.7 20.8, 9.8 19.3, 9.8 17 C9.8 14, 14 8.5, 14 8.5 Z" strokeWidth="1" />
        </>
      )}
    </svg>
  );
};

export const RingCustomizer: React.FC<RingCustomizerProps> = ({
  config,
  onChangeConfig,
  onTryInAR,
  onAddToBag,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const ringHolderRef = useRef<THREE.Group | null>(null);
  const activeRingRef = useRef<THREE.Group | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const requestRenderRef = useRef<() => void>(() => {});
  const autoRotateRef = useRef(true);
  const cameraPresetTargetRef = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>(null);

  const [autoRotate, setAutoRotate] = useState(true);
  const [exportingAr, setExportingAr] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);
  const [savedDesigns, setSavedDesigns] = useState<SavedDesign[]>(() => {
    try {
      const raw = localStorage.getItem(SAVED_DESIGNS_KEY);
      return raw ? (JSON.parse(raw) as SavedDesign[]) : [];
    } catch {
      return [];
    }
  });

  autoRotateRef.current = autoRotate;
    const activeSetting: SettingStyle = config.setting ?? 'Solitaire';
  const activeDiamondColor: DiamondColor = config.diamondColor ?? 'Classic White';
  const priceBreakdown = useMemo(() => calculateCustomRingPrice(config), [config]);

  // Initialize Three.js Studio Scene once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoft = detectSoftwareWebGL();
    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf4efe9);
    scene.fog = new THREE.Fog(0xf4efe9, 9, 22);

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.08, 100);
    camera.position.set(2.7, 2.25, 3.5);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoft,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.setPixelRatio(isSoft ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoft;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';

    const envTex = applyStudioEnvironment(renderer, scene);

    // 3-Point Studio Lighting + RectAreaLight softboxes
    const hemi = new THREE.HemisphereLight(0xf8faff, 0x3f2622, 0.55);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff6ea, 1.65);
    keyLight.position.set(3.4, 5.5, 3.6);
    if (!isSoft) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 15;
      keyLight.shadow.camera.left = -2.5;
      keyLight.shadow.camera.right = 2.5;
      keyLight.shadow.camera.top = 2.5;
      keyLight.shadow.camera.bottom = -2.5;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xebf4ff, 1.05);
    rimLight.position.set(-4, 2.6, -3);
    scene.add(rimLight);

    if (!isSoft) {
      RectAreaLightUniformsLib.init();
      const softbox = new THREE.RectAreaLight(0xffffff, 3.2, 3.4, 2.0);
      softbox.position.set(-2.4, 4.2, 2.4);
      softbox.lookAt(0, 0.4, 0);
      scene.add(softbox);
    }

    // Contact shadow plane grounded under ring
    const shadowTex = createSoftShadowTexture();
    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(3.4, 3.4),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.42,
      })
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = -1.16;
    scene.add(shadowPlane);

    // Subtle matte travertine-toned studio pedestal
    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(2.35, 2.45, 0.14, 72),
      new THREE.MeshStandardMaterial({
        color: 0xece4dc,
        roughness: 0.9,
        metalness: 0.02,
      })
    );
    pedestal.position.y = -1.25;
    pedestal.receiveShadow = !isSoft;
    scene.add(pedestal);

    // Ring display holder: rotates XZ-band into upright presentation (+Y diamond)
    const ringHolder = new THREE.Group();
    ringHolder.rotation.x = -Math.PI / 2;
    ringHolder.position.y = 0.02;
    scene.add(ringHolder);
    ringHolderRef.current = ringHolder;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoft;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.minDistance = 1.65;
    controls.maxDistance = 6.5;
    controls.maxPolarAngle = Math.PI * 0.56;
    controls.target.set(0, 0.3, 0);
    controls.autoRotate = !isSoft && autoRotateRef.current;
    controls.autoRotateSpeed = 1.1;
    controlsRef.current = controls;
    cameraRef.current = camera;

    controls.addEventListener('start', () => {
      cameraPresetTargetRef.current = null;
    });

    if (!isSoft) {
      renderer.compile(scene, camera);
    }

    let frameId = 0;
    let disposed = false;
    let lastTime = performance.now();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;

      controls.autoRotate = !isSoft && autoRotateRef.current && !cameraPresetTargetRef.current;

      if (cameraPresetTargetRef.current) {
        const { pos, target } = cameraPresetTargetRef.current;
        camera.position.x = THREE.MathUtils.damp(camera.position.x, pos.x, 7, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, pos.y, 7, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, pos.z, 7, dt);
        controls.target.lerp(target, 1 - Math.exp(-7 * dt));
        if (camera.position.distanceTo(pos) < 0.02) {
          cameraPresetTargetRef.current = null;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoft) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    requestRenderRef.current = () => {
      renderer.render(scene, camera);
    };

    tick();

    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    return () => {
      disposed = true;
      resizeObserver.disconnect();
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      controls.dispose();
      if (activeRingRef.current) {
        disposeObject3D(activeRingRef.current);
      }
      shadowTex.dispose();
      shadowPlane.geometry.dispose();
      (shadowPlane.material as THREE.Material).dispose();
      pedestal.geometry.dispose();
      (pedestal.material as THREE.Material).dispose();
      envTex.dispose();
      renderer.dispose();
    };
  }, []);

  // Rebuild 3D ring geometry & materials immediately on any selection change
  useEffect(() => {
    const holder = ringHolderRef.current;
    if (!holder) return;

    const newRing = buildRingGroup(config, { forAR: false });
    if (activeRingRef.current) {
      holder.remove(activeRingRef.current);
      disposeObject3D(activeRingRef.current);
    }
    activeRingRef.current = newRing;
    holder.add(newRing);
    requestRenderRef.current();
  }, [config]);

  const setCameraPreset = (preset: 'hero' | 'closeup' | 'top' | 'profile') => {
    if (preset === 'hero') {
      cameraPresetTargetRef.current = {
        pos: new THREE.Vector3(2.7, 2.25, 3.5),
        target: new THREE.Vector3(0, 0.3, 0),
      };
    } else if (preset === 'closeup') {
      cameraPresetTargetRef.current = {
        pos: new THREE.Vector3(1.15, 2.15, 1.35),
        target: new THREE.Vector3(0, 1.15, 0),
      };
    } else if (preset === 'top') {
      cameraPresetTargetRef.current = {
        pos: new THREE.Vector3(0.01, 4.1, 0.25),
        target: new THREE.Vector3(0, 0.9, 0),
      };
    } else {
      cameraPresetTargetRef.current = {
        pos: new THREE.Vector3(4.0, 0.55, 0.2),
        target: new THREE.Vector3(0, 0.3, 0),
      };
    }
  };

  const handleResetDesign = () => {
    onChangeConfig({ ...DEFAULT_RING_CONFIG });
    setCameraPreset('hero');
    setSaveFeedback('Design reset to Atelier default');
    window.setTimeout(() => setSaveFeedback(null), 2200);
  };

  const handleSaveDesign = () => {
    const label = `${config.carat} ct ${config.shape} (${activeDiamondColor}) · ${activeSetting} · ${config.metal}`;
    const entry: SavedDesign = {
      id: `design-${Date.now()}`,
      label,
      config: { ...config, setting: activeSetting, diamondColor: activeDiamondColor },
      priceInr: priceBreakdown.totalPrice,
      savedAt: Date.now(),
    };
    const next = [entry, ...savedDesigns].slice(0, 5);
    setSavedDesigns(next);
    try {
      localStorage.setItem(SAVED_DESIGNS_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors cleanly
    }
    setSaveFeedback('Saved bespoke design');
    window.setTimeout(() => setSaveFeedback(null), 2400);
  };

  const handleDeleteSaved = (id: string) => {
    const next = savedDesigns.filter((d) => d.id !== id);
    setSavedDesigns(next);
    try {
      localStorage.setItem(SAVED_DESIGNS_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  };

  const handleLaunchAR = async () => {
    try {
      setExportingAr(true);
      const arRing = buildRingGroup(config, { forAR: true });
      const glbBuffer = await exportRingToGLB(arRing);
      disposeObject3D(arRing);
      onTryInAR(glbBuffer);
    } finally {
      setExportingAr(false);
    }
  };

  const visibleBands = useMemo(() => {
    if (BAND_STYLES.includes(config.band)) {
      return BAND_STYLES;
    }
    return [...BAND_STYLES, config.band];
  }, [config.band]);

  return (
    <section className="mx-auto max-w-[1440px] px-4 py-8 sm:px-8 lg:px-12">
      <div className="mb-8 flex flex-col justify-between gap-4 border-b border-[#3F2622]/15 pb-6 md:flex-row md:items-end">
        <div>
          <p className="text-xs font-medium tracking-[0.2em] text-[#3F2622]/70 uppercase">
            Bespoke Atelier · Real-Time 3D Studio
          </p>
          <h1 className="mt-2 font-serif text-3xl font-medium tracking-tight text-[#1E1513] sm:text-4xl lg:text-5xl">
            Design Your Own Ring
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {saveFeedback && (
            <span className="text-xs font-medium text-[#23533A]">{saveFeedback}</span>
          )}
          <button
            onClick={handleResetDesign}
            className="inline-flex items-center gap-1.5 border border-[#3F2622]/25 bg-white px-3.5 py-2 text-xs font-medium text-[#3F2622] transition-colors hover:border-[#3F2622] hover:bg-[#FAF8F6] whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Design
          </button>
          <button
            onClick={handleSaveDesign}
            className="inline-flex items-center gap-1.5 border border-[#3F2622]/25 bg-white px-3.5 py-2 text-xs font-medium text-[#3F2622] transition-colors hover:border-[#3F2622] hover:bg-[#EBC9BA]/30 whitespace-nowrap"
          >
            <Bookmark className="h-3.5 w-3.5" />
            Save Design
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Interactive 3D Viewport */}
        <div className="lg:col-span-7">
          <div className="relative aspect-[4/3] w-full overflow-hidden border border-[#3F2622]/15 bg-[#F4EFE9] lg:aspect-auto lg:h-[670px]">
            <div ref={mountRef} className="h-full w-full cursor-grab active:cursor-grabbing" />

            {/* Top-left subtle spec readout */}
            <div className="pointer-events-none absolute top-4 left-4 border border-[#3F2622]/10 bg-[#FAF8F6]/90 px-3.5 py-2 text-xs font-medium text-[#3F2622]">
              <span>
                {config.carat} ct {config.shape} · {activeDiamondColor} · {activeSetting} ·{' '}
                {config.metal} · {config.band}
              </span>
            </div>

            {/* Bottom Unified Viewport Dock */}
            <div className="absolute bottom-4 left-1/2 flex max-w-[94%] -translate-x-1/2 items-center gap-1 overflow-x-auto border border-[#3F2622]/15 bg-[#FAF8F6]/95 p-1.5 shadow-sm">
              <button
                onClick={() => setCameraPreset('hero')}
                className="px-3 py-1.5 text-xs font-medium text-[#3F2622] transition-colors hover:bg-[#EBC9BA]/45 whitespace-nowrap"
              >
                3/4 View
              </button>
              <button
                onClick={() => setCameraPreset('closeup')}
                className="px-3 py-1.5 text-xs font-medium text-[#3F2622] transition-colors hover:bg-[#EBC9BA]/45 whitespace-nowrap"
              >
                Macro Close-Up
              </button>
              <button
                onClick={() => setCameraPreset('top')}
                className="px-3 py-1.5 text-xs font-medium text-[#3F2622] transition-colors hover:bg-[#EBC9BA]/45 whitespace-nowrap"
              >
                Crown Top
              </button>
              <button
                onClick={() => setCameraPreset('profile')}
                className="px-3 py-1.5 text-xs font-medium text-[#3F2622] transition-colors hover:bg-[#EBC9BA]/45 whitespace-nowrap"
              >
                Profile
              </button>
              <span className="h-4 w-px shrink-0 bg-[#3F2622]/15" aria-hidden="true" />
              <button
                onClick={() => setAutoRotate((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  autoRotate
                    ? 'bg-[#3F2622] text-[#FAF8F6]'
                    : 'text-[#3F2622] hover:bg-[#EBC9BA]/45'
                }`}
              >
                <RotateCcw className="h-3 w-3" />
                {autoRotate ? 'Spinning' : 'Paused'}
              </button>
            </div>
          </div>

          {/* Saved Designs Recall Bar */}
          {savedDesigns.length > 0 && (
            <div className="mt-4 border border-[#3F2622]/12 bg-white p-4">
              <p className="text-[11px] font-medium tracking-[0.16em] text-[#3F2622]/65 uppercase">
                Saved Atelier Designs
              </p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {savedDesigns.map((item) => (
                  <div
                    key={item.id}
                    className="inline-flex items-center border border-[#3F2622]/20 bg-[#FAF8F6] text-xs"
                  >
                    <button
                      onClick={() => onChangeConfig({ ...item.config })}
                      className="px-3 py-1.5 font-medium text-[#1E1513] hover:bg-[#EBC9BA]/35"
                    >
                      {item.label} · {formatInr(item.priceInr)}
                    </button>
                    <button
                      onClick={() => handleDeleteSaved(item.id)}
                      aria-label={`Remove saved ${item.label}`}
                      className="border-l border-[#3F2622]/15 px-2 py-1.5 text-[#3F2622]/60 hover:text-[#7A1F28]"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Specification & Customization Controls */}
        <div className="flex flex-col justify-between gap-6 border border-[#3F2622]/15 bg-white p-6 sm:p-8 lg:col-span-5">
          <div className="space-y-5">
            {/* 1. Diamond Shape */}
            <div>
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium tracking-[0.15em] text-[#3F2622]/70 uppercase">
                  1. Diamond Shape
                </label>
                <span className="text-xs font-medium text-[#1E1513]">{config.shape}</span>
              </div>
              <div className="mt-2 grid grid-cols-5 gap-2">
                {DIAMOND_SHAPES.map((shape) => {
                  const active = config.shape === shape;
                  return (
                    <button
                      key={shape}
                      onClick={() => onChangeConfig({ ...config, shape })}
                      className={`flex flex-col items-center justify-center gap-1.5 border py-2.5 px-1 text-xs font-medium transition-colors ${
                        active
                          ? 'border-[#3F2622] bg-[#3F2622] text-[#FAF8F6]'
                          : 'border-[#3F2622]/15 bg-[#FAF8F6] text-[#3F2622] hover:border-[#3F2622]/50'
                      }`}
                    >
                      <CutIcon shape={shape} active={active} />
                      <span className="max-w-full truncate">{shape}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. Carat Weight */}
            <div>
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium tracking-[0.15em] text-[#3F2622]/70 uppercase">
                  2. Carat Weight
                </label>
                <span className="text-xs font-medium text-[#1E1513] tabular-nums">
                  {config.carat.toFixed(1)} ct · E–VVS2 IGI
                </span>
              </div>
              <div className="mt-2 grid grid-cols-4 gap-2">
                {CARAT_WEIGHTS.map((carat) => {
                  const active = config.carat === carat;
                  return (
                    <button
                      key={carat}
                      onClick={() => onChangeConfig({ ...config, carat })}
                      className={`border py-2.5 text-sm font-medium tabular-nums transition-colors ${
                        active
                          ? 'border-[#3F2622] bg-[#3F2622] text-[#FAF8F6]'
                          : 'border-[#3F2622]/15 bg-[#FAF8F6] text-[#1E1513] hover:border-[#3F2622]/50'
                      }`}
                    >
                      {carat} ct
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3. Diamond Colour */}
            <div>
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-medium tracking-[0.15em] text-[#3F2622]/70 uppercase">
                  3. Diamond Colour
                </label>
                <span className="truncate text-xs font-medium text-[#1E1513]">
                  {activeDiamondColor} · {DIAMOND_COLOR_META[activeDiamondColor].subtitle}
                </span>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
                {DIAMOND_COLORS.map((dColor) => {
                  const active = activeDiamondColor === dColor;
                  const meta = DIAMOND_COLOR_META[dColor];
                  return (
                    <button
                      key={dColor}
                      type="button"
                      title={meta.subtitle}
                      onClick={() => onChangeConfig({ ...config, diamondColor: dColor })}
                      className={`flex items-center gap-2 border px-2.5 py-2 text-left transition-colors ${
                        active
                          ? 'border-[#3F2622] bg-[#3F2622] text-[#FAF8F6]'
                          : 'border-[#3F2622]/15 bg-[#FAF8F6] text-[#1E1513] hover:border-[#3F2622]/50'
                      }`}
                    >
                      <DiamondColorSwatch color={dColor} />
                      <div className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-medium">{dColor}</span>
                        <span
                          className={`block truncate text-[10px] tabular-nums ${
                            active ? 'text-[#EBC9BA]' : 'text-[#3F2622]/60'
                          }`}
                        >
                          {meta.priceAddon === 0 ? 'Included' : `+${formatInr(meta.priceAddon)}`}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 4. Precious Metal */}
            <div>
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium tracking-[0.15em] text-[#3F2622]/70 uppercase">
                  4. Precious Metal
                </label>
                <span className="text-xs font-medium text-[#1E1513]">{config.metal}</span>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {METAL_TYPES.map((metal) => {
                  const active = config.metal === metal;
                  return (
                    <button
                      key={metal}
                      onClick={() => onChangeConfig({ ...config, metal })}
                      className={`flex items-center gap-2 border px-3 py-2.5 text-left text-xs font-medium transition-colors ${
                        active
                          ? 'border-[#3F2622] bg-[#3F2622] text-[#FAF8F6]'
                          : 'border-[#3F2622]/15 bg-[#FAF8F6] text-[#1E1513] hover:border-[#3F2622]/50'
                      }`}
                    >
                      <span
                        className="h-4 w-4 shrink-0 rounded-full border border-black/15"
                        style={{ background: METAL_SWATCHES[metal] }}
                      />
                      <span className="truncate">{metal.replace(' Gold', '')}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 5. Band Style */}
            <div>
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium tracking-[0.15em] text-[#3F2622]/70 uppercase">
                  5. Band Style
                </label>
                <span className="text-xs font-medium text-[#1E1513]">{config.band}</span>
              </div>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {visibleBands.map((band) => {
                  const active = config.band === band;
                  return (
                    <button
                      key={band}
                      onClick={() => onChangeConfig({ ...config, band })}
                      className={`border px-3 py-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                        active
                          ? 'border-[#3F2622] bg-[#3F2622] text-[#FAF8F6]'
                          : 'border-[#3F2622]/15 bg-[#FAF8F6] text-[#1E1513] hover:border-[#3F2622]/50'
                      }`}
                    >
                      {band}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 6. Setting Architecture */}
            <div>
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium tracking-[0.15em] text-[#3F2622]/70 uppercase">
                  6. Setting Architecture
                </label>
                <span className="text-xs font-medium text-[#1E1513]">{activeSetting}</span>
              </div>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {SETTING_STYLES.map((setting) => {
                  const active = activeSetting === setting;
                  return (
                    <button
                      key={setting}
                      onClick={() => onChangeConfig({ ...config, setting })}
                      className={`border px-3 py-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                        active
                          ? 'border-[#3F2622] bg-[#3F2622] text-[#FAF8F6]'
                          : 'border-[#3F2622]/15 bg-[#FAF8F6] text-[#1E1513] hover:border-[#3F2622]/50'
                      }`}
                    >
                      {setting}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 7. Ring Size & Inside Engraving */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="text-xs font-medium tracking-[0.12em] text-[#3F2622]/70 uppercase">
                  Ring Size (IN / US)
                </label>
                <select
                  value={config.ringSize}
                  onChange={(e) => onChangeConfig({ ...config, ringSize: Number(e.target.value) })}
                  className="mt-1.5 w-full border border-[#3F2622]/20 bg-[#FAF8F6] px-3 py-2 text-sm text-[#1E1513] focus:border-[#3F2622] focus:outline-none"
                >
                  {RING_SIZES.map((s) => (
                    <option key={s.inSize} value={s.inSize}>
                      IN {s.inSize} (US {s.usSize} · {s.diameterMm} mm)
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-medium tracking-[0.12em] text-[#3F2622]/70 uppercase">
                  Inside Engraving
                </label>
                <input
                  type="text"
                  maxLength={18}
                  placeholder="Optional initials"
                  value={config.engraving ?? ''}
                  onChange={(e) => onChangeConfig({ ...config, engraving: e.target.value })}
                  className="mt-1.5 w-full border border-[#3F2622]/20 bg-[#FAF8F6] px-3 py-2 text-sm text-[#1E1513] placeholder:text-[#3F2622]/40 focus:border-[#3F2622] focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Pricing Breakdown & Primary CTAs */}
          <div className="border-t border-[#3F2622]/15 pt-5">
            <div className="space-y-1.5 text-xs text-[#3F2622]/75">
              <div className="flex justify-between">
                <span>
                  {config.carat} ct {config.shape} CVD Lab-Grown Diamond
                </span>
                <span className="tabular-nums">{formatInr(priceBreakdown.stonePrice)}</span>
              </div>
              <div className="flex justify-between">
                <span>
                  Diamond Colour · {activeDiamondColor} (
                  {DIAMOND_COLOR_META[activeDiamondColor].subtitle})
                </span>
                <span className="tabular-nums">
                  {priceBreakdown.colorPrice === 0
                    ? 'Included'
                    : formatInr(priceBreakdown.colorPrice)}
                </span>
              </div>
              <div className="flex justify-between">
                <span>
                  {config.metal} · {config.band} · {activeSetting} Setting · Size {config.ringSize}
                </span>
                <span className="tabular-nums">{formatInr(priceBreakdown.settingPrice)}</span>
              </div>
            </div>

            <div className="mt-3 flex items-baseline justify-between border-t border-[#3F2622]/10 pt-3">
              <span className="text-sm font-medium text-[#1E1513]">Estimated Price</span>
              <span className="font-serif text-3xl font-medium text-[#1E1513] tabular-nums">
                {formatInr(priceBreakdown.totalPrice)}
              </span>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                onClick={handleLaunchAR}
                disabled={exportingAr}
                className="inline-flex items-center justify-center gap-2 border border-[#3F2622] bg-[#EBC9BA]/35 px-4 py-3 text-sm font-medium text-[#3F2622] transition-colors hover:bg-[#EBC9BA] disabled:opacity-60 whitespace-nowrap"
              >
                <Camera className="h-4 w-4" />
                {exportingAr ? 'Preparing GLB...' : 'Try This Design in AR'}
              </button>
              <button
                onClick={() =>
                  onAddToBag(
                    { ...config, setting: activeSetting, diamondColor: activeDiamondColor },
                    priceBreakdown.totalPrice
                  )
                }
                className="inline-flex items-center justify-center gap-2 bg-[#3F2622] px-4 py-3 text-sm font-medium text-[#FAF8F6] transition-colors hover:bg-[#2A1916] whitespace-nowrap"
              >
                <ShoppingBag className="h-4 w-4" />
                Add to Bag
              </button>
            </div>
            <p className="mt-2.5 flex items-center gap-1.5 text-[11px] text-[#3F2622]/65">
              <Eye className="h-3.5 w-3.5 shrink-0" />
              Transfers your exact 3D diamond cut, colour, setting, and metal as a .glb model into live AR.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
};
