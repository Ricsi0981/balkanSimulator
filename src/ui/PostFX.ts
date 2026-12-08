import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

/**
 * "A realistic place, remembered through a bad 2002 photo" (design §15):
 * faded film colors, green shadows, grain, vignette. Also carries pain (no health bars:
 * blur, color loss, red edges) and drunk double vision.
 */
const FilmShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    time: { value: 0 },
    pain: { value: 0 },
    drunk: { value: 0 },
    flash: { value: 0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float time, pain, drunk, flash;
    varying vec2 vUv;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
      vec2 uv = vUv;
      // Drunk: wobble + double vision
      float w = drunk * 0.006;
      uv += vec2(sin(time * 1.3 + uv.y * 6.0), cos(time * 1.1 + uv.x * 5.0)) * w;
      vec3 c = texture2D(tDiffuse, uv).rgb;
      if (drunk > 0.0) {
        vec3 ghost = texture2D(tDiffuse, uv + vec2(sin(time * 0.7), cos(time * 0.9)) * drunk * 0.012).rgb;
        c = mix(c, ghost, clamp(drunk * 0.35, 0.0, 0.45));
      }
      // Faded film: lift blacks, roll off highlights, slight desaturation
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      c = mix(vec3(l), c, 0.86);
      c = c * 0.9 + 0.045;
      // Green-teal shadows, warm highlights
      c += vec3(-0.012, 0.02, 0.012) * (1.0 - smoothstep(0.0, 0.5, l));
      c += vec3(0.03, 0.012, -0.025) * smoothstep(0.5, 1.0, l);
      // Pain: color loss + red edges
      float vig = smoothstep(0.85, 0.25, distance(vUv, vec2(0.5)));
      c = mix(c, vec3(l) * vec3(1.0, 0.8, 0.8), pain * 0.6);
      c = mix(c * vec3(1.0, 0.35, 0.3), c, mix(1.0, vig, pain));
      // Vignette + grain
      c *= mix(0.8, 1.0, vig);
      // Film grain: fine, mostly in the mids, so flat walls don't crawl.
      float g = hash(floor(gl_FragCoord.xy) + fract(time * 7.0) * 113.0) - 0.5;
      c += g * 0.028 * (1.0 - abs(l - 0.5));
      c += flash;
      gl_FragColor = vec4(c, 1.0);
    }
  `,
};

export class PostFX {
  composer: EffectComposer;
  private film: ShaderPass;
  bloom: UnrealBloomPass;

  constructor(private renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
    // Multisampled HDR target: without it the whole chain renders with zero antialiasing
    // (jagged, shimmering edges on every balcony and railing).
    const pr = renderer.getPixelRatio();
    const rt = new THREE.WebGLRenderTarget(innerWidth * pr, innerHeight * pr, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(renderer, rt);
    this.composer.addPass(new RenderPass(scene, camera));
    // Only genuinely bright things (lamps, neon, embers) bloom, not sunlit walls.
    this.bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.4, 0.45, 0.92);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.film = new ShaderPass(FilmShader);
    this.composer.addPass(this.film);
  }

  setSize(w: number, h: number) {
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.composer.setSize(w, h);
  }

  /** Change MSAA samples (0 = off) and bloom at runtime. */
  setQuality(samples: number, bloom: boolean) {
    for (const rt of [this.composer.renderTarget1, this.composer.renderTarget2]) {
      if (rt.samples !== samples) { rt.samples = samples; rt.dispose(); }
    }
    this.bloom.enabled = bloom;
  }

  render(t: number, pain: number, drunk: number, flash: number) {
    const u = this.film.uniforms;
    u.time.value = t;
    u.pain.value = pain;
    u.drunk.value = drunk;
    u.flash.value = flash;
    this.composer.render();
  }
}
