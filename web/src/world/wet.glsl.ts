/** What rain does to a surface. Goes after `surface()`'s other work, on the g-variables of surfaces.ts. */
export const WETNESS = /* glsl */ `
uniform sampler2D tMirror;
uniform mat4 uProject;
uniform float uMirror;
/** Rings where drops hit standing water, as a slope. */
vec2 rings(vec2 p, float at) {
  vec2 cell = floor(p), f = fract(p) - 0.5;
  float seed = hash12(cell + at), t = fract(SECONDS * (0.85 + 0.5 * seed) + seed * 7.0);
  vec2 q = f - (vec2(hash12(cell + at + 3.7), hash12(cell + at + 9.1)) - 0.5) * 0.55;
  float r = length(q), wave = r - t * 0.42;
  return q / max(r, 0.02) * sin(wave * 62.0) * smoothstep(0.075, 0.0, abs(wave)) * (1.0 - t) * (1.0 - t);
}
/** Level ground: low is how readily water stands here, soaks how much of it the ground swallows. */
void soakGround(float low, float soaks, float far) {
  if (WET < 0.005) return;
  float level = 1.0 - 0.60 * POOLS, pool = smoothstep(level, level + 0.09, low) * (1.0 - soaks);
  float film = WET * mix(1.0, 0.55, soaks);
  gAlbedo *= mix(1.0, mix(0.50, 0.62, soaks) + 0.28 * night, film); // lamps are all there is at night, so they get more to shine on
  gRough = mix(gRough, mix(0.34, 0.7, soaks), film);
  gRough = mix(gRough, 0.05, pool);
  vec2 slope = gNormal.xz * mix(1.0, 0.45, film * (1.0 - soaks)) * (1.0 - pool);
  float close = 1.0 - smoothstep(8.0, 34.0, far);
  if (RAIN > 0.02 && close > 0.0) slope += (rings(vWorld.xz * 2.6, 0.0) + rings(vWorld.xz * 3.7 + 11.0, 5.0)) * RAIN * close * mix(0.10, 0.34, pool) * (1.0 - soaks);
  gNormal = normalize(vec3(slope.x, 1.0, slope.y));
  if (soaks > 0.9) return;
  // The street mirrors the city: a clear picture in the puddles, a smeared one in the film of water between them.
  vec3 v = (cameraPosition - vWorld) / max(far, 0.01);
  float nv = clamp(dot(normalize(vec3(slope.x * 0.35, 1.0, slope.y * 0.35)), v), 0.0, 1.0), sheen = 0.02 + 0.98 * pow(1.0 - nv, 5.0);
  vec4 m4 = uProject * vec4(vWorld.x, 0.0, vWorld.z, 1.0);
  vec2 m = m4.xy / m4.w + slope * vec2(0.10, 0.22) * mix(0.9, 0.35, pool) * clamp(12.0 / far, 0.1, 1.0);
  vec2 inside = smoothstep(vec2(0.0), vec2(0.04), m) * (1.0 - smoothstep(vec2(0.96), vec2(1.0), m));
  float level_ = 1.0 - smoothstep(0.35, 0.8, abs(vWorld.y)); // bridges are too high for this mirror
  float here = uMirror * inside.x * inside.y * level_ * film;
  if (here < 0.004) return;
  float smear = mix(0.030, 0.0035, pool), shake = (hash12(gl_FragCoord.xy) - 0.5) * smear;
  vec3 image = texture2D(tMirror, m + vec2(0.0, shake)).rgb * 0.34;
  image += (texture2D(tMirror, m + vec2(0.0, smear + shake)).rgb + texture2D(tMirror, m + vec2(smear * 0.25, shake - smear)).rgb) * 0.21;
  image += (texture2D(tMirror, m + vec2(0.0, smear * 2.1 + shake)).rgb + texture2D(tMirror, m + vec2(-smear * 0.25, shake - smear * 2.1)).rgb) * 0.12;
  float shows = here * mix(0.62, 1.0, pool) * (1.0 - soaks);
  gGlow += min(image, vec3(9.0)) * sheen * shows;
  gSpec *= 1.0 - shows; // or the sky would shine twice
  gAlbedo *= 1.0 - sheen * shows;
}
/** Walls, roofs and kerbs: darker, and shinier where they lie level. */
void soakWall(float porous) {
  if (WET < 0.005) return;
  float up = smoothstep(0.35, 0.9, gNormal.y), runs = up + (1.0 - up) * (0.35 + 0.65 * smoothstep(0.35, 0.7, fbm(vec2(vWorld.x + vWorld.z, vWorld.y * 0.12) * 1.3)));
  gAlbedo *= 1.0 - 0.42 * WET * porous * runs * (1.0 - gMetal);
  gRough = mix(gRough, min(gRough, mix(0.5, 0.22, up)), WET * runs * 0.8);
}
`
