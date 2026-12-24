// Styles d'affichage (ombré, filaire, rendu), analyse zébrée, dépouille.
// Complète la classe Viewport (viewport.js).
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export const withStyles = (Base) => class extends Base {
  // Styles : 0 ombré + arêtes, 1 ombré, 2 filaire, 3 rendu (Black Book ch. 10, In-canvas Render :
  // éclairage d'ambiance, matière satinée, ombre portée sur le plan de travail).
  setAppearance(a) { this.appearance = a; this.applyStyle(); }
  cycleStyle() { this.style = (this.style + 1) % 4; this.applyStyle(); return this.style; }
  applyStyle() {
    const render = this.style === 3, r = this.renderer;
    this.material.wireframe = this.style === 2;
    if (this.edges) this.edges.visible = this.style === 0 && !this.partHidden;
    if (render && !this.env) this.env = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = render ? this.env : null;
    r.toneMapping = render ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping; r.toneMappingExposure = 0.8;
    this.material.envMapIntensity = 0.6; if (render) { this.gridWas = this.grid.visible; this.grid.visible = this.axes.visible = false; } else if (this.gridWas != null) { this.grid.visible = this.axes.visible = this.gridWas; this.gridWas = null; }
    const a = this.appearance; // apparence choisie (appearance.js), sinon le gris du style
    Object.assign(this.material, a ? { roughness: a.roughness, metalness: a.metalness, color: new THREE.Color(a.color), opacity: a.opacity } : render ? { roughness: 0.45, metalness: 0.3, color: new THREE.Color(0x7d8fa3), opacity: 1 } : { roughness: 0.5, metalness: 0.1, color: new THREE.Color(0x8c9aa8), opacity: 1 }); this.material.needsUpdate = true;
    r.shadowMap.enabled = render; this.sun.castShadow = render;
    if (this.part) this.part.castShadow = render;
    if (render && !this.ground) {
      this.ground = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShadowMaterial({ opacity: 0.35 })); this.ground.receiveShadow = true;
      this.scene.add(this.ground);
    }
    if (this.ground) {
      this.ground.visible = render;
      if (render && this.part) {
        const b = new THREE.Box3().setFromObject(this.part), c = b.getCenter(new THREE.Vector3()), sz = b.getSize(new THREE.Vector3()), k = 4 * Math.max(sz.x, sz.y, 10);
        this.ground.scale.set(k, k, 1); this.ground.position.set(c.x, c.y, b.min.z - 0.01);
        Object.assign(this.sun.shadow.camera, { left: -k, right: k, top: k, bottom: -k, far: 10 * k }); this.sun.position.copy(c).add(new THREE.Vector3(1, -2, 3).multiplyScalar(k)); this.sun.target.position.copy(c); this.sun.target.updateMatrixWorld();
        this.sun.shadow.camera.updateProjectionMatrix(); this.sun.shadow.mapSize.set(2048, 2048);
      }
    }
  }
  toggleGrid() { this.grid.visible = !this.grid.visible; this.axes.visible = this.grid.visible; return this.grid.visible; }

  // Analyse zébrée (Black Book ch. 8, Zebra Analysis) : bandes réfléchies sur la pièce ; des
  // bandes qui se cassent révèlent une discontinuité de surface.
  toggleZebra() {
    this.zebra = !this.zebra;
    if (!this.zebraMat) this.zebraMat = new THREE.ShaderMaterial({
      vertexShader: 'varying vec3 vN; varying vec3 vV; void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'varying vec3 vN; varying vec3 vV; void main() { vec3 r = reflect(-vV, normalize(vN)); float s = step(0.5, fract(r.y * 5.0)); gl_FragColor = vec4(vec3(0.08 + 0.85 * s), 1.0); }',
    });
    if (this.part) { if (this.zebra) this.part.geometry.computeVertexNormals(); this.part.material = this.zebra ? this.zebraMat : this.material; }
    return this.zebra;
  }

  // Analyse de dépouille (Black Book ch. 8, Draft Analysis) : direction de démoulage +z ; vert si
  // la face est en dépouille (> 1°), jaune si verticale, rouge si en contre-dépouille.
  toggleDraft() {
    this.draftOn = !this.draftOn;
    if (!this.draftMat) this.draftMat = new THREE.ShaderMaterial({
      vertexShader: 'varying vec3 vN; void main() { vN = normalize(normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec3 vN; void main() { float s = normalize(vN).z; vec3 c = s > 0.0175 ? vec3(0.2, 0.7, 0.3) : (s > -0.0175 ? vec3(0.95, 0.8, 0.2) : vec3(0.85, 0.25, 0.2)); gl_FragColor = vec4(c, 1.0); }',
    });
    if (this.part) { if (this.draftOn) this.part.geometry.computeVertexNormals(); this.part.material = this.draftOn ? this.draftMat : this.material; }
    return this.draftOn;
  }
};
