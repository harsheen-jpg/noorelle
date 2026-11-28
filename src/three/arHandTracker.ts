import { FilesetResolver, HandLandmarker, HandLandmarkerResult } from '@mediapipe/tasks-vision';
import * as THREE from 'three';

const MEDIAPIPE_WASM_URL =
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21/wasm';
const HAND_LANDMARKER_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

let handLandmarkerPromise: Promise<HandLandmarker> | null = null;

export async function getHandLandmarker(): Promise<HandLandmarker> {
  if (!handLandmarkerPromise) {
    handLandmarkerPromise = (async () => {
      const vision = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_URL);
      const options = {
        runningMode: 'VIDEO' as const,
        numHands: 1,
        minHandDetectionConfidence: 0.62,
        minHandPresenceConfidence: 0.62,
        minTrackingConfidence: 0.68,
      };
      try {
        return await HandLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: HAND_LANDMARKER_MODEL_URL,
            delegate: 'GPU',
          },
          ...options,
        });
      } catch {
        return await HandLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: HAND_LANDMARKER_MODEL_URL,
            delegate: 'CPU',
          },
          ...options,
        });
      }
    })();
  }
  return handLandmarkerPromise;
}

export interface FingerPose {
  position: THREE.Vector3;
  quaternion: THREE.Quaternion;
  scale: number;
  handedness: string;
  confidence: number;
  fingerBendRad: number;
  debugPoints?: {
    mcp: { x: number; y: number };
    pip: { x: number; y: number };
    dip: { x: number; y: number };
    tip: { x: number; y: number };
    ringCenter: { x: number; y: number };
  };
}

export interface ProjectionContext {
  viewWidth: number;
  viewHeight: number;
  videoWidth: number;
  videoHeight: number;
  cameraFovDeg: number;
  cameraDistance: number;
  isMirrored: boolean;
  flipRingSide: boolean;
  userScaleMultiplier: number;
  ringSizeIn?: number;
}

// Reusable scratch math objects (zero GC in per-frame solver)
const _p0 = new THREE.Vector3();
const _p5 = new THREE.Vector3();
const _p9 = new THREE.Vector3();
const _p13 = new THREE.Vector3();
const _p14 = new THREE.Vector3();
const _p15 = new THREE.Vector3();
const _p16 = new THREE.Vector3();
const _p17 = new THREE.Vector3();

const _w0 = new THREE.Vector3();
const _w5 = new THREE.Vector3();
const _w9 = new THREE.Vector3();
const _w13 = new THREE.Vector3();
const _w14 = new THREE.Vector3();
const _w15 = new THREE.Vector3();
const _w16 = new THREE.Vector3();
const _w17 = new THREE.Vector3();

const _yAxis = new THREE.Vector3();
const _yDistal = new THREE.Vector3();
const _yTip = new THREE.Vector3();
const _y2D = new THREE.Vector2();
const _curlVec = new THREE.Vector3();
const _curlPerp = new THREE.Vector3();
const _palmAcrossWide = new THREE.Vector3();
const _palmAcrossLocal = new THREE.Vector3();
const _xApprox = new THREE.Vector3();
const _zAxis = new THREE.Vector3();
const _xAxis = new THREE.Vector3();
const _palmNormal = new THREE.Vector3();
const _palmForward = new THREE.Vector3();
const _rotMat = new THREE.Matrix4();

function smoothingFactor(dt: number, cutoffHz: number): number {
  const r = 2 * Math.PI * cutoffHz * dt;
  return r / (r + 1);
}

/**
 * Scalar One-Euro Filter (Casiez et al.):
 * Steady when still; zero-lag responsiveness during rapid hand translation.
 */
class OneEuroScalar {
  private prevValue = 0;
  private prevDeriv = 0;
  private initialized = false;

  constructor(
    private readonly minCutoff: number,
    private readonly beta: number,
    private readonly dCutoff = 1.0
  ) {}

  reset(val = 0): void {
    this.prevValue = val;
    this.prevDeriv = 0;
    this.initialized = false;
  }

