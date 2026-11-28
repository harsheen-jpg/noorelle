import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  BandStyle,
  CaratWeight,
  DiamondColor,
  DiamondShape,
  MetalType,
  RingConfig,
  SettingStyle,
} from '../types';
import { detectSoftwareWebGL } from './threeUtils';

/**
 * Ring Coordinate Convention:
 * - Inner bore radius = 1.0 (normalized so AR scales directly to finger radius).
 * - Finger passes through the local Y axis (XZ plane holds the circular band).
 * - Centre diamond & gallery sit at (0, 0, +1.0 + bandThickness) facing +Z (dorsal side of finger).
 */

interface MetalProfile {
  color: number;
  roughness: number;
  metalness: number;
  clearcoat: number;
  clearcoatRoughness: number;
  anisotropy: number;
  envMapIntensity: number;
}

const METAL_PARAMS: Record<MetalType, MetalProfile> = {
  'Yellow Gold': {
    color: 0xd9a036,
    roughness: 0.125,
    metalness: 1.0,
    clearcoat: 0.16,
    clearcoatRoughness: 0.06,
    anisotropy: 0.25,
    envMapIntensity: 1.55,
  },
  'White Gold': {
    color: 0xf4f6f9,
    roughness: 0.055,
    metalness: 1.0,
    clearcoat: 0.48,
    clearcoatRoughness: 0.03,
    anisotropy: 0.2,
    envMapIntensity: 1.7,
  },
  'Rose Gold': {
    color: 0xd67c66,
    roughness: 0.13,
    metalness: 1.0,
    clearcoat: 0.16,
    clearcoatRoughness: 0.06,
    anisotropy: 0.25,
    envMapIntensity: 1.55,
  },
  Silver: {
    color: 0xbec7d2,
    roughness: 0.21,
    metalness: 0.93,
    clearcoat: 0.1,
    clearcoatRoughness: 0.14,
    anisotropy: 0.62,
    envMapIntensity: 1.42,
  },
};

interface DiamondOpticalProfile {
  surfaceColor: number;
  coreColor: number;
  deepShadowColor: number;
  attenuationColor: number;
  tintStrength: number;
  dispersionBoost: number;
  minAlphaAR: number;
  maxAlphaAR: number;
}

const DIAMOND_OPTICAL_PARAMS: Record<DiamondColor, DiamondOpticalProfile> = {
  'Classic White': {
    surfaceColor: 0xf7faff,
    coreColor: 0xe6effa,
    deepShadowColor: 0x18212e,
    attenuationColor: 0xeaf2ff,
    tintStrength: 0.08,
    dispersionBoost: 1.25,
    minAlphaAR: 0.78,
    maxAlphaAR: 0.99,
  },
  'Blush Pink': {
    surfaceColor: 0xffeff5,
    coreColor: 0xf69eba,
    deepShadowColor: 0x5c1831,
    attenuationColor: 0xf5a8c2,
    tintStrength: 0.68,
    dispersionBoost: 0.92,
    minAlphaAR: 0.84,
    maxAlphaAR: 0.99,
  },
  'Sapphire Blue': {
    surfaceColor: 0xe8f3ff,
    coreColor: 0x2563eb,
    deepShadowColor: 0x071845,
    attenuationColor: 0x2b6cf0,
    tintStrength: 0.86,
    dispersionBoost: 0.85,
    minAlphaAR: 0.86,
    maxAlphaAR: 0.99,
  },
  'Ruby Red': {
    surfaceColor: 0xfff0f2,
    coreColor: 0xdc1e45,
    deepShadowColor: 0x450613,
    attenuationColor: 0xd92146,
    tintStrength: 0.88,
    dispersionBoost: 0.82,
    minAlphaAR: 0.86,
    maxAlphaAR: 0.99,
  },
  Champagne: {
    surfaceColor: 0xfff6ea,
    coreColor: 0xdba25e,
    deepShadowColor: 0x4a2a0d,
    attenuationColor: 0xdfb074,
    tintStrength: 0.68,
    dispersionBoost: 1.0,
    minAlphaAR: 0.84,
    maxAlphaAR: 0.99,
  },
  'Fancy Yellow': {
    surfaceColor: 0xfffbe6,
    coreColor: 0xfacc15,
    deepShadowColor: 0x5c3f05,
    attenuationColor: 0xf9d126,
    tintStrength: 0.8,
    dispersionBoost: 1.05,
    minAlphaAR: 0.84,
    maxAlphaAR: 0.99,
  },
};

// Anatomically calibrated carat radii relative to inner bore radius 1.0 (~8.65 mm finger radius)
const CARAT_SCALE: Record<CaratWeight, number> = {
  0.5: 0.295,
  1: 0.375,
  1.5: 0.428,
  2: 0.468,
};

function getShapeRatios(shape: DiamondShape): { sx: number; sy: number } {
  switch (shape) {
    case 'Round':
      return { sx: 1.0, sy: 1.0 };
    case 'Oval':
      return { sx: 0.78, sy: 1.28 };
    case 'Princess':
      return { sx: 0.88, sy: 0.88 };
    case 'Emerald':
      return { sx: 0.73, sy: 1.08 };
    case 'Pear':
      return { sx: 0.78, sy: 1.32 };
  }
}

/**
 * Evaluates a point along the exact silhouette contour of any diamond cut in XY plane.
 * Used for custom contour Halos and custom contour Bezels so they match the stone geometry snugly.
 */
