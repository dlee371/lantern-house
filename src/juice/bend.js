import * as THREE from 'three';

// The gently curved ground. Every solid thing sinks a little the further it is
// from the camera's focus, so the world rolls away like the top of a hill.
// It is done in the graphics card, so positions in the game stay flat and simple.
export const bend = { amount: { value: 0 }, origin: { value: new THREE.Vector2() } };
const none = { value: 0 };

// Must run before the first material is used.
export function installBend() {
  THREE.ShaderChunk.project_vertex = /* glsl */`
    vec4 mvPosition = vec4(transformed, 1.0);
    #ifdef USE_INSTANCING
      mvPosition = instanceMatrix * mvPosition;
    #endif
    vec4 bentWorld = modelMatrix * mvPosition;
    vec2 fromFocus = bentWorld.xz - bendOrigin;
    bentWorld.y -= bendAmount * (fromFocus.y * fromFocus.y + fromFocus.x * fromFocus.x * 0.35);
    mvPosition = viewMatrix * bentWorld;
    gl_Position = projectionMatrix * mvPosition;`;
  THREE.Material.prototype.onBeforeCompile = function addBend(shader) {
    if (this.isShaderMaterial) return;
    // Shadows are worked out on the flat version, which keeps them attached
    shader.uniforms.bendAmount = this.isMeshDepthMaterial ? none : bend.amount;
    shader.uniforms.bendOrigin = bend.origin;
    shader.vertexShader = `uniform float bendAmount;\nuniform vec2 bendOrigin;\n${shader.vertexShader}`;
  };
}

// The same bend for a single point, for labels that follow things.
export function bendPoint(p) {
  const dx = p.x - bend.origin.value.x; const dz = p.z - bend.origin.value.y;
  p.y -= bend.amount.value * (dz * dz + dx * dx * 0.35);
  return p;
}
