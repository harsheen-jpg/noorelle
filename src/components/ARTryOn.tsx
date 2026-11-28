import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  Camera,
  CameraOff,
  Crosshair,
  Download,
  FlipHorizontal2,
  Hand,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Upload,
} from 'lucide-react';
import {
  calculateCustomRingPrice,
  DIAMOND_COLOR_META,
  DIAMOND_COLORS,
  formatInr,
  METAL_TYPES,
} from '../data/catalog';
import {
  AdaptivePoseFilter,
  createFingerOccluderMesh,
  FingerPose,
  getHandLandmarker,
  solveRingFingerPose,
} from '../three/arHandTracker';
import { buildRingGroup, exportRingToGLB, loadRingWithGLTFLoader } from '../three/ringBuilder';
import {
  applyStudioEnvironment,
  detectSoftwareWebGL,
  disposeObject3D,
} from '../three/threeUtils';
import { CustomGlbAsset, Product, RingConfig } from '../types';

interface ARTryOnProps {
  activeConfig: RingConfig;
  customGlbBuffer: ArrayBuffer | null;
  uploadedAdminGlb: CustomGlbAsset | null;
  catalogRings: Product[];
  onSelectRingConfig: (config: RingConfig) => void;
  onGoToCustomizer: () => void;
  onClearCustomGlb: () => void;
}

type TrackingStatus = 'idle' | 'loading_model' | 'requesting_camera' | 'searching' | 'locked' | 'error';