  peek(): number {
    return this.prevValue;
  }

  filter(value: number, dt: number): number {
    if (!this.initialized || dt <= 0) {
      this.prevValue = value;
      this.prevDeriv = 0;
      this.initialized = true;
      return value;
    }

    const safeDt = Math.max(1 / 240, Math.min(0.1, dt));
    const deriv = (value - this.prevValue) / safeDt;
    const alphaD = smoothingFactor(safeDt, this.dCutoff);
    const filteredDeriv = THREE.MathUtils.lerp(this.prevDeriv, deriv, alphaD);

    const cutoff = this.minCutoff + this.beta * Math.abs(filteredDeriv);
    const alpha = smoothingFactor(safeDt, cutoff);
    const filtered = THREE.MathUtils.lerp(this.prevValue, value, alpha);

    this.prevValue = filtered;
    this.prevDeriv = filteredDeriv;
    return filtered;
  }
}

/**
 * Adaptive 3D Pose Filter combining One-Euro filtering for position & scale
 * with angular-velocity-adaptive SLERP + jump/flip protection for rotation.
 */
export class AdaptivePoseFilter {
  private posX = new OneEuroScalar(1.6, 3.8);
  private posY = new OneEuroScalar(1.6, 3.8);
  private posZ = new OneEuroScalar(1.2, 2.5);
  private scaleF = new OneEuroScalar(0.95, 2.4);

  private prevQuat = new THREE.Quaternion();
  private prevZAxis = new THREE.Vector3(0, 0, 1);
  private angularVel = 0;
  private initialized = false;

  reset(): void {
    this.posX.reset();
    this.posY.reset();
    this.posZ.reset();
    this.scaleF.reset();
    this.angularVel = 0;
    this.initialized = false;
  }

  update(
    targetPos: THREE.Vector3,
    targetQuat: THREE.Quaternion,
    targetScale: number,
    dt: number,
    allowSideFlip: boolean
  ): { position: THREE.Vector3; quaternion: THREE.Quaternion; scale: number } {
    if (!this.initialized) {
      this.posX.filter(targetPos.x, dt);
      this.posY.filter(targetPos.y, dt);
      this.posZ.filter(targetPos.z, dt);
      this.scaleF.filter(targetScale, dt);
      this.prevQuat.copy(targetQuat);
      this.prevZAxis.set(0, 0, 1).applyQuaternion(targetQuat);
      this.initialized = true;
      return {
        position: targetPos.clone(),
        quaternion: targetQuat.clone(),
        scale: targetScale,
      };
    }

    const safeDt = Math.max(1 / 240, Math.min(0.1, dt));

    // Scale-aware spike rejection so ring never jumps to an adjacent finger during tracking noise
    const prevPos = new THREE.Vector3(
      this.posX.peek(),
      this.posY.peek(),
      this.posZ.peek()
    );
    const prevScale = Math.max(0.05, this.scaleF.peek());
    const jumpDist = prevPos.distanceTo(targetPos);
    const maxSingleFrameJump = Math.max(0.32, prevScale * 3.6);
    const clampedPos = targetPos.clone();
    if (jumpDist > maxSingleFrameJump && safeDt < 0.05) {
      clampedPos.lerpVectors(prevPos, targetPos, 0.28);
    }

    const outPos = new THREE.Vector3(
      this.posX.filter(clampedPos.x, safeDt),
      this.posY.filter(clampedPos.y, safeDt),
      this.posZ.filter(clampedPos.z, safeDt)
    );

    const outScale = this.scaleF.filter(targetScale, safeDt);

    // Prevent spurious 180-deg handedness flip unless user toggled Dorsal/Palm side
    const stabilizedQuat = targetQuat.clone();
    const nextZ = new THREE.Vector3(0, 0, 1).applyQuaternion(stabilizedQuat);
    if (!allowSideFlip && nextZ.dot(this.prevZAxis) < -0.58) {
      const flipY = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
      stabilizedQuat.multiply(flipY);
    }

    if (this.prevQuat.dot(stabilizedQuat) < 0) {
      stabilizedQuat.set(
        -stabilizedQuat.x,
        -stabilizedQuat.y,
        -stabilizedQuat.z,
        -stabilizedQuat.w
      );
    }

    const angleDelta =
      2 * Math.acos(THREE.MathUtils.clamp(Math.abs(this.prevQuat.dot(stabilizedQuat)), 0, 1));
    const instVel = angleDelta / safeDt;
    this.angularVel = THREE.MathUtils.lerp(
      this.angularVel,
      instVel,
      smoothingFactor(safeDt, 2.2)
    );

    const rotCutoff = 1.65 + 0.95 * this.angularVel;
    const rotAlpha = smoothingFactor(safeDt, rotCutoff);

    this.prevQuat.slerp(stabilizedQuat, rotAlpha).normalize();
    this.prevZAxis.set(0, 0, 1).applyQuaternion(this.prevQuat);

    return {
      position: outPos,
      quaternion: this.prevQuat.clone(),
      scale: outScale,
    };
  }
}