function sampleShapeContour(
  shape: DiamondShape,
  angle: number,
  radius: number,
  expand = 0
): [number, number] {
  const { sx, sy } = getShapeRatios(shape);
  if (shape === 'Round' || shape === 'Oval' || shape === 'Pear') {
    let x = Math.cos(angle) * (radius * sx + expand);
    let y = Math.sin(angle) * (radius * sy + expand);
    if (shape === 'Pear') {
      const ny = Math.sin(angle);
      if (ny > 0) {
        x *= 1 - 0.56 * Math.pow(ny, 1.35);
        y *= 1 + 0.12 * ny;
      } else {
        x *= 1 + 0.1 * Math.abs(ny);
      }
    }
    return [x, y];
  }

  // Octagonal / chamfered square superellipse-like perimeter for Princess & Emerald
  const hx = radius * sx + expand;
  const hy = radius * sy + expand;
  const chamfer = shape === 'Emerald' ? 0.24 : 0.08;
  const cx = hx * (1 - chamfer);
  const cy = hy * (1 - chamfer);
  const verts: Array<[number, number]> = [
    [hx, cy],
    [cx, hy],
    [-cx, hy],
    [-hx, cy],
    [-hx, -cy],
    [-cx, -hy],
    [cx, -hy],
    [hx, -cy],
  ];

  // Interpolate smoothly around the 8-vertex octagon perimeter by normalized angle [0, 2PI)
  const norm = (((angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI * 2);
  const total = verts.length;
  const pos = norm * total;
  const idx0 = Math.floor(pos) % total;
  const idx1 = (idx0 + 1) % total;
  const t = pos - Math.floor(pos);
  return [
    THREE.MathUtils.lerp(verts[idx0][0], verts[idx1][0], t),
    THREE.MathUtils.lerp(verts[idx0][1], verts[idx1][1], t),
  ];
}

function applyMetalProfile(mat: THREE.MeshPhysicalMaterial, metal: MetalType): void {
  const p = METAL_PARAMS[metal];
  mat.name = `NoorelleMetal__${metal}`;
  mat.userData = { noorelleKind: 'metal', metalType: metal };
  mat.color.setHex(p.color);
  mat.metalness = p.metalness;
  mat.roughness = p.roughness;
  mat.clearcoat = p.clearcoat;
  mat.clearcoatRoughness = p.clearcoatRoughness;
  mat.anisotropy = p.anisotropy;
  mat.specularIntensity = 1.0;
  mat.specularColor.setHex(0xffffff);
  mat.envMapIntensity = p.envMapIntensity;
  mat.needsUpdate = true;
}

export function createMetalMaterial(metal: MetalType): THREE.MeshPhysicalMaterial {
  const mat = new THREE.MeshPhysicalMaterial();
  applyMetalProfile(mat, metal);
  return mat;
}

/**
 * Injects internal pavilion multi-facet Total Internal Reflection, RGB prismatic dispersion,
 * and gemstone crystal absorption into a MeshPhysicalMaterial so diamonds render with
 * crisp transparent depth, dark-to-bright scintillation contrast, and natural fire in both Studio & AR.
 */
function applyDiamondOpticalShader(
  mat: THREE.MeshPhysicalMaterial,
  diamondColor: DiamondColor,
  forAR: boolean
): void {
  const profile = DIAMOND_OPTICAL_PARAMS[diamondColor] ?? DIAMOND_OPTICAL_PARAMS['Classic White'];

  mat.name = `NoorelleDiamond__${diamondColor}`;
  mat.userData = { noorelleKind: 'diamond', diamondColor };
  mat.color.setHex(profile.surfaceColor);
  mat.metalness = 0.02;
  mat.roughness = 0.005;
  mat.ior = 2.417;
  mat.reflectivity = 1.0;
  mat.clearcoat = 1.0;
  mat.clearcoatRoughness = 0.006;
  mat.specularIntensity = 1.0;
  mat.specularColor.setHex(0xffffff);
  mat.iridescence = 0.35;
  mat.iridescenceIOR = 1.45;
  mat.iridescenceThicknessMinimum = 140;
  mat.iridescenceThicknessMaximum = 380;
  mat.dispersion = 0.065 * profile.dispersionBoost;
  mat.envMapIntensity = forAR ? 2.55 : 2.75;
  mat.flatShading = true;

  if (forAR) {
    mat.transmission = 0;
    mat.transparent = true;
    mat.opacity = 1.0;
    mat.depthWrite = true;
  } else {
    const isSoft = detectSoftwareWebGL();
    mat.transmission = isSoft ? 0 : 0.32;
    mat.thickness = 0.9;
    mat.attenuationColor.setHex(profile.attenuationColor);
    mat.attenuationDistance = 1.65;
    mat.transparent = false;
    mat.opacity = 1.0;
  }

  mat.customProgramCacheKey = () =>
    `noorelle-diamond-optics-v3-${forAR ? 'ar' : 'studio'}-${diamondColor}`;

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uGemCoreColor = { value: new THREE.Color(profile.coreColor) };
    shader.uniforms.uGemDeepColor = { value: new THREE.Color(profile.deepShadowColor) };
    shader.uniforms.uTintStrength = { value: profile.tintStrength };
    shader.uniforms.uDispersionBoost = { value: profile.dispersionBoost };
    shader.uniforms.uIsAR = { value: forAR ? 1.0 : 0.0 };
    shader.uniforms.uMinAlpha = { value: profile.minAlphaAR };
    shader.uniforms.uMaxAlpha = { value: profile.maxAlphaAR };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vDiamondLocalPos;
varying vec3 vStoneAxisX;
varying vec3 vStoneAxisY;
varying vec3 vStoneAxisZ;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vDiamondLocalPos = position;
vStoneAxisX = normalize(normalMatrix * vec3(1.0, 0.0, 0.0));
vStoneAxisY = normalize(normalMatrix * vec3(0.0, 1.0, 0.0));
vStoneAxisZ = normalize(normalMatrix * vec3(0.0, 0.0, 1.0));`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform vec3 uGemCoreColor;
uniform vec3 uGemDeepColor;
uniform float uTintStrength;
uniform float uDispersionBoost;
uniform float uIsAR;
uniform float uMinAlpha;
uniform float uMaxAlpha;
varying vec3 vDiamondLocalPos;
varying vec3 vStoneAxisX;
varying vec3 vStoneAxisY;
varying vec3 vStoneAxisZ;`
      )
      .replace(
        '#include <opaque_fragment>',
        `{
  vec3 dViewDir = normalize(vViewPosition);
  vec3 dNormal = normalize(normal);
  float dNdotV = clamp(abs(dot(dNormal, dViewDir)), 0.0, 1.0);
  float dFresnel = 0.172 + 0.828 * pow(1.0 - dNdotV, 4.0);

  // Virtual 16-fold pavilion geometry inside the crystal so flat table & star facets reveal deep internal cuts
  float locAngle = atan(vDiamondLocalPos.y, vDiamondLocalPos.x);
  float locRad = length(vDiamondLocalPos.xy);
  float sectorA = floor(locAngle * 2.546479 + 0.5) / 2.546479;
  float sectorB = floor((locAngle + 0.196349) * 2.546479 + 0.5) / 2.546479;
  float ringZone = step(0.11, locRad);
  float activeSector = mix(sectorA, sectorB, ringZone);

  vec3 pavLocal = normalize(vec3(
    cos(activeSector) * (0.64 + 0.12 * ringZone),
    sin(activeSector) * (0.64 + 0.12 * ringZone),
    -0.74
  ));
  vec3 pavViewNorm = normalize(
    vStoneAxisX * pavLocal.x +
    vStoneAxisY * pavLocal.y +
    vStoneAxisZ * pavLocal.z
  );

  // Primary refraction into diamond (IOR 2.417) + twin Total Internal Reflection bounces off virtual pavilion walls
  vec3 rayIn = refract(-dViewDir, dNormal, 1.0 / 2.417);
  if (dot(rayIn, rayIn) < 0.001) {
    rayIn = reflect(-dViewDir, dNormal);
  }
  vec3 bounce1 = normalize(reflect(rayIn, pavViewNorm));
  vec3 oppPavNorm = normalize(vec3(-pavViewNorm.x, -pavViewNorm.y, pavViewNorm.z));
  vec3 bounce2 = normalize(reflect(bounce1, oppPavNorm));

  vec3 orthoT = normalize(cross(bounce2, abs(bounce2.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
  vec3 orthoB = normalize(cross(bounce2, orthoT));
  float dispSpread = 0.062 * uDispersionBoost;

  vec3 internalRadiant = vec3(0.0);
  #ifdef USE_ENVMAP
    #ifdef ENVMAP_TYPE_PMREM
      vec3 wDirR = transformDirectionByInverseViewMatrix(normalize(bounce2 + orthoT * dispSpread), viewMatrix);
      vec3 wDirG = transformDirectionByInverseViewMatrix(bounce2, viewMatrix);
      vec3 wDirB = transformDirectionByInverseViewMatrix(normalize(bounce2 - orthoT * dispSpread + orthoB * (dispSpread * 0.45)), viewMatrix);

      float envR = dot(textureLod(envMap, envMapRotation * wDirR, 0.0).rgb, vec3(0.299, 0.587, 0.114));
      float envG = dot(textureLod(envMap, envMapRotation * wDirG, 0.0).rgb, vec3(0.299, 0.587, 0.114));
      float envB = dot(textureLod(envMap, envMapRotation * wDirB, 0.0).rgb, vec3(0.299, 0.587, 0.114));

      // Sharp contrast threshold for authentic dark-vs-blazing pavilion facet contrast
      vec3 rgbDisp = pow(clamp(vec3(envR, envG, envB) * 1.15, 0.0, 4.0), vec3(1.25));
      float facetMask = smoothstep(0.18, 0.88, max(max(rgbDisp.r, rgbDisp.g), rgbDisp.b));

      vec3 wSurfRefl = transformDirectionByInverseViewMatrix(reflect(-dViewDir, dNormal), viewMatrix);
      vec3 surfEnv = textureLod(envMap, envMapRotation * wSurfRefl, 0.0).rgb;

      vec3 gemBody = mix(uGemDeepColor, uGemCoreColor * 1.35, 0.25 + 0.75 * facetMask);
      vec3 whiteCrystal = mix(uGemDeepColor, vec3(1.0), 0.18 + 0.82 * facetMask);
      vec3 coloredRefract = mix(whiteCrystal, gemBody, uTintStrength);

      // Preserve prismatic fire on bright facets while grounding dark shadow facets cleanly
      vec3 prismFire = (rgbDisp - vec3(dot(rgbDisp, vec3(0.3333)))) * (0.85 * uDispersionBoost) + rgbDisp;
      internalRadiant = coloredRefract * (0.35 + 1.25 * prismFire) + surfEnv * (0.45 * dFresnel);
    #endif
  #endif

  // Keep crisp white crown Fresnel & direct key-light specular sparkles on top of colored/white crystal depth
  vec3 crownSpecular = outgoingLight * (0.42 + 0.72 * dFresnel);
  float specLuma = dot(crownSpecular, vec3(0.2126, 0.7152, 0.0722));
  vec3 neutralFlash = vec3(smoothstep(0.65, 2.2, specLuma) * 0.75);

  outgoingLight = mix(crownSpecular, internalRadiant + crownSpecular * 0.62 + neutralFlash, 0.72);

  if (uIsAR > 0.5) {
    float sparkEnergy = clamp(specLuma * 0.55 + dFresnel * 1.1, 0.0, 1.0);
    diffuseColor.a = clamp(mix(uMinAlpha, uMaxAlpha, sparkEnergy), 0.0, 1.0);
  }
}
#include <opaque_fragment>`
      );
  };

  mat.needsUpdate = true;
}