export const ARTryOn: React.FC<ARTryOnProps> = ({
  activeConfig,
  customGlbBuffer,
  uploadedAdminGlb,
  catalogRings,
  onSelectRingConfig,
  onGoToCustomizer,
  onClearCustomGlb,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasHostRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const glbUploadRef = useRef<HTMLInputElement>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [status, setStatus] = useState<TrackingStatus>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [detectedHandedness, setDetectedHandedness] = useState<string>('');
  const [flipRingSide, setFlipRingSide] = useState(false);
  const [fitScale, setFitScale] = useState(1.0);
  const [ringSourceLabel, setRingSourceLabel] = useState<string>('Custom 3D Ring (GLB)');
  const [localUploadedGlb, setLocalUploadedGlb] = useState<CustomGlbAsset | null>(null);
  const [snapshotFlash, setSnapshotFlash] = useState(false);
  const [showTrackingGuide, setShowTrackingGuide] = useState(false);
  const [debugJoints, setDebugJoints] = useState<FingerPose['debugPoints'] | null>(null);

  // Mutable refs for animation loop without tearing down WebGL/camera
  const streamRef = useRef<MediaStream | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const ringPivotRef = useRef<THREE.Group | null>(null);
  const loadedRingRef = useRef<THREE.Group | null>(null);
  const envTexRef = useRef<THREE.Texture | null>(null);
  const rafRef = useRef<number>(0);

  const stateRef = useRef({
    facingMode,
    flipRingSide,
    fitScale,
    cameraActive,
    showTrackingGuide,
    ringSize: activeConfig.ringSize,
  });
  stateRef.current = {
    facingMode,
    flipRingSide,
    fitScale,
    cameraActive,
    showTrackingGuide,
    ringSize: activeConfig.ringSize,
  };

  const poseFilterRef = useRef(new AdaptivePoseFilter());
  const prevFlipSideRef = useRef(flipRingSide);

  const trackingStateRef = useRef({
    hasLock: false,
    lastSeenMs: 0,
    lastFrameMs: 0,
    lastVideoTime: -1,
  });

  const activePrice = useMemo(() => calculateCustomRingPrice(activeConfig).totalPrice, [activeConfig]);

  // Initialize Three.js transparent AR overlay scene once
  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host) return;

    const isSoft = detectSoftwareWebGL();
    const width = Math.max(1, host.clientWidth);
    const height = Math.max(1, host.clientHeight);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, width / height, 0.05, 50);
    camera.position.set(0, 0, 5);
    camera.lookAt(0, 0, 0);

    const renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: !isSoft,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;
    renderer.setPixelRatio(isSoft ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);

    host.innerHTML = '';
    host.appendChild(renderer.domElement);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';

    const envTex = applyStudioEnvironment(renderer, scene);

    // Calibrated high-contrast jeweller lighting: avoids highlight blowout so Gold, Rose Gold, White Gold & Silver stay distinct
    const hemi = new THREE.HemisphereLight(0xf6f8ff, 0x4f352b, 0.48);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff5e6, 1.38);
    keyLight.position.set(2.8, 4.2, 5.2);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xdcebff, 0.92);
    rimLight.position.set(-3.2, -2.0, 3.5);
    scene.add(rimLight);

    const sparkleLight = new THREE.PointLight(0xffffff, 2.6, 18, 1.6);
    sparkleLight.position.set(1.4, 2.4, 4.4);
    scene.add(sparkleLight);

    const warmGlint = new THREE.PointLight(0xffe6cc, 1.8, 16, 1.6);
    warmGlint.position.set(-1.8, 0.6, 4.0);
    scene.add(warmGlint);

    // Ring pivot holds both the depth-occlusion cylinder and the GLTF-loaded ring
    const ringPivot = new THREE.Group();
    ringPivot.visible = false;
    const occluder = createFingerOccluderMesh();
    ringPivot.add(occluder);
    scene.add(ringPivot);

    rendererRef.current = renderer;
    sceneRef.current = scene;
    cameraRef.current = camera;
    ringPivotRef.current = ringPivot;
    envTexRef.current = envTex;

    const handleResize = () => {
      if (!host || !rendererRef.current || !cameraRef.current) return;
      const w = Math.max(1, host.clientWidth);
      const h = Math.max(1, host.clientHeight);
      cameraRef.current.aspect = w / h;
      cameraRef.current.updateProjectionMatrix();
      rendererRef.current.setSize(w, h);
    };

    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(host);

    return () => {
      resizeObserver.disconnect();
      cancelAnimationFrame(rafRef.current);
      if (loadedRingRef.current) {
        disposeObject3D(loadedRingRef.current);
      }
      disposeObject3D(ringPivot);
      envTex.dispose();
      renderer.dispose();
      rendererRef.current = null;
      sceneRef.current = null;
      cameraRef.current = null;
      ringPivotRef.current = null;
    };
  }, []);

  // Load 3D Ring into AR scene via GLTFLoader whenever ring config or uploaded GLB changes
  useEffect(() => {
    let cancelled = false;
    const pivot = ringPivotRef.current;
    if (!pivot) return;

    const loadRingModel = async () => {
      try {
        let glbBuffer: ArrayBuffer;
        let label: string;

        const externalGlb = localUploadedGlb || uploadedAdminGlb;

        const activeDColor = activeConfig.diamondColor ?? 'Classic White';
        if (externalGlb) {
          glbBuffer = externalGlb.buffer;
          label = `Uploaded GLB · ${externalGlb.name}`;
        } else if (customGlbBuffer) {
          glbBuffer = customGlbBuffer;
          label = `${activeConfig.carat} ct ${activeConfig.shape} · ${activeDColor} · ${activeConfig.metal} (GLB)`;
        } else {
          // Build procedural model and export to real binary GLB so AR always runs via GLTFLoader
          const tempRing = buildRingGroup(activeConfig, { forAR: true });
          glbBuffer = await exportRingToGLB(tempRing);
          disposeObject3D(tempRing);
          label = `${activeConfig.carat} ct ${activeConfig.shape} · ${activeDColor} · ${activeConfig.metal}`;
        }

        const loaded = await loadRingWithGLTFLoader(glbBuffer, { enhanceMaterialsForAR: true });
        if (cancelled) {
          disposeObject3D(loaded);
          return;
        }

        // Normalize uploaded external GLBs if their bounding radius differs significantly from 1.0
        if (externalGlb) {
          const box = new THREE.Box3().setFromObject(loaded);
          const size = new THREE.Vector3();
          const center = new THREE.Vector3();
          box.getSize(size);
          box.getCenter(center);
          loaded.position.sub(center);
          const maxSpan = Math.max(size.x, size.y, size.z) || 1;
          loaded.scale.setScalar(2.4 / maxSpan);
        }

        // Ensure ring meshes render AFTER the invisible depth-occlusion finger cylinder
        loaded.traverse((obj) => {
          const m = obj as THREE.Mesh;
          if (m.isMesh) {
            m.renderOrder = 1;
          }
        });

        if (loadedRingRef.current) {
          pivot.remove(loadedRingRef.current);
          disposeObject3D(loadedRingRef.current);
        }

        loadedRingRef.current = loaded;
        pivot.add(loaded);
        setRingSourceLabel(label);
      } catch (err) {
        console.error('Failed to load GLTF ring model for AR:', err);
      }
    };

    loadRingModel();
    return () => {
      cancelled = true;
    };
  }, [activeConfig, customGlbBuffer, uploadedAdminGlb, localUploadedGlb]);

  const stopCamera = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    if (ringPivotRef.current) {
      ringPivotRef.current.visible = false;
    }
    if (rendererRef.current && sceneRef.current && cameraRef.current) {
      rendererRef.current.render(sceneRef.current, cameraRef.current);
    }
    trackingStateRef.current.hasLock = false;
    poseFilterRef.current.reset();
    setDebugJoints(null);
    setCameraActive(false);
    setStatus('idle');
    setDetectedHandedness('');
  }, []);

  // Ensure camera stops cleanly when leaving AR view
  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const startCamera = useCallback(
    async (requestedMode?: 'user' | 'environment') => {
      const mode = requestedMode ?? stateRef.current.facingMode;
      setErrorMessage(null);

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setStatus('error');
        setErrorMessage(
          'Camera access is not supported in this browser or requires an HTTPS secure context.'
        );
        return;
      }

      // Clean up any existing stream first
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      cancelAnimationFrame(rafRef.current);

      try {
        setStatus('loading_model');
        const landmarker = await getHandLandmarker();

        setStatus('requesting_camera');
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: mode },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });

        streamRef.current = stream;
        const video = videoRef.current;
        if (!video) return;

        video.srcObject = stream;
        video.playsInline = true;
        await video.play();

        setCameraActive(true);
        setStatus('searching');
        trackingStateRef.current.hasLock = false;
        trackingStateRef.current.lastVideoTime = -1;
        trackingStateRef.current.lastFrameMs = performance.now();
        poseFilterRef.current.reset();

        const trackLoop = () => {
          if (!streamRef.current || !videoRef.current) return;

          const v = videoRef.current;
          const renderer = rendererRef.current;
          const scene = sceneRef.current;
          const camera = cameraRef.current;
          const pivot = ringPivotRef.current;
          const host = canvasHostRef.current;

          if (
            v.readyState >= 2 &&
            v.videoWidth > 0 &&
            renderer &&
            scene &&
            camera &&
            pivot &&
            host
          ) {
            const nowMs = performance.now();
            const ts = trackingStateRef.current;
            const dt = ts.lastFrameMs > 0 ? (nowMs - ts.lastFrameMs) / 1000 : 1 / 60;
            ts.lastFrameMs = nowMs;

            if (v.currentTime !== ts.lastVideoTime) {
              ts.lastVideoTime = v.currentTime;
              const result = landmarker.detectForVideo(v, nowMs);

              const pose = solveRingFingerPose(result, {
                viewWidth: host.clientWidth,
                viewHeight: host.clientHeight,
                videoWidth: v.videoWidth,
                videoHeight: v.videoHeight,
                cameraFovDeg: camera.fov,
                cameraDistance: camera.position.z,
                isMirrored: stateRef.current.facingMode === 'user',
                flipRingSide: stateRef.current.flipRingSide,
                userScaleMultiplier: stateRef.current.fitScale,
                ringSizeIn: stateRef.current.ringSize,
              });

              if (pose) {
                ts.lastSeenMs = nowMs;
                const sideChanged = prevFlipSideRef.current !== stateRef.current.flipRingSide;
                prevFlipSideRef.current = stateRef.current.flipRingSide;

                if (!ts.hasLock) {
                  poseFilterRef.current.reset();
                  ts.hasLock = true;
                  setStatus('locked');
                }

                const filtered = poseFilterRef.current.update(
                  pose.position,
                  pose.quaternion,
                  pose.scale,
                  dt,
                  sideChanged
                );

                pivot.position.copy(filtered.position);
                pivot.quaternion.copy(filtered.quaternion);
                pivot.scale.setScalar(filtered.scale);
                pivot.visible = true;
                setDetectedHandedness(pose.handedness);
                if (stateRef.current.showTrackingGuide && pose.debugPoints) {
                  setDebugJoints(pose.debugPoints);
                } else if (!stateRef.current.showTrackingGuide) {
                  setDebugJoints(null);
                }
              } else {
                // Grace window (~360ms) for brief motion blur before hiding ring
                if (ts.hasLock && nowMs - ts.lastSeenMs > 360) {
                  ts.hasLock = false;
                  poseFilterRef.current.reset();
                  pivot.visible = false;
                  setStatus('searching');
                  setDetectedHandedness('');
                  setDebugJoints(null);
                }
              }
            }

            renderer.render(scene, camera);
          }

          rafRef.current = requestAnimationFrame(trackLoop);
        };

        rafRef.current = requestAnimationFrame(trackLoop);
      } catch (err: unknown) {
        stopCamera();
        setStatus('error');
        const msg =
          err instanceof Error && err.name === 'NotAllowedError'
            ? 'Camera permission was denied. Please enable camera access in your browser site settings and try again.'
            : err instanceof Error && err.name === 'NotFoundError'
            ? 'No camera device was found on this system.'
            : err instanceof Error
            ? err.message
            : 'Unable to start camera or hand-tracking model.';
        setErrorMessage(msg);
      }
    },
    [stopCamera]
  );

  const handleSwitchCamera = async () => {
    const next = facingMode === 'user' ? 'environment' : 'user';
    setFacingMode(next);
    if (cameraActive) {
      await startCamera(next);
    }
  };

  const handleCaptureSnapshot = () => {
    const video = videoRef.current;
    const renderer = rendererRef.current;
    const scene = sceneRef.current;
    const camera = cameraRef.current;
    const host = canvasHostRef.current;
    if (!video || !renderer || !scene || !camera || !host || !cameraActive) return;

    renderer.render(scene, camera);

    const out = document.createElement('canvas');
    const w = host.clientWidth * 2;
    const h = host.clientHeight * 2;
    out.width = w;
    out.height = h;
    const ctx = out.getContext('2d');
    if (!ctx) return;

    // Draw video matching object-cover
    const vw = video.videoWidth || w;
    const vh = video.videoHeight || h;
    const scale = Math.max(w / vw, h / vh);
    const drawW = vw * scale;
    const drawH = vh * scale;
    const dx = (w - drawW) / 2;
    const dy = (h - drawH) / 2;

    ctx.save();
    if (facingMode === 'user') {
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, dx, dy, drawW, drawH);
    ctx.restore();

    // Composite WebGL ring overlay
    ctx.drawImage(renderer.domElement, 0, 0, w, h);

    // Subtle NOORELLE watermark on saved snapshot
    ctx.fillStyle = 'rgba(250, 248, 246, 0.85)';
    ctx.font = '500 28px "Cormorant Garamond", Georgia, serif';
    ctx.fillText('NOORELLE  ·  Grown to be yours.', 36, h - 40);

    const link = document.createElement('a');
    link.download = `noorelle-ar-tryon-${Date.now()}.png`;
    link.href = out.toDataURL('image/png');
    link.click();

    setSnapshotFlash(true);
    setTimeout(() => setSnapshotFlash(false), 260);
  };

  const handleGlbFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const buffer = await file.arrayBuffer();
    setLocalUploadedGlb({
      name: file.name,
      buffer,
      uploadedAt: Date.now(),
    });
  };

  const statusText = useMemo(() => {
    switch (status) {
      case 'idle':
        return 'Camera Standby';
      case 'loading_model':
        return 'Loading MediaPipe Hand Landmarker...';
      case 'requesting_camera':
        return 'Requesting Camera Access...';
      case 'searching':
        return 'Hand Not Detected — Hold Ring Finger in Frame';
      case 'locked':
        return `Tracking Active · ${detectedHandedness || 'Hand'} Ring Finger`;
      case 'error':
        return 'Camera / Tracking Unavailable';
    }
  }, [status, detectedHandedness]);

  return (
    <section className="mx-auto max-w-[1440px] px-4 py-8 sm:px-8 lg:px-12">
      {/* Section Header */}
      <div className="mb-8 flex flex-col justify-between gap-4 border-b border-[#3F2622]/15 pb-6 md:flex-row md:items-end">
        <div>
          <p className="text-xs font-medium tracking-[0.2em] text-[#3F2622]/70 uppercase">
            Virtual Atelier · WebAR Hand Tracking
          </p>
          <h1 className="mt-2 font-serif text-3xl font-medium tracking-tight text-[#1E1513] sm:text-4xl lg:text-5xl">
            Live Ring Try-On
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={onGoToCustomizer}
            className="inline-flex items-center gap-2 border border-[#3F2622]/30 bg-white px-4 py-2.5 text-sm font-medium text-[#3F2622] transition-colors hover:border-[#3F2622] hover:bg-[#FAF8F6] whitespace-nowrap"
          >
            <Sparkles className="h-4 w-4" />
            Customise in 3D
          </button>
          {!cameraActive ? (
            <button
              onClick={() => startCamera()}
              disabled={status === 'loading_model' || status === 'requesting_camera'}
              className="inline-flex items-center gap-2 bg-[#3F2622] px-5 py-2.5 text-sm font-medium text-[#FAF8F6] transition-colors hover:bg-[#2C1A17] disabled:opacity-60 whitespace-nowrap"
            >
              <Camera className="h-4 w-4" />
              {status === 'loading_model' || status === 'requesting_camera'
                ? 'Starting...'
                : 'Start Camera'}
            </button>
          ) : (
            <button
              onClick={stopCamera}
              className="inline-flex items-center gap-2 bg-[#7A1F28] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#5E161D] whitespace-nowrap"
            >
              <CameraOff className="h-4 w-4" />
              Stop Camera
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Main AR Camera & WebGL Overlay Viewport */}
        <div className="lg:col-span-8">
          <div
            ref={containerRef}
            className="relative aspect-[4/3] w-full overflow-hidden bg-[#15100F] sm:aspect-[16/10]"
          >
            {/* Live Video Feed */}
            <video
              ref={videoRef}
              muted
              playsInline
              className={`h-full w-full object-cover transition-opacity duration-300 ${
                cameraActive ? 'opacity-100' : 'opacity-0'
              } ${facingMode === 'user' ? '-scale-x-100' : ''}`}
            />

            {/* Three.js Transparent AR Canvas Overlay */}
            <div
              ref={canvasHostRef}
              className="pointer-events-none absolute inset-0 z-10 h-full w-full"
            />

            {/* Optional Ring-Finger Landmark Chain Overlay (13->14->15->16) */}
            {cameraActive && showTrackingGuide && debugJoints && (
              <svg
                className="pointer-events-none absolute inset-0 z-15 h-full w-full"
                aria-hidden="true"
              >
                <line
                  x1={debugJoints.mcp.x}
                  y1={debugJoints.mcp.y}
                  x2={debugJoints.pip.x}
                  y2={debugJoints.pip.y}
                  stroke="#EBC9BA"
                  strokeWidth="1.5"
                  strokeDasharray="4 3"
                />
                <line
                  x1={debugJoints.pip.x}
                  y1={debugJoints.pip.y}
                  x2={debugJoints.dip.x}
                  y2={debugJoints.dip.y}
                  stroke="#EBC9BA"
                  strokeWidth="1.2"
                  strokeOpacity="0.7"
                />
                <line
                  x1={debugJoints.dip.x}
                  y1={debugJoints.dip.y}
                  x2={debugJoints.tip.x}
                  y2={debugJoints.tip.y}
                  stroke="#EBC9BA"
                  strokeWidth="1.0"
                  strokeOpacity="0.5"
                />
                <circle cx={debugJoints.mcp.x} cy={debugJoints.mcp.y} r="4" fill="#EBC9BA" />
                <circle cx={debugJoints.pip.x} cy={debugJoints.pip.y} r="4" fill="#EBC9BA" />
                <circle cx={debugJoints.dip.x} cy={debugJoints.dip.y} r="3.5" fill="#EBC9BA" fillOpacity="0.75" />
                <circle cx={debugJoints.tip.x} cy={debugJoints.tip.y} r="3" fill="#EBC9BA" fillOpacity="0.55" />
                <circle
                  cx={debugJoints.ringCenter.x}
                  cy={debugJoints.ringCenter.y}
                  r="6"
                  fill="none"
                  stroke="#FFFFFF"
                  strokeWidth="1.5"
                />
              </svg>
            )}

            {/* Snapshot Flash */}
            {snapshotFlash && (
              <div className="pointer-events-none absolute inset-0 z-30 bg-white/75 transition-opacity" />
            )}

            {/* Standby / Permission Instructions State */}
            {!cameraActive && (
              <div className="absolute inset-0 z-20 flex flex-col items-center justify-center p-6 text-center text-[#FAF8F6]">
                <div className="max-w-md space-y-5">
                  <div className="mx-auto flex h-14 w-14 items-center justify-center border border-[#EBC9BA]/35 bg-[#3F2622]/40 text-[#EBC9BA]">
                    <Hand className="h-7 w-7" />
                  </div>
                  <div className="space-y-2">
                    <h2 className="font-serif text-2xl font-medium tracking-tight text-white sm:text-3xl">
                      Real-Time Finger Tracking
                    </h2>
                    <p className="text-sm leading-relaxed text-[#EBC9BA]/85">
                      MediaPipe detects your hand landmarks in real time and fits the 3D GLTF ring
                      around your ring finger with depth occlusion.
                    </p>
                  </div>

                  {status === 'error' && errorMessage ? (
                    <div className="border border-[#EBC9BA]/40 bg-[#4A1C1F] p-4 text-left text-xs leading-relaxed text-[#FAF8F6]">
                      <p className="font-semibold text-[#EBC9BA]">Camera Permission / Device Note</p>
                      <p className="mt-1">{errorMessage}</p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-2 border border-white/10 bg-black/35 p-4 text-left text-xs text-white/80 sm:grid-cols-3">
                      <div>
                        <span className="block font-medium text-[#EBC9BA]">1. Allow Camera</span>
                        Grant browser webcam access when prompted.
                      </div>
                      <div>
                        <span className="block font-medium text-[#EBC9BA]">2. Back of Hand</span>
                        Show the back of your hand 30 cm from the lens.
                      </div>
                      <div>
                        <span className="block font-medium text-[#EBC9BA]">3. Rotate Naturally</span>
                        Tilt and move your fingers to inspect diamond sparkle.
                      </div>
                    </div>
                  )}

                  <button
                    onClick={() => startCamera()}
                    disabled={status === 'loading_model' || status === 'requesting_camera'}
                    className="inline-flex items-center gap-2 bg-[#EBC9BA] px-6 py-3 text-sm font-medium text-[#3F2622] transition-colors hover:bg-white disabled:opacity-60"
                  >
                    <Camera className="h-4 w-4" />
                    {status === 'loading_model'
                      ? 'Loading Hand Model...'
                      : status === 'requesting_camera'
                      ? 'Opening Camera...'
                      : 'Start Camera & Try On'}
                  </button>
                </div>
              </div>
            )}

            {/* Top HUD Status Bar (solid rgba, no backdrop-blur over WebGL) */}
            <div className="pointer-events-none absolute top-4 right-4 left-4 z-20 flex flex-wrap items-center justify-between gap-2">
              <div className="bg-[#15100F]/85 px-3.5 py-2 text-xs font-medium text-[#FAF8F6] border border-white/10">
                <span>{statusText}</span>
              </div>
              <div className="bg-[#15100F]/85 px-3.5 py-2 text-xs text-[#EBC9BA] border border-white/10">
                <span>{ringSourceLabel}</span>
              </div>
            </div>

            {/* Bottom Camera Action Bar when Active */}
            {cameraActive && (
              <div className="absolute right-4 bottom-4 left-4 z-20 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={handleSwitchCamera}
                    className="inline-flex items-center gap-1.5 bg-[#15100F]/90 px-3.5 py-2 text-xs font-medium text-[#FAF8F6] border border-white/15 hover:bg-[#3F2622] transition-colors whitespace-nowrap"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Switch Camera ({facingMode === 'user' ? 'Front' : 'Rear'})
                  </button>
                  <button
                    onClick={() => setFlipRingSide((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 bg-[#15100F]/90 px-3.5 py-2 text-xs font-medium text-[#FAF8F6] border border-white/15 hover:bg-[#3F2622] transition-colors whitespace-nowrap"
                  >
                    <FlipHorizontal2 className="h-3.5 w-3.5" />
                    Flip Side ({flipRingSide ? 'Palm' : 'Dorsal'})
                  </button>
                  <button
                    onClick={() => {
                      setShowTrackingGuide((prev) => !prev);
                      setDebugJoints(null);
                    }}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border transition-colors whitespace-nowrap ${
                      showTrackingGuide
                        ? 'bg-[#EBC9BA] text-[#3F2622] border-[#EBC9BA]'
                        : 'bg-[#15100F]/90 text-[#FAF8F6] border-white/15 hover:bg-[#3F2622]'
                    }`}
                  >
                    <Crosshair className="h-3.5 w-3.5" />
                    Finger Guide
                  </button>
                </div>

                <button
                  onClick={handleCaptureSnapshot}
                  className="inline-flex items-center gap-1.5 bg-[#EBC9BA] px-4 py-2 text-xs font-medium text-[#3F2622] hover:bg-white transition-colors whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" />
                  Capture Look
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Right Controls & Ring Selector Column */}
        <aside className="flex flex-col gap-6 lg:col-span-4">
          {/* Active Ring Card */}
          <div className="border border-[#3F2622]/15 bg-white p-6">
            <p className="text-xs font-medium tracking-[0.15em] text-[#3F2622]/65 uppercase">
              Active 3D Model
            </p>
            <h2 className="mt-1.5 font-serif text-2xl font-medium text-[#1E1513]">
              {activeConfig.carat} ct {activeConfig.shape} {activeConfig.setting ?? 'Solitaire'}
            </h2>
            <p className="mt-1 text-sm text-[#3F2622]/80">
              {activeConfig.diamondColor ?? 'Classic White'} Diamond · {activeConfig.metal} ·{' '}
              {activeConfig.band} Band · Size {activeConfig.ringSize}
            </p>
            <p className="mt-3 font-medium text-[#1E1513] tabular-nums">
              {formatInr(activePrice)}{' '}
              <span className="text-xs font-normal text-[#3F2622]/65">(Illustrative)</span>
            </p>

            {/* Quick Diamond Colour Switcher in AR */}
            {!localUploadedGlb && !uploadedAdminGlb && (
              <div className="mt-4 border-t border-[#3F2622]/10 pt-4">
                <div className="flex items-center justify-between text-xs font-medium text-[#3F2622]">
                  <span>Diamond Colour</span>
                  <span className="text-[#1E1513]">
                    {activeConfig.diamondColor ?? 'Classic White'}
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {DIAMOND_COLORS.map((dColor) => {
                    const selected = (activeConfig.diamondColor ?? 'Classic White') === dColor;
                    const meta = DIAMOND_COLOR_META[dColor];
                    return (
                      <button
                        key={dColor}
                        type="button"
                        title={`${dColor} — ${meta.subtitle}`}
                        onClick={() =>
                          onSelectRingConfig({ ...activeConfig, diamondColor: dColor })
                        }
                        className={`flex items-center gap-1.5 border px-2 py-1 text-[11px] font-medium transition-colors ${
                          selected
                            ? 'border-[#3F2622] bg-[#3F2622] text-[#FAF8F6]'
                            : 'border-[#3F2622]/15 bg-[#FAF8F6] text-[#1E1513] hover:border-[#3F2622]/45'
                        }`}
                      >
                        <span
                          className="h-3.5 w-3.5 shrink-0 rounded-full border"
                          style={{
                            background: meta.swatchGradient,
                            borderColor: meta.borderTint,
                          }}
                        />
                        <span>{dColor}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="mt-3.5 flex items-center justify-between text-xs font-medium text-[#3F2622]">
                  <span>Precious Metal</span>
                  <span className="text-[#1E1513]">{activeConfig.metal}</span>
                </div>
                <div className="mt-2 grid grid-cols-2 gap-1.5">
                  {METAL_TYPES.map((metal) => {
                    const selected = activeConfig.metal === metal;
                    const swatch =
                      metal === 'Yellow Gold'
                        ? 'linear-gradient(135deg, #F2D078 0%, #C89328 100%)'
                        : metal === 'Rose Gold'
                        ? 'linear-gradient(135deg, #F2B5A2 0%, #BF6E58 100%)'
                        : metal === 'White Gold'
                        ? 'linear-gradient(135deg, #FAFBFD 0%, #D2D8E0 100%)'
                        : 'linear-gradient(135deg, #DEE3EA 0%, #9FA9B6 100%)';
                    return (
                      <button
                        key={metal}
                        type="button"
                        onClick={() => onSelectRingConfig({ ...activeConfig, metal })}
                        className={`flex items-center gap-1.5 border px-2 py-1 text-[11px] font-medium transition-colors ${
                          selected
                            ? 'border-[#3F2622] bg-[#3F2622] text-[#FAF8F6]'
                            : 'border-[#3F2622]/15 bg-[#FAF8F6] text-[#1E1513] hover:border-[#3F2622]/45'
                        }`}
                      >
                        <span
                          className="h-3.5 w-3.5 shrink-0 rounded-full border border-black/15"
                          style={{ background: swatch }}
                        />
                        <span className="truncate">{metal}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Finger Fit Calibration */}
            <div className="mt-6 border-t border-[#3F2622]/10 pt-5">
              <div className="flex items-center justify-between text-xs font-medium text-[#3F2622]">
                <span className="inline-flex items-center gap-1.5">
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  Finger Fit Calibration
                </span>
                <span className="tabular-nums">{Math.round(fitScale * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.72}
                max={1.38}
                step={0.02}
                value={fitScale}
                onChange={(e) => setFitScale(parseFloat(e.target.value))}
                className="mt-2.5 w-full accent-[#3F2622]"
                aria-label="Adjust ring diameter fit"
              />
              <div className="mt-1 flex justify-between text-[11px] text-[#3F2622]/60">
                <span>Slender Fit</span>
                <span>Standard</span>
                <span>Relaxed Fit</span>
              </div>
            </div>
          </div>

          {/* Quick-Switch Catalog Rings in AR */}
          <div className="border border-[#3F2622]/15 bg-white p-6">
            <p className="text-xs font-medium tracking-[0.15em] text-[#3F2622]/65 uppercase">
              Try Signature Collection Rings
            </p>
            <div className="mt-4 space-y-2.5">
              {catalogRings.map((ring) => {
                const cfg = ring.defaultRingConfig;
                if (!cfg) return null;
                const isSelected =
                  !localUploadedGlb &&
                  !uploadedAdminGlb &&
                  cfg.shape === activeConfig.shape &&
                  cfg.metal === activeConfig.metal &&
                  cfg.band === activeConfig.band &&
                  (cfg.setting ?? 'Solitaire') === (activeConfig.setting ?? 'Solitaire') &&
                  (cfg.diamondColor ?? 'Classic White') ===
                    (activeConfig.diamondColor ?? 'Classic White') &&
                  cfg.carat === activeConfig.carat;

                return (
                  <button
                    key={ring.id}
                    onClick={() => {
                      setLocalUploadedGlb(null);
                      onClearCustomGlb();
                      onSelectRingConfig(cfg);
                    }}
                    className={`flex w-full items-center justify-between border px-3.5 py-2.5 text-left transition-colors ${
                      isSelected
                        ? 'border-[#3F2622] bg-[#3F2622] text-[#FAF8F6]'
                        : 'border-[#3F2622]/15 bg-[#FAF8F6] text-[#1E1513] hover:border-[#3F2622]/50'
                    }`}
                  >
                    <div className="min-w-0 pr-3">
                      <p className="truncate text-sm font-medium">{ring.name}</p>
                      <p
                        className={`truncate text-xs ${
                          isSelected ? 'text-[#EBC9BA]' : 'text-[#3F2622]/70'
                        }`}
                      >
                        {cfg.carat} ct {cfg.shape} · {cfg.metal}
                      </p>
                    </div>
                    <span className="shrink-0 text-xs font-medium tabular-nums">
                      {formatInr(ring.priceInr)}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Direct .glb Upload via GLTFLoader */}
            <div className="mt-5 border-t border-[#3F2622]/10 pt-4">
              <input
                ref={glbUploadRef}
                type="file"
                accept=".glb,.gltf"
                onChange={handleGlbFileUpload}
                className="hidden"
              />
              <div className="flex items-center justify-between gap-2">
                <button
                  onClick={() => glbUploadRef.current?.click()}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#3F2622] underline underline-offset-4 hover:text-[#1E1513]"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Load Custom .GLB Model
                </button>
                {(localUploadedGlb || uploadedAdminGlb) && (
                  <button
                    onClick={() => setLocalUploadedGlb(null)}
                    className="text-xs text-[#7A1F28] underline underline-offset-4"
                  >
                    Use Customizer Ring
                  </button>
                )}
              </div>
            </div>
          </div>
        </aside>
      </div>
    </section>
  );
};
