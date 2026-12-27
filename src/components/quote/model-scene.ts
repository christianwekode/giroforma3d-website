import {
  AmbientLight,
  BufferAttribute,
  Box3,
  BufferGeometry,
  Color,
  DirectionalLight,
  GridHelper,
  Group,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShadowMaterial,
  Vector3,
  WebGLRenderer,
} from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { toCreasedNormals } from "three/addons/utils/BufferGeometryUtils.js";
import type { Triangles } from "@/lib/slicer/types";

const GRID_CELL = 10;
/** Separación entre las bases cuando hay que imprimir en varias tandas, en mm. */
const BED_GAP = 20;
const START = new Vector3(-0.75, -1, 0.62).normalize();
/** Aire alrededor de la pieza, para que no quede debajo de los botones. */
const MARGIN = 1.32;
const MIN_ZOOM = 0.35;
const MAX_ZOOM = 3;
/** Lado de la foto para los correos, en píxeles, y aire alrededor de la pieza. */
const SNAPSHOT_SIZE = 288;
const SNAPSHOT_MARGIN = 1.05;
/** Suavizar las caras de una malla enorme bloquearía la página. */
const MAX_SMOOTH_TRIANGLES = 120_000;

/** Escena con las piezas sobre la base de la impresora, una base por tanda. Solo dibuja cuando algo cambia. */
export class ModelScene {
  private renderer: WebGLRenderer;
  private scene = new Scene();
  private grids = new Group();
  private camera = new PerspectiveCamera(30);
  private controls: OrbitControls;
  private material = new MeshStandardMaterial({ roughness: 0.6, metalness: 0 });
  private observer: ResizeObserver;
  private radius = 1;
  private center = new Vector3();
  private frame = 0;
  private animation = 0;
  private reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  constructor(
    private container: HTMLElement,
    beds: Triangles[],
    color: string,
    bedSize: [number, number],
  ) {
    this.renderer = new WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    container.append(this.renderer.domElement);

    this.camera.up.set(0, 0, 1);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enablePan = false;
    this.controls.enableZoom = false;
    this.controls.maxPolarAngle = Math.PI * 0.54;
    this.controls.addEventListener("change", this.requestRender);
    // En el móvil, deslizar en vertical sigue moviendo la página y en horizontal gira la pieza.
    this.renderer.domElement.style.touchAction = "pan-y";
    this.renderer.domElement.addEventListener("wheel", this.onWheel, { passive: false });

    this.material.color = new Color(color);
    const side = Math.ceil(Math.max(...bedSize) / GRID_CELL) * GRID_CELL;
    const spots = beds.map((_, i) => bedPosition(i, beds.length, side + BED_GAP));
    this.addModels(beds, spots);
    this.addGrids(side, spots);
    this.fit(false);

    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(container);
    this.resize();
  }

  setColor(color: string) {
    this.material.color = new Color(color);
    this.requestRender();
  }

  /** Gira la vista un cuarto de vuelta. */
  rotate(angle = Math.PI / 2) {
    const offset = this.camera.position.clone().sub(this.center);
    this.moveTo((t) => offset.clone().applyAxisAngle(new Vector3(0, 0, 1), angle * t));
  }

  /** `factor` mayor que 1 acerca y menor que 1 aleja. */
  zoom(factor: number, animated = true) {
    const offset = this.camera.position.clone().sub(this.center);
    const distance = offset.length();
    const target = Math.min(this.fitDistance() / MIN_ZOOM, Math.max(this.fitDistance() / MAX_ZOOM, distance / factor));
    this.moveTo((t) => offset.clone().setLength(distance + (target - distance) * t), animated);
  }

  /** Vuelve a la vista inicial, con la pieza entera. */
  fit(animated = true) {
    const from = this.camera.position.clone().sub(this.center);
    const to = START.clone().setLength(this.fitDistance());
    this.moveTo((t) => {
      const length = from.length() + (to.length() - from.length()) * t;
      return from.clone().normalize().lerp(START, t).setLength(length);
    }, animated);
  }

  /** Foto cuadrada de la pieza entera, desde la vista inicial. */
  snapshot(): Promise<Blob | null> {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = SNAPSHOT_SIZE;
    const context = canvas.getContext("2d")!;
    const camera = new PerspectiveCamera(this.camera.fov, 1, this.camera.near, this.camera.far);
    camera.up.copy(this.camera.up);
    const distance = (this.radius * SNAPSHOT_MARGIN) / Math.sin((camera.fov * Math.PI) / 360);
    camera.position.copy(START).setLength(distance).add(this.center);
    camera.lookAt(this.center);

    const { width, height } = this.renderer.domElement;
    const side = Math.min(width, height);
    // Se dibuja en el centro del visor y se copia antes de que el navegador llegue a enseñarlo.
    camera.setViewOffset(side, side, (side - width) / 2, (side - height) / 2, width, height);
    this.grids.visible = false;
    this.renderer.render(this.scene, camera);
    this.grids.visible = true;
    context.fillStyle = "#ebebeb";
    context.fillRect(0, 0, SNAPSHOT_SIZE, SNAPSHOT_SIZE);
    context.drawImage(
      this.renderer.domElement,
      (width - side) / 2, (height - side) / 2, side, side,
      0, 0, SNAPSHOT_SIZE, SNAPSHOT_SIZE,
    );
    this.render();
    return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
  }

