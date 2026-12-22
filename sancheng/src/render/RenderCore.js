import * as THREE from "three";

const SKY = 0x7fb4d8;

/** 場景、燈光、霧效與 WebGL 渲染器。 */
export class RenderCore {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(SKY);
    // 霧：遮蔽遠景載入邊界（背景色與霧色一致）
    this.scene.fog = new THREE.Fog(SKY, 80, 320);

    this.camera = new THREE.PerspectiveCamera(60, 1, 0.1, 400);

    this.ambient = new THREE.AmbientLight(0xbfd4ff, 0.55);
    this.hemi = new THREE.HemisphereLight(0xcfe6ff, 0x3a3f4a, 0.35);
    this.sun = new THREE.DirectionalLight(0xfff1d6, 2.2);
    this.sun.position.set(60, 100, 40);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const s = this.sun.shadow.camera;
    s.left = -60; s.right = 60; s.top = 60; s.bottom = -60; s.near = 1; s.far = 300;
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

  /** 讓陰影範圍跟隨目標，避免大地圖需要超大陰影貼圖 */
  followSun(target) {
    this.sun.target.position.copy(target);
    this.sun.position.set(target.x + 60, target.y + 100, target.z + 40);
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