/**
 * Solves exact 3D ring-finger pose from all 21 MediaPipe HandLandmarker landmarks.
 *
 * Key guarantees:
 * 1. Ring position stays strictly on the ray through the ring finger's proximal phalanx
 *    (between MCP 13 and PIP 14, above interdigital webbing) at z=0 to eliminate perspective
 *    parallax drift into adjacent inter-finger gaps.
 * 2. Local coordinate frame combines 3D worldLandmarks (13->14->15->16, palm 0/5/9/17) with
 *    image-plane phalanx alignment so the band wraps flush around the finger at all angles.
 * 3. Anatomical finger-curl verification prevents dorsal/palmar normal inversions.
 */
export function solveRingFingerPose(
  result: HandLandmarkerResult,
  ctx: ProjectionContext
): FingerPose | null {
  if (!result.landmarks || result.landmarks.length === 0) return null;

  const lm = result.landmarks[0];
  const wlm = result.worldLandmarks?.[0] ?? lm;
  if (!lm || lm.length < 21 || !wlm || wlm.length < 21) return null;

  const handednessEntry = result.handedness?.[0]?.[0] ?? result.handednesses?.[0]?.[0];
  const confidence = handednessEntry?.score ?? 0.85;
  if (confidence < 0.45) return null;

  // Verify finite landmarks & minimum apparent hand size in normalized frame
  for (const idx of [0, 5, 9, 13, 14, 15, 16, 17]) {
    if (
      !Number.isFinite(lm[idx].x) ||
      !Number.isFinite(lm[idx].y) ||
      !Number.isFinite(wlm[idx].x) ||
      !Number.isFinite(wlm[idx].y) ||
      !Number.isFinite(wlm[idx].z)
    ) {
      return null;
    }
  }

  const apparentPalmSpan = Math.hypot(lm[9].x - lm[0].x, lm[9].y - lm[0].y);
  if (apparentPalmSpan < 0.045) return null;

  const viewAspect = ctx.viewWidth / Math.max(1, ctx.viewHeight);
  const videoAspect = ctx.videoWidth / Math.max(1, ctx.videoHeight);

  // Account precisely for CSS object-cover cropping
  let visibleFracX = 1;
  let visibleFracY = 1;
  if (viewAspect > videoAspect) {
    visibleFracY = videoAspect / viewAspect;
  } else {
    visibleFracX = viewAspect / videoAspect;
  }

  const frustumH =
    2 * ctx.cameraDistance * Math.tan(THREE.MathUtils.degToRad(ctx.cameraFovDeg) * 0.5);
  const frustumW = frustumH * viewAspect;

  const toScreenPixel = (idx: number) => {
    const pt = lm[idx];
    const mx = ctx.isMirrored ? 1 - pt.x : pt.x;
    const ndcX = ((mx - 0.5) / visibleFracX) * 2;
    const ndcY = -((pt.y - 0.5) / visibleFracY) * 2;
    return {
      x: (ndcX * 0.5 + 0.5) * ctx.viewWidth,
      y: (-ndcY * 0.5 + 0.5) * ctx.viewHeight,
    };
  };

  // Project onto z=0 plane so camera ray through (x, y, 0) matches video pixel identically
  const projectLandmark = (idx: number, out: THREE.Vector3) => {
    const pt = lm[idx];
    const mx = ctx.isMirrored ? 1 - pt.x : pt.x;
    const ndcX = ((mx - 0.5) / visibleFracX) * 2;
    const ndcY = -((pt.y - 0.5) / visibleFracY) * 2;
    out.set(ndcX * frustumW * 0.5, ndcY * frustumH * 0.5, 0);
  };

  projectLandmark(0, _p0);
  projectLandmark(5, _p5);
  projectLandmark(9, _p9);
  projectLandmark(13, _p13);
  projectLandmark(14, _p14);
  projectLandmark(15, _p15);
  projectLandmark(16, _p16);
  projectLandmark(17, _p17);

  // Metric 3D worldLandmarks in scene coordinates
  const toThreeWorld = (idx: number, out: THREE.Vector3) => {
    const pt = wlm[idx];
    out.set(ctx.isMirrored ? -pt.x : pt.x, -pt.y, -pt.z);
  };

  toThreeWorld(0, _w0);
  toThreeWorld(5, _w5);
  toThreeWorld(9, _w9);
  toThreeWorld(13, _w13);
  toThreeWorld(14, _w14);
  toThreeWorld(15, _w15);
  toThreeWorld(16, _w16);
  toThreeWorld(17, _w17);

  // 1. Ring finger chain: MCP (13) -> PIP (14) -> DIP (15) -> TIP (16)
  _yAxis.copy(_w14).sub(_w13);
  if (_yAxis.lengthSq() < 1e-6) {
    _yAxis.copy(_p14).sub(_p13);
  }
  _yAxis.normalize();

  _yDistal.copy(_w15).sub(_w14);
  if (_yDistal.lengthSq() < 1e-6) {
    _yDistal.copy(_p15).sub(_p14);
  }
  _yDistal.normalize();

  _yTip.copy(_w16).sub(_w15);
  if (_yTip.lengthSq() < 1e-6) {
    _yTip.copy(_yDistal);
  } else {
    _yTip.normalize();
  }

  const fingerBendRad = Math.acos(THREE.MathUtils.clamp(_yAxis.dot(_yDistal), -1, 1));
  const straightness = THREE.MathUtils.clamp(1 - fingerBendRad / 0.85, 0, 1);

  // When finger is straight, slightly stabilize 3D axis with distal segments
  if (straightness > 0.25) {
    _yAxis
      .addScaledVector(_yDistal, 0.1 * straightness)
      .addScaledVector(_yTip, 0.04 * straightness)
      .normalize();
  }

  // Blend in-plane XY component with exact projected 2D proximal bone vector (p13 -> p14)
  // so the ring cylinder edges visually hug the finger silhouette in the video frame.
  _y2D.set(_p14.x - _p13.x, _p14.y - _p13.y);
  const projBoneLen = _y2D.length();
  if (projBoneLen > frustumH * 0.03) {
    _y2D.divideScalar(projBoneLen);
    const xyMag = Math.hypot(_yAxis.x, _yAxis.y);
    if (xyMag > 0.18) {
      const targetX = _y2D.x * xyMag;
      const targetY = _y2D.y * xyMag;
      _yAxis.x = THREE.MathUtils.lerp(_yAxis.x, targetX, 0.65);
      _yAxis.y = THREE.MathUtils.lerp(_yAxis.y, targetY, 0.65);
      _yAxis.normalize();
    }
  }

  // 2. Ring seat position on proximal phalanx (MCP 13 -> PIP 14)
  // Interdigital webbing typically ends near ~0.32 along 13->14; a ring sits naturally
  // at ~0.46..0.52 (near the base of the finger shaft, cleanly clear of both webbing and PIP joint).
  const anchorT = THREE.MathUtils.lerp(0.46, 0.51, straightness);
  const position = _p13.clone().lerp(_p14, anchorT);
  // Keep exact z=0 focal-plane projection so perspective never shifts the ring horizontally off the finger
  position.z = 0;

  // 3. Palm-plane lateral vector & dorsal outward normal
  _palmAcrossWide.copy(_w17).sub(_w5);
  _palmAcrossLocal.copy(_w17).sub(_w9);
  _xApprox.copy(_palmAcrossWide).multiplyScalar(0.6).addScaledVector(_palmAcrossLocal, 0.4);
  if (_xApprox.lengthSq() < 1e-6) {
    _xApprox.copy(_p17).sub(_p5);
  }
  _xApprox.normalize();

  _palmForward.copy(_w9).sub(_w0).normalize();
  _palmNormal.crossVectors(_palmAcrossWide, _palmForward).normalize();

  // MediaPipe handedness corresponds to the subject's true hand on an unmirrored video buffer.
  // With _xApprox = w17 - w5 and _yAxis = w14 - w13:
  // Unmirrored Left-hand back-facing -> (_xApprox x _yAxis) points toward camera (+Z),
  // Unmirrored Right-hand back-facing -> (_xApprox x _yAxis) points away (-Z).
  // Mirroring X inverts the cross product sign.
  const rawHandedness = handednessEntry?.categoryName ?? 'Right';
  const handSign = (rawHandedness === 'Left' ? 1 : -1) * (ctx.isMirrored ? -1 : 1);

  _zAxis.crossVectors(_xApprox, _yAxis).multiplyScalar(handSign);
  if (_zAxis.lengthSq() < 1e-6) {
    _zAxis.copy(_palmNormal).multiplyScalar(handSign);
  }
  _zAxis.normalize();

  // Anatomical finger-curl safeguard: fingers only flex toward the palm.
  // If curl exceeds ~14 deg, verify dorsal _zAxis opposes flexion direction.
  _curlVec
    .copy(_yDistal)
    .addScaledVector(_yTip, 0.5)
    .normalize()
    .sub(_yAxis);
  _curlPerp.copy(_curlVec).addScaledVector(_yAxis, -_curlVec.dot(_yAxis));
  if (_curlPerp.length() > 0.24) {
    _curlPerp.normalize();
    if (_zAxis.dot(_curlPerp) > 0.15) {
      _zAxis.negate();
    }
  }

  if (ctx.flipRingSide) {
    _zAxis.negate();
  }

  // Guaranteed right-handed orthonormal basis (X = Y x Z, Z = X x Y)
  _xAxis.crossVectors(_yAxis, _zAxis).normalize();
  _zAxis.crossVectors(_xAxis, _yAxis).normalize();

  _rotMat.makeBasis(_xAxis, _yAxis, _zAxis);
  const quaternion = new THREE.Quaternion().setFromRotationMatrix(_rotMat);

  // 4. Tilt-invariant & distance-accurate finger width scale solver
  const pairs: Array<[THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, number]> = [
    [_p5, _p17, _w5, _w17, 1.2],
    [_p0, _p9, _w0, _w9, 1.1],
    [_p0, _p13, _w0, _w13, 1.0],
    [_p13, _p14, _w13, _w14, 1.4],
    [_p14, _p15, _w14, _w15, 0.8],
  ];

  let sumScreenXY = 0;
  let sumWorldXY = 0;
  for (const [pa, pb, wa, wb, weight] of pairs) {
    const sLen = Math.hypot(pb.x - pa.x, pb.y - pa.y);
    const wLenXY = Math.hypot(wb.x - wa.x, wb.y - wa.y);
    if (wLenXY > 0.02) {
      sumScreenXY += sLen * weight;
      sumWorldXY += wLenXY * weight;
    }
  }

  const metersToScene = sumWorldXY > 0.025 ? sumScreenXY / sumWorldXY : 14.0;

  // 3D Euclidean knuckle spacing & proximal phalanx length (rotation-invariant)
  const knuckleMidRing3D = _w13.distanceTo(_w9);
  const knuckleRingPinky3D = _w17.distanceTo(_w13);
  const avgKnuckleSpanMeters = (knuckleMidRing3D + knuckleRingPinky3D) * 0.5;
  const proximalLenMeters = _w14.distanceTo(_w13);

  // Adult ring finger radius (~8.6 mm) vs ~20.5 mm knuckle spacing (0.42x) & ~42 mm proximal length (0.205x)
  const sizeRatio = ctx.ringSizeIn ? THREE.MathUtils.clamp(ctx.ringSizeIn / 14, 0.86, 1.16) : 1.0;
  const fingerRadiusMeters =
    (avgKnuckleSpanMeters * 0.42 * 0.65 + proximalLenMeters * 0.205 * 0.35) * sizeRatio;

  const estimatedRadius = THREE.MathUtils.clamp(
    fingerRadiusMeters * metersToScene * ctx.userScaleMultiplier,
    0.045,
    0.85
  );

  const mcpPx = toScreenPixel(13);
  const pipPx = toScreenPixel(14);
  const dipPx = toScreenPixel(15);
  const tipPx = toScreenPixel(16);
  const ringPx = {
    x: THREE.MathUtils.lerp(mcpPx.x, pipPx.x, anchorT),
    y: THREE.MathUtils.lerp(mcpPx.y, pipPx.y, anchorT),
  };

  return {
    position,
    quaternion,
    scale: estimatedRadius,
    handedness: rawHandedness,
    confidence,
    fingerBendRad,
    debugPoints: {
      mcp: mcpPx,
      pip: pipPx,
      dip: dipPx,
      tip: tipPx,
      ringCenter: ringPx,
    },
  };
}