  dispose() {
    this.observer.disconnect();
    cancelAnimationFrame(this.frame);
    cancelAnimationFrame(this.animation);
    this.controls.dispose();
    this.renderer.domElement.removeEventListener("wheel", this.onWheel);
    this.scene.traverse((object) => {
      if (object instanceof Mesh || object instanceof GridHelper) object.geometry.dispose();
    });
    this.material.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }

  private addModels(beds: Triangles[], spots: Vector3[]) {
    const smooth = beds.reduce((sum, bed) => sum + bed.length / 9, 0) <= MAX_SMOOTH_TRIANGLES;
    const bounds = new Box3();
    beds.forEach((triangles, i) => {
      let geometry = new BufferGeometry();
      geometry.setAttribute("position", new BufferAttribute(triangles.slice(), 3));
      geometry.computeBoundingBox();
      const { min, max } = geometry.boundingBox!;
      geometry.translate(spots[i].x - (min.x + max.x) / 2, spots[i].y - (min.y + max.y) / 2, -min.z);
      if (smooth) geometry = toCreasedNormals(geometry, Math.PI / 6);
      else geometry.computeVertexNormals();
      geometry.computeBoundingBox();
      bounds.union(geometry.boundingBox!);

      const mesh = new Mesh(geometry, this.material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.scene.add(mesh);
    });
    bounds.getCenter(this.center);
    this.radius = bounds.getSize(new Vector3()).length() / 2;
    // El alcance de la cámara depende de la pieza: si no, las muy grandes no se verían.
    this.camera.near = this.radius * 0.05;
    this.camera.far = this.radius * 60 + 1000;

    const key = new DirectionalLight(0xffffff, 2.2);
    key.position.set(0.35, -1.1, 2).multiplyScalar(this.radius * 3).add(this.center);
    key.target.position.copy(this.center);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.radius = 6;
    key.shadow.normalBias = this.radius * 0.006;
    const reach = this.radius * 1.6;
    Object.assign(key.shadow.camera, {
      left: -reach,
      right: reach,
      top: reach,
      bottom: -reach,
      near: this.radius * 0.5,
      far: this.radius * 12,
    });
    const fill = new DirectionalLight(0xffffff, 0.8);
    fill.position.set(-1.4, -0.4, 0.5).multiplyScalar(this.radius * 3).add(this.center);
    fill.target.position.copy(this.center);
    const sky = new HemisphereLight(0xffffff, 0xb9b4ae, 1.35);
    sky.position.set(0, 0, 1);
    this.scene.add(key, key.target, fill, fill.target, sky, new AmbientLight(0xffffff, 0.3));

    const shadow = new Mesh(new PlaneGeometry(reach * 6, reach * 6), new ShadowMaterial({ opacity: 0.14 }));
    shadow.receiveShadow = true;
    shadow.position.set(this.center.x, this.center.y, -this.radius * 0.002);
    this.scene.add(shadow);
  }

  private addGrids(side: number, spots: Vector3[]) {
    for (const spot of spots) {
      const grid = new GridHelper(side, side / GRID_CELL, 0xd3d3d3, 0xd3d3d3);
      grid.rotateX(Math.PI / 2);
      grid.position.set(spot.x, spot.y, -this.radius * 0.004);
      this.grids.add(grid);
    }
    this.scene.add(this.grids);
  }

  private fitDistance() {
    const vertical = (this.camera.fov * Math.PI) / 360;
    const horizontal = Math.atan(Math.tan(vertical) * Math.min(1, this.camera.aspect));
    return (this.radius * MARGIN) / Math.sin(horizontal);
  }

  private moveTo(path: (t: number) => Vector3, animated = true) {
    cancelAnimationFrame(this.animation);
    const place = (t: number) => {
      this.camera.position.copy(path(t)).add(this.center);
      this.controls.target.copy(this.center);
      this.controls.update();
      this.requestRender();
    };
    if (!animated || this.reducedMotion) return place(1);
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / 350);
      place(1 - (1 - t) ** 3);
      if (t < 1) this.animation = requestAnimationFrame(step);
    };
    this.animation = requestAnimationFrame(step);
  }

  /** Pellizcar en el panel táctil o Ctrl + rueda. La rueda sola sigue moviendo la página. */
  private onWheel = (event: WheelEvent) => {
    if (!event.ctrlKey) return;
    event.preventDefault();
    this.zoom(Math.exp(-event.deltaY * 0.01), false);
  };

  private resize() {
    const { clientWidth: width, clientHeight: height } = this.container;
    if (!width || !height) return;
    const zoom = this.fitDistance() / this.camera.position.distanceTo(this.center);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.camera.position.sub(this.center).setLength(this.fitDistance() / zoom).add(this.center);
    this.renderer.setSize(width, height);
    this.controls.update();
    this.render();
  }

  private requestRender = () => {
    this.frame ||= requestAnimationFrame(() => {
      this.frame = 0;
      this.render();
    });
  };

  private render() {
    this.renderer.render(this.scene, this.camera);
  }
}

/** Centro de cada base: en una cuadrícula lo más cuadrada posible, de izquierda a derecha y hacia el fondo. */
function bedPosition(index: number, total: number, step: number): Vector3 {
  const columns = Math.ceil(Math.sqrt(total));
  const rows = Math.ceil(total / columns);
  const column = index % columns;
  const row = Math.floor(index / columns);
  return new Vector3((column - (columns - 1) / 2) * step, (row - (rows - 1) / 2) * step, 0);
}
