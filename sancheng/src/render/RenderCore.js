import * as THREE from "three";

const SKY = 0x5c7ea3;
const FOG = 0x6c86a4;

function skyDome() {
  const c = document.createElement("canvas");
  c.width = 4;
  c.height = 256;
  const g = c.getContext("2d");
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, "#101b33");
  grad.addColorStop(0.35, "#2b4b78");
  grad.addColorStop(0.55, "#6b88aa");
  grad.addColorStop(0.68, "#d49b72");
  grad.addColorStop(1.0, "#242c38");
  g.fillStyle = grad;
  g.fillRect(0, 0, 4, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(
    new THREE.SphereGeometry(380, 24, 16),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false, depthWrite: false }),
  );
}

/** 場景、燈光、天空穹頂、霧效與 WebGL 渲染器（ACESFilmic 寫實色調）。 */
export class RenderCore {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(SKY);
    // 霧：遮蔽遠景載入邊界（與黃昏地平線銜接）
    this.scene.fog = new THREE.Fog(FOG, 95, 340);

    this.sky = skyDome();
    this.scene.add(this.sky);

    this.camera = new THREE.PerspectiveCamera(60, 1, 0.1, 450);

    this.ambient = new THREE.AmbientLight(0x9ab4dc, 0.48);
    this.hemi = new THREE.HemisphereLight(0xb8d4f4, 0x303542, 0.52);
    this.sun = new THREE.DirectionalLight(0xffdcb0, 2.3);
    this.sun.position.set(70, 85, 45);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const s = this.sun.shadow.camera;
    s.left = -70; s.right = 70; s.top = 70; s.bottom = -70; s.near = 1; s.far = 320;
    this.sun.shadow.bias = -0.0005;
    this.scene.add(this.ambient, this.hemi, this.sun, this.sun.target);

    this.resize = this.resize.bind(this);
    window.addEventListener("resize", this.resize);
    window.addEventListener("orientationchange", () => setTimeout(this.resize, 200));
    this.resize();
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /** 讓陰影範圍與天空穹頂跟隨目標 */
  followSun(target) {
    this.sun.target.position.copy(target);
    this.sun.position.set(target.x + 70, target.y + 85, target.z + 45);
    this.sky.position.set(target.x, 0, target.z);
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  get drawCalls() {
    return this.renderer.info.render.calls;
  }

  get triangles() {
    return this.renderer.info.render.triangles;
  }
}