/**
 * Creates a tapered anatomical depth-writing cylinder aligned with local Y (inside the ring bore)
 * plus a soft contact-shadow collar so the real user's finger cleanly occludes the back band.
 */
export function createFingerOccluderMesh(): THREE.Group {
  const occluderGroup = new THREE.Group();
  occluderGroup.name = 'FingerDepthOccluderGroup';

  // Tapered finger shaft from MCP (-Y, 1.00) toward PIP (+Y, 0.92)
  const geo = new THREE.CylinderGeometry(0.92, 1.0, 3.2, 36, 1, false);
  const mat = new THREE.MeshBasicMaterial({
    colorWrite: false,
    depthWrite: true,
  });
  const cylinder = new THREE.Mesh(geo, mat);
  cylinder.renderOrder = 0;
  cylinder.name = 'FingerDepthOccluder';
  occluderGroup.add(cylinder);

  // Subtle soft contact shadow band where precious metal meets skin
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 64;
  shadowCanvas.height = 64;
  const sctx = shadowCanvas.getContext('2d');
  if (sctx) {
    const grad = sctx.createLinearGradient(0, 0, 0, 64);
    grad.addColorStop(0, 'rgba(20, 11, 9, 0)');
    grad.addColorStop(0.32, 'rgba(20, 11, 9, 0.16)');
    grad.addColorStop(0.5, 'rgba(20, 11, 9, 0.26)');
    grad.addColorStop(0.68, 'rgba(20, 11, 9, 0.16)');
    grad.addColorStop(1, 'rgba(20, 11, 9, 0)');
    sctx.fillStyle = grad;
    sctx.fillRect(0, 0, 64, 64);
  }
  const shadowTex = new THREE.CanvasTexture(shadowCanvas);
  shadowTex.colorSpace = THREE.SRGBColorSpace;

  const contactGeo = new THREE.CylinderGeometry(0.996, 1.004, 0.54, 36, 1, true);
  const contactMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
  });
  const contactShadow = new THREE.Mesh(contactGeo, contactMat);
  contactShadow.renderOrder = 0;
  contactShadow.name = 'FingerContactShadow';
  occluderGroup.add(contactShadow);

  return occluderGroup;
}
