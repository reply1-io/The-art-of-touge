// Photo detail for surfaces with no texture coordinates of their own (walls, bridges, tunnels,
// gutters): a grey photo (average mid-grey) projected from the world on all three axes and
// blended by the surface's facing, then multiplied into the colour. So a material keeps its own
// colour and gets the photo's grain, at the photo's real size, wherever it is.
import * as THREE from 'three';

const cache = new Map();
export function photoTexture(name, colour = false) {
  const key = `${name}|${colour}`;
  if (cache.has(key)) return cache.get(key);
  const t = new THREE.TextureLoader().load(`${import.meta.env?.BASE_URL ?? './'}textures/${name}`);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 8;
  cache.set(key, t);
  return t;
}

// opts: size (metres a tile), contrast, greyOnly (with vertex colours: only where the colour is
// grey, e.g. the concrete gutter beside a green verge).
export function addPhotoDetail(mat, name, { size = 1.2, contrast = 1, greyOnly = false } = {}) {
  const prev = mat.onBeforeCompile;
  const prevKey = mat.customProgramCacheKey?.bind(mat);
  mat.onBeforeCompile = (sh, r) => {
    prev?.(sh, r);
    sh.uniforms.pdMap = { value: photoTexture(name) };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPdPos;\nvarying vec3 vPdN;')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        {
          mat4 pdM = modelMatrix;
          #ifdef USE_INSTANCING
          pdM = modelMatrix * instanceMatrix;
          #endif
          vPdPos = (pdM * vec4(transformed, 1.0)).xyz;
          vPdN = normalize(mat3(pdM) * objectNormal);
        }`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D pdMap;\nvarying vec3 vPdPos;\nvarying vec3 vPdN;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          vec3 w = pow(abs(normalize(vPdN)), vec3(4.0));
          w /= (w.x + w.y + w.z);
          vec3 p = vPdPos / ${size.toFixed(3)};
          float d = texture2D(pdMap, p.zy).r * w.x + texture2D(pdMap, p.xz).r * w.y + texture2D(pdMap, p.xy).r * w.z;
          float k = max(0.0, (d * 2.0 - 1.0) * ${contrast.toFixed(3)} + 1.0);
          ${
            greyOnly
              ? `#ifdef USE_COLOR
          float grey = 1.0 - clamp((vColor.g - vColor.b - 0.035) / 0.035, 0.0, 1.0);
          k = mix(1.0, k, grey);
          #endif`
              : ''
          }
          diffuseColor.rgb *= k;
        }`,
      );
  };
  mat.customProgramCacheKey = () => `${prevKey ? prevKey() : ''}|pd:${name}:${size}:${contrast}:${greyOnly}`;
  mat.needsUpdate = true;
  return mat;
}