export function createDiamondMaterial(
  diamondColor: DiamondColor = 'Classic White',
  forAR = false
): THREE.MeshPhysicalMaterial {
  const mat = new THREE.MeshPhysicalMaterial();
  applyDiamondOpticalShader(mat, diamondColor, forAR);
  return mat;
}

/**
 * Generates multi-tier 57/58-facet Brilliant Cut (Round, Oval, Pear) or 3-step concentric
 * Emerald / Princess cut BufferGeometry, oriented with table facing +Z and culet pointing -Z.
 */
export function createDiamondGeometry(shape: DiamondShape, radius: number): THREE.BufferGeometry {
  const positions: number[] = [];

  const pushTri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => {
    positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  };

  if (shape === 'Round' || shape === 'Oval' || shape === 'Pear') {
    // 16-fold girdle with 8 table/star/kite mains -> 58 distinct brilliant-style facets
    const mains = 8;
    const girdleSteps = 16;

    const distort = (angle: number, r: number): [number, number] =>
      sampleShapeContour(shape, angle, r, 0);

    const tableZ = radius * 0.34;
    const starZ = radius * 0.22;
    const crownKiteZ = radius * 0.12;
    const girdleTopZ = radius * 0.025;
    const girdleBotZ = -radius * 0.035;
    const pavMidZ = -radius * 0.35;
    const culetZ = -radius * 0.69;

    const tableCenter = new THREE.Vector3(0, 0, tableZ);
    const culet = new THREE.Vector3(0, shape === 'Pear' ? radius * 0.04 : 0, culetZ);

    const ringTable: THREE.Vector3[] = [];
    const ringStarMid: THREE.Vector3[] = [];
    const ringCrownKite: THREE.Vector3[] = [];
    const ringGirdleTop: THREE.Vector3[] = [];
    const ringGirdleBot: THREE.Vector3[] = [];
    const ringPavMid: THREE.Vector3[] = [];

    for (let i = 0; i < mains; i++) {
      const a0 = (i / mains) * Math.PI * 2;
      const aHalf = ((i + 0.5) / mains) * Math.PI * 2;

      const [tx, ty] = distort(a0, radius * 0.56);
      ringTable.push(new THREE.Vector3(tx, ty, tableZ));

      const [sx, sy] = distort(aHalf, radius * 0.72);
      ringStarMid.push(new THREE.Vector3(sx, sy, starZ));

      const [kx, ky] = distort(a0, radius * 0.84);
      ringCrownKite.push(new THREE.Vector3(kx, ky, crownKiteZ));

      const [px, py] = distort(aHalf, radius * 0.48);
      ringPavMid.push(new THREE.Vector3(px, py, pavMidZ));
    }

    for (let i = 0; i < girdleSteps; i++) {
      const ag = (i / girdleSteps) * Math.PI * 2;
      const [gx, gy] = distort(ag, radius);
      ringGirdleTop.push(new THREE.Vector3(gx, gy, girdleTopZ));
      ringGirdleBot.push(new THREE.Vector3(gx, gy, girdleBotZ));
    }

    // Crown: Table octagon + 8 Star facets + 8 Bezel Kites + 16 Upper Girdle facets
    for (let i = 0; i < mains; i++) {
      const next = (i + 1) % mains;
      const gMain = (i * 2) % girdleSteps;
      const gHalf = (i * 2 + 1) % girdleSteps;
      const gNext = (i * 2 + 2) % girdleSteps;

      pushTri(tableCenter, ringTable[i], ringTable[next]);
      pushTri(ringTable[i], ringStarMid[i], ringTable[next]);

      // Kite bezel split around star mid
      pushTri(ringTable[i], ringCrownKite[i], ringStarMid[i]);
      pushTri(ringTable[next], ringStarMid[i], ringCrownKite[next]);

      // Upper girdle triangles
      pushTri(ringCrownKite[i], ringGirdleTop[gMain], ringGirdleTop[gHalf]);
      pushTri(ringCrownKite[i], ringGirdleTop[gHalf], ringStarMid[i]);
      pushTri(ringStarMid[i], ringGirdleTop[gHalf], ringGirdleTop[gNext]);
      pushTri(ringStarMid[i], ringGirdleTop[gNext], ringCrownKite[next]);
    }

    // Girdle + Pavilion main & lower girdle facets
    for (let i = 0; i < girdleSteps; i++) {
      const next = (i + 1) % girdleSteps;
      pushTri(ringGirdleTop[i], ringGirdleBot[i], ringGirdleTop[next]);
      pushTri(ringGirdleTop[next], ringGirdleBot[i], ringGirdleBot[next]);
    }

    for (let i = 0; i < mains; i++) {
      const prevMain = (i + mains - 1) % mains;
      const gMain = (i * 2) % girdleSteps;
      const gHalf = (i * 2 + 1) % girdleSteps;
      const gNext = (i * 2 + 2) % girdleSteps;

      pushTri(ringGirdleBot[gMain], ringPavMid[prevMain], ringPavMid[i]);
      pushTri(ringGirdleBot[gMain], ringPavMid[i], ringGirdleBot[gHalf]);
      pushTri(ringGirdleBot[gHalf], ringPavMid[i], ringGirdleBot[gNext]);

      pushTri(ringPavMid[prevMain], culet, ringPavMid[i]);
      pushTri(ringGirdleBot[gMain], culet, ringPavMid[prevMain]);
    }
  } else {
    // Emerald (hall-of-mirrors 3-step cut) or Princess (square chevron cut)
    const isEmerald = shape === 'Emerald';
    const { sx, sy } = getShapeRatios(shape);
    const hx = radius * sx;
    const hy = radius * sy;
    const chamfer = isEmerald ? 0.24 : 0.08;

    const makeRect = (rx: number, ry: number, z: number): THREE.Vector3[] => {
      const cx = rx * (1 - chamfer);
      const cy = ry * (1 - chamfer);
      return [
        new THREE.Vector3(cx, ry, z),
        new THREE.Vector3(-cx, ry, z),
        new THREE.Vector3(-rx, cy, z),
        new THREE.Vector3(-rx, -cy, z),
        new THREE.Vector3(-cx, -ry, z),
        new THREE.Vector3(cx, -ry, z),
        new THREE.Vector3(rx, -cy, z),
        new THREE.Vector3(rx, cy, z),
      ];
    };

    const tableZ = radius * 0.31;
    const step1Z = radius * 0.21;
    const step2Z = radius * 0.11;
    const girdleTopZ = radius * 0.025;
    const girdleBotZ = -radius * 0.035;
    const pav1Z = -radius * 0.24;
    const pav2Z = -radius * 0.48;
    const culetZ = -radius * 0.69;

    const tableRing = makeRect(hx * 0.56, hy * 0.6, tableZ);
    const step1Ring = makeRect(hx * 0.72, hy * 0.75, step1Z);
    const step2Ring = makeRect(hx * 0.87, hy * 0.89, step2Z);
    const gTopRing = makeRect(hx, hy, girdleTopZ);
    const gBotRing = makeRect(hx, hy, girdleBotZ);
    const pav1Ring = makeRect(hx * 0.68, hy * 0.72, pav1Z);
    const pav2Ring = makeRect(hx * 0.36, hy * 0.4, pav2Z);

    const tableCenter = new THREE.Vector3(0, 0, tableZ);
    const keelTop = new THREE.Vector3(0, isEmerald ? hy * 0.2 : 0, culetZ);
    const keelBot = new THREE.Vector3(0, isEmerald ? -hy * 0.2 : 0, culetZ);

    const connectRings = (upper: THREE.Vector3[], lower: THREE.Vector3[]) => {
      for (let i = 0; i < 8; i++) {
        const next = (i + 1) % 8;
        pushTri(upper[i], lower[i], upper[next]);
        pushTri(upper[next], lower[i], lower[next]);
      }
    };

    for (let i = 0; i < 8; i++) {
      const next = (i + 1) % 8;
      pushTri(tableCenter, tableRing[i], tableRing[next]);
    }
    connectRings(tableRing, step1Ring);
    connectRings(step1Ring, step2Ring);
    connectRings(step2Ring, gTopRing);
    connectRings(gTopRing, gBotRing);
    connectRings(gBotRing, pav1Ring);
    connectRings(pav1Ring, pav2Ring);

    for (let i = 0; i < 8; i++) {
      const next = (i + 1) % 8;
      const target = i < 2 || i === 7 ? keelTop : i >= 3 && i <= 5 ? keelBot : null;
      if (target) {
        pushTri(pav2Ring[i], target, pav2Ring[next]);
      } else if (i === 2) {
        pushTri(pav2Ring[2], keelBot, keelTop);
        pushTri(pav2Ring[2], keelBot, pav2Ring[3]);
      } else {
        pushTri(pav2Ring[6], keelTop, keelBot);
        pushTri(pav2Ring[6], keelTop, pav2Ring[7]);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Builds a comfort-fit swept band in the XZ plane with exact inner radius = 1.0.
 */
function createComfortBandGeometry(style: BandStyle): THREE.BufferGeometry {
  const innerRadius = 1.0;
  const radialSegs = 80;
  const profileSegs = 22;

  const positions: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= radialSegs; i++) {
    const theta = (i / radialSegs) * Math.PI * 2;
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);

    const headProximity = Math.max(0, cosT);
    const thickness =
      style === 'Knife Edge'
        ? 0.135 - headProximity * 0.015
        : style === 'Pavé'
        ? 0.128
        : 0.118 - headProximity * 0.01;
    const halfWidth =
      style === 'Pavé'
        ? 0.125
        : style === 'Knife Edge'
        ? 0.118
        : 0.11 - headProximity * 0.012;

    for (let j = 0; j <= profileSegs; j++) {
      const phi = (j / profileSegs) * Math.PI * 2;
      const cP = Math.cos(phi);
      const sP = Math.sin(phi);

      let radialOffset: number;
      let yOffset: number;

      if (style === 'Knife Edge') {
        if (cP >= 0) {
          radialOffset = thickness * (0.45 + 0.55 * Math.pow(cP, 1.35));
          yOffset = halfWidth * sP * (1 - 0.35 * cP);
        } else {
          radialOffset = thickness * 0.45 * (1 + cP);
          yOffset = halfWidth * sP;
        }
      } else if (style === 'Pavé') {
        const outerR =
          cP > 0
            ? thickness * (0.86 + 0.14 * Math.cos(sP * 1.2))
            : thickness * 0.5 * (1 + cP);
        radialOffset = Math.max(0, outerR);
        yOffset = halfWidth * Math.sign(sP) * Math.pow(Math.abs(sP), 0.78);
      } else {
        radialOffset = thickness * 0.5 * (1 + cP);
        yOffset = halfWidth * sP;
      }

      const r = innerRadius + radialOffset;
      positions.push(r * sinT, yOffset, r * cosT);
    }
  }

  const stride = profileSegs + 1;
  for (let i = 0; i < radialSegs; i++) {
    for (let j = 0; j < profileSegs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a twisted double-helix braided metal band with inner bore clearance >= 1.0.
 */
function createTwistedBandMeshes(metalMat: THREE.Material): THREE.Mesh[] {
  const meshes: THREE.Mesh[] = [];
  const segs = 128;
  const turns = 6;
  const baseRadius = 1.062;
  const strandOffset = 0.044;
  const tubeRadius = 0.048;

  for (const strandPhase of [0, Math.PI]) {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i < segs; i++) {
      const theta = (i / segs) * Math.PI * 2;
      // Smoothly taper twist amplitude right under the center gallery (theta near 0)
      const twistEnvelope = 0.45 + 0.55 * (1 - Math.pow(Math.max(0, Math.cos(theta)), 3));
      const helixAngle = theta * turns + strandPhase;

      const r = baseRadius + Math.cos(helixAngle) * strandOffset * twistEnvelope;
      const y = Math.sin(helixAngle) * strandOffset * 1.25 * twistEnvelope;
      pts.push(new THREE.Vector3(Math.sin(theta) * r, y, Math.cos(theta) * r));
    }

    const curve = new THREE.CatmullRomCurve3(pts, true);
    const geo = new THREE.TubeGeometry(curve, 128, tubeRadius, 14, true);
    const mesh = new THREE.Mesh(geo, metalMat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    meshes.push(mesh);
  }

  return meshes;
}

/**
 * Builds a closed-contour bezel collar wrapping cleanly around any diamond cut.
 */
function createContourBezelMesh(
  shape: DiamondShape,
  stoneRadius: number,
  stoneCenterZ: number,
  metalMat: THREE.Material
): THREE.Mesh {
  const segs = 64;
  const innerExpand = stoneRadius * 0.015;
  const outerExpand = stoneRadius * 0.14 + 0.025;
  const topZ = stoneCenterZ + stoneRadius * 0.16;
  const botZ = stoneCenterZ - stoneRadius * 0.24;
  const bevelZ = topZ - stoneRadius * 0.045;

  const positions: number[] = [];
  const indices: number[] = [];

  // 4-point cross-section around perimeter: inner-bot, inner-top, outer-top-bevel, outer-bot
  for (let i = 0; i <= segs; i++) {
    const ang = (i / segs) * Math.PI * 2;
    const [ix, iy] = sampleShapeContour(shape, ang, stoneRadius, innerExpand);
    const [ox, oy] = sampleShapeContour(shape, ang, stoneRadius, outerExpand);
    const [bx, by] = sampleShapeContour(shape, ang, stoneRadius, outerExpand * 0.72);

    positions.push(
      ix * 0.82,
      iy * 0.82,
      botZ,
      ix,
      iy,
      topZ,
      bx,
      by,
      topZ,
      ox,
      oy,
      bevelZ,
      ox * 0.88,
      oy * 0.88,
      botZ
    );
  }

  const stride = 5;
  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < stride - 1; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
    // Close bottom face
    const a = i * stride + (stride - 1);
    const b = (i + 1) * stride + (stride - 1);
    const c = (i + 1) * stride;
    const d = i * stride;
    indices.push(a, b, d, b, c, d);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(geo, metalMat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Builds the complete multi-part 3D ring Group supporting all combinations of
 * Diamond Shape, Carat Weight, Precious Metal, Band Style, and Setting Style.
 */
export function buildRingGroup(config: RingConfig, options?: { forAR?: boolean }): THREE.Group {
  const forAR = options?.forAR ?? false;
  const setting: SettingStyle = config.setting ?? 'Solitaire';
  const diamondColor: DiamondColor = config.diamondColor ?? 'Classic White';
  const group = new THREE.Group();
  group.name = 'NoorelleRing';

  const metalMat = createMetalMaterial(config.metal);
  // Selected diamond colour applies exclusively to the main gemstone; halo & pavé melee stones remain Classic White
  const centerDiamondMat = createDiamondMaterial(diamondColor, forAR);
  const accentDiamondMat =
    diamondColor === 'Classic White'
      ? centerDiamondMat
      : createDiamondMaterial('Classic White', forAR);

  // 1. Primary Shank / Band
  if (config.band === 'Twisted') {
    createTwistedBandMeshes(metalMat).forEach((m) => group.add(m));
  } else if (config.band === 'Split Shank') {
    const baseBand = new THREE.Mesh(createComfortBandGeometry('Classic'), metalMat);
    baseBand.castShadow = true;
    baseBand.receiveShadow = true;
    group.add(baseBand);

    for (const side of [-1, 1]) {
      const pts: THREE.Vector3[] = [];
      for (let k = 0; k <= 16; k++) {
        const t = k / 16;
        const angle = (t - 0.5) * Math.PI * 0.88;
        const splitSpread = Math.pow(Math.cos((t - 0.5) * Math.PI), 1.4) * 0.14 * side;
        const r = 1.07 + Math.pow(Math.cos((t - 0.5) * Math.PI), 2) * 0.07;
        pts.push(new THREE.Vector3(Math.sin(angle) * r, splitSpread, Math.cos(angle) * r));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 32, 0.044, 12, false), metalMat);
      tube.castShadow = true;
      group.add(tube);
    }
  } else {
    const bandMesh = new THREE.Mesh(createComfortBandGeometry(config.band), metalMat);
    bandMesh.castShadow = true;
    bandMesh.receiveShadow = true;
    group.add(bandMesh);
  }

  // Cathedral Shoulder Arches (if Cathedral)
  if (config.band === 'Cathedral') {
    for (const side of [-1, 1]) {
      const archCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.74, 0, 0.8),
        new THREE.Vector3(side * 0.5, 0, 1.08),
        new THREE.Vector3(side * 0.27, 0, 1.24),
      ]);
      const archMesh = new THREE.Mesh(
        new THREE.TubeGeometry(archCurve, 20, 0.042, 12, false),
        metalMat
      );
      archMesh.castShadow = true;
      group.add(archMesh);
    }
  }

  // 2. Stone dimensions & Gallery Basket
  const stoneRadius = CARAT_SCALE[config.carat];
  const { sx: stoneScaleX, sy: stoneScaleY } = getShapeRatios(config.shape);

  const basketZ = 1.2 + stoneRadius * 0.34;
  const stoneCenterZ = basketZ + stoneRadius * 0.24;

  // Base bridge seat connecting shank to gallery
  const seatGeo = new THREE.CylinderGeometry(
    stoneRadius * 0.42,
    stoneRadius * 0.28,
    0.18,
    24
  );
  seatGeo.rotateX(Math.PI / 2);
  const seatMesh = new THREE.Mesh(seatGeo, metalMat);
  seatMesh.position.set(0, 0, 1.12);
  seatMesh.castShadow = true;
  group.add(seatMesh);

  // Under-bezel gallery collar
  const collarGeo = new THREE.TorusGeometry(stoneRadius * 0.66, 0.028, 12, 36);
  const collarMesh = new THREE.Mesh(collarGeo, metalMat);
  collarMesh.position.set(0, 0, basketZ - stoneRadius * 0.08);
  collarMesh.scale.set(stoneScaleX, stoneScaleY, 1);
  collarMesh.castShadow = true;
  group.add(collarMesh);

  // 3. Setting Architecture (Solitaire / Halo / Bezel)
  if (setting === 'Bezel') {
    const bezelMesh = createContourBezelMesh(config.shape, stoneRadius, stoneCenterZ, metalMat);
    group.add(bezelMesh);
  } else {
    // Eagle-claw prongs (used on both Solitaire & inner seat of Halo)
    const prongAngles =
      config.shape === 'Round'
        ? [0, 1, 2, 3, 4, 5].map((i) => (i / 6) * Math.PI * 2 + Math.PI / 6)
        : config.shape === 'Pear'
        ? [Math.PI * 0.5, Math.PI * 1.1, Math.PI * 1.5, Math.PI * 1.9]
        : [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75];

    const prongRadius = 0.028;
    const tipGeo = new THREE.SphereGeometry(prongRadius * 1.02, 10, 10);

    prongAngles.forEach((ang) => {
      const [cx, cy] = sampleShapeContour(config.shape, ang, stoneRadius * 0.94, 0);

      const prongCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(cx * 0.42, cy * 0.42, 1.11),
        new THREE.Vector3(cx * 0.98, cy * 0.98, basketZ),
        new THREE.Vector3(cx * 0.93, cy * 0.93, stoneCenterZ + stoneRadius * 0.14),
      ]);
      const prongMesh = new THREE.Mesh(
        new THREE.TubeGeometry(prongCurve, 12, prongRadius, 8, false),
        metalMat
      );
      prongMesh.castShadow = true;
      group.add(prongMesh);

      const tipMesh = new THREE.Mesh(tipGeo, metalMat);
      tipMesh.position.set(cx * 0.92, cy * 0.92, stoneCenterZ + stoneRadius * 0.15);
      group.add(tipMesh);
    });
  }

  // Halo Cushion Frame & Encircling Calibrated Halo Diamonds
  if (setting === 'Halo') {
    const haloOffset = 0.088;
    const haloSegs = 64;
    const haloPts: THREE.Vector3[] = [];
    const haloSeatZ = stoneCenterZ - stoneRadius * 0.06;

    for (let i = 0; i < haloSegs; i++) {
      const ang = (i / haloSegs) * Math.PI * 2;
      const [hx, hy] = sampleShapeContour(config.shape, ang, stoneRadius, haloOffset);
      haloPts.push(new THREE.Vector3(hx, hy, haloSeatZ));
    }

    const haloCurve = new THREE.CatmullRomCurve3(haloPts, true);
    const haloFrameMesh = new THREE.Mesh(
      new THREE.TubeGeometry(haloCurve, 72, 0.045, 12, true),
      metalMat
    );
    haloFrameMesh.castShadow = true;
    haloFrameMesh.receiveShadow = true;
    group.add(haloFrameMesh);

    const haloCount = config.carat >= 1.5 ? 22 : 18;
    const haloStoneGeo = createDiamondGeometry('Round', 0.044);
    const haloBeadGeo = new THREE.SphereGeometry(0.015, 8, 8);

    for (let i = 0; i < haloCount; i++) {
      const ang = (i / haloCount) * Math.PI * 2;
      const [hx, hy] = sampleShapeContour(config.shape, ang, stoneRadius, haloOffset);
      const haloStone = new THREE.Mesh(haloStoneGeo, accentDiamondMat);
      haloStone.name = `NoorelleHaloDiamond_${i}`;
      haloStone.position.set(hx, hy, haloSeatZ + 0.036);
      group.add(haloStone);

      // Shared micro-prong bead between halo stones
      const midAng = ((i + 0.5) / haloCount) * Math.PI * 2;
      const [bx, by] = sampleShapeContour(config.shape, midAng, stoneRadius, haloOffset + 0.014);
      const bead = new THREE.Mesh(haloBeadGeo, metalMat);
      bead.position.set(bx, by, haloSeatZ + 0.042);
      group.add(bead);
    }
  }

  // 4. Center Lab-Grown Diamond
  const diamondGeo = createDiamondGeometry(config.shape, stoneRadius);
  const diamondMesh = new THREE.Mesh(diamondGeo, centerDiamondMat);
  diamondMesh.name = 'NoorelleCenterDiamond';
  diamondMesh.position.set(0, 0, stoneCenterZ);
  diamondMesh.castShadow = true;
  group.add(diamondMesh);

  // 5. Pavé Accent Stones & Micro-Beads along Upper Shoulders
  if (config.band === 'Pavé') {
    const meleeGeo = createDiamondGeometry('Round', 0.046);
    const beadGeo = new THREE.SphereGeometry(0.014, 8, 8);
    const countPerSide = 8;
    const startAngle = setting === 'Halo' ? 0.34 : 0.25;

    for (const side of [-1, 1]) {
      for (let i = 1; i <= countPerSide; i++) {
        const angle = side * (startAngle + i * 0.11);
        const r = 1.124;
        const melee = new THREE.Mesh(meleeGeo, accentDiamondMat);
        melee.name = `NoorelleMeleeDiamond_${side}_${i}`;
        melee.position.set(Math.sin(angle) * r, 0, Math.cos(angle) * r);
        melee.lookAt(Math.sin(angle) * (r + 1), 0, Math.cos(angle) * (r + 1));
        group.add(melee);

        // Twin micro-beads flanking each pavé stone
        for (const ySide of [-0.044, 0.044]) {
          const bead = new THREE.Mesh(beadGeo, metalMat);
          bead.position.set(Math.sin(angle) * (r + 0.008), ySide, Math.cos(angle) * (r + 0.008));
          group.add(bead);
        }
      }
    }
  }

  return group;
}

/**
 * Exports a Three.js ring group to a binary .glb ArrayBuffer via GLTFExporter.
 */
export async function exportRingToGLB(ringGroup: THREE.Group): Promise<ArrayBuffer> {
  const exporter = new GLTFExporter();
  return new Promise((resolve, reject) => {
    exporter.parse(
      ringGroup,
      (result) => {
        if (result instanceof ArrayBuffer) {
          resolve(result);
        } else {
          const json = JSON.stringify(result);
          const buf = new TextEncoder().encode(json).buffer;
          resolve(buf);
        }
      },
      (error) => reject(error),
      { binary: true }
    );
  });
}

function resolveMetalTypeFromMaterial(mat: THREE.Material): MetalType | null {
  const userMetal = mat.userData?.metalType as MetalType | undefined;
  if (userMetal && METAL_PARAMS[userMetal]) return userMetal;

  if (mat.name.startsWith('NoorelleMetal__')) {
    const candidate = mat.name.replace('NoorelleMetal__', '') as MetalType;
    if (METAL_PARAMS[candidate]) return candidate;
  }

  if (mat instanceof THREE.MeshStandardMaterial) {
    // Fallback heuristic for external uploaded .glb models based on RGB warmth
    const c = mat.color;
    if (c.r > c.b * 1.45 && c.g > c.b * 1.2) return 'Yellow Gold';
    if (c.r > c.g * 1.15 && c.r > c.b * 1.2) return 'Rose Gold';
    if (mat.metalness > 0.85 && mat.roughness < 0.12) return 'White Gold';
  }
  return null;
}

function resolveDiamondColorFromMaterial(mat: THREE.Material): DiamondColor {
  const userColor = mat.userData?.diamondColor as DiamondColor | undefined;
  if (userColor && DIAMOND_OPTICAL_PARAMS[userColor]) return userColor;

  if (mat.name.startsWith('NoorelleDiamond__')) {
    const candidate = mat.name.replace('NoorelleDiamond__', '') as DiamondColor;
    if (DIAMOND_OPTICAL_PARAMS[candidate]) return candidate;
  }

  return 'Classic White';
}

/**
 * Loads an actual GLB ArrayBuffer using Three.js GLTFLoader.
 */
export async function loadRingWithGLTFLoader(
  buffer: ArrayBuffer,
  options?: { enhanceMaterialsForAR?: boolean }
): Promise<THREE.Group> {
  const loader = new GLTFLoader();
  const gltf = await loader.parseAsync(buffer, '');
  const root = new THREE.Group();
  root.add(gltf.scene);

  if (options?.enhanceMaterialsForAR) {
    const upgradedDiamonds = new Map<DiamondColor, THREE.MeshPhysicalMaterial>();
    const upgradedMetals = new Map<string, THREE.MeshPhysicalMaterial>();

    gltf.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh && mesh.material) {
        const isDiamond =
          mesh.name.includes('Diamond') ||
          (!Array.isArray(mesh.material) &&
            (mesh.material.userData?.noorelleKind === 'diamond' ||
              mesh.material.name.startsWith('NoorelleDiamond__')));

        if (isDiamond) {
          const origMat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
          const dColor = resolveDiamondColorFromMaterial(origMat);
          let physical = upgradedDiamonds.get(dColor);
          if (!physical) {
            physical = createDiamondMaterial(dColor, true);
            upgradedDiamonds.set(dColor, physical);
          }
          mesh.material = physical;
        } else {
          const origMat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
          const detectedMetal = resolveMetalTypeFromMaterial(origMat);

          if (detectedMetal) {
            let metalPhys = upgradedMetals.get(detectedMetal);
            if (!metalPhys) {
              metalPhys = createMetalMaterial(detectedMetal);
              upgradedMetals.set(detectedMetal, metalPhys);
            }
            mesh.material = metalPhys;
          } else if (origMat instanceof THREE.MeshStandardMaterial) {
            origMat.envMapIntensity = 1.55;
            origMat.metalness = Math.max(origMat.metalness, 0.9);
            origMat.roughness = THREE.MathUtils.clamp(origMat.roughness, 0.06, 0.24);
            origMat.needsUpdate = true;
          }
        }
      }
    });
  }
  return root;
}
