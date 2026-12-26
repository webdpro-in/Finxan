import {
  ACESFilmicToneMapping, AdditiveBlending, BackSide, BufferGeometry, CanvasTexture, CylinderGeometry, DirectionalLight, ExtrudeGeometry, Float32BufferAttribute, Group, HemisphereLight, LinearMipmapLinearFilter, Mesh, MeshBasicMaterial,
  MeshPhysicalMaterial, MeshStandardMaterial, NoColorSpace, PCFShadowMap, Path, PerspectiveCamera, PlaneGeometry, PMREMGenerator, RepeatWrapping, Scene, ShaderMaterial, Shape, ShapeGeometry, SphereGeometry, SRGBColorSpace, Texture, TextureLoader, Vector2, WebGLRenderer,
} from "three";
import { mergeGeometries, toCreasedNormals } from "three/addons/utils/BufferGeometryUtils.js";

/** Where the laptop is and how it is held. Angles are in degrees, x and y are the middle of its base in CSS pixels, `width` is its width in pixels. */
export type Hold = { x: number; y: number; width: number; rx: number; ry: number; rz: number; lid: number };
export type Laptop = { draw(h: Hold, screen: number): boolean; size(w: number, h: number): void; dark(on: boolean): void; ready: Promise<void>; dispose(): void };

const W = 3.1, D = 2.06, T = 0.1, LID = 2.02, LT = 0.04, FAR = 8.4;
const KEYS_W = 2.56, U = KEYS_W / 14.5, KEYS_Z = -0.85, GAP = 0.02;
type Key = { x: number; z: number; w: number; d: number; main: string; top?: string; side?: "l" | "r" };

/** A US keyboard, row by row. Widths are in key units and every row adds up to 14.5. */
function keyboard(): Key[] {
  const out: Key[] = [], rows: [string, number, string?, ("l" | "r")?][][] = [
    ["esc", "F1", "F2", "F3", "F4", "F5", "F6", "F7", "F8", "F9", "F10", "F11", "F12", ""].map((k) => [k, 14.5 / 14]),
    [..."`1234567890-="].map((k, i) => [k, 1, "~!@#$%^&*()_+"[i]] as [string, number, string]).concat([["delete", 1.5, undefined, "r"] as never]),
    [["tab", 1.5, undefined, "l"], ..."QWERTYUIOP".split("").map((k) => [k, 1] as [string, number]), ["[", 1, "{"], ["]", 1, "}"], ["\\", 1, "|"]],
    [["caps", 1.8, undefined, "l"], ..."ASDFGHJKL".split("").map((k) => [k, 1] as [string, number]), [";", 1, ":"], ["'", 1, "\""], ["return", 1.7, undefined, "r"]],
    [["shift", 2.3, undefined, "l"], ..."ZXCVBNM".split("").map((k) => [k, 1] as [string, number]), [",", 1, "<"], [".", 1, ">"], ["/", 1, "?"], ["shift", 2.2, undefined, "r"]],
    [["fn", 1], ["ctrl", 1], ["alt", 1], ["cmd", 1.25], ["", 5], ["cmd", 1.25], ["alt", 1]],
  ];
  let z = KEYS_Z;
  rows.forEach((row, r) => {
    const d = r === 0 ? U * 0.66 : U; let x = -KEYS_W / 2;
    for (const [main, w, top, side] of row) { out.push({ x: x + (w * U) / 2, z: z + d / 2, w: w * U - GAP, d: d - GAP, main, top, side }); x += w * U; }
    if (r === 5) for (const [main, col, half] of [["←", 0, 1], ["↑", 1, 0], ["↓", 1, 1], ["→", 2, 1]] as const) out.push({ x: x + (col + 0.5) * U, z: z + (half ? 0.75 : 0.25) * d, w: U - GAP, d: d / 2 - GAP * 0.62, main });
    z += d;
  });
  return out;
}
const KEYS_D = U * 5.66;

const round = (w: number, h: number, r: number, cx = 0, cy = 0, P: typeof Shape | typeof Path = Shape) => { const s = new P(), x = cx - w / 2, y = cy - h / 2; s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false); s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false); s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false); s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false); return s as Shape; };
/** A solid with softly rounded edges, from z = 0 to z = depth. */
const solid = (s: Shape, depth: number, bevel: number, seg = 4, curve = 12) => {
  const g = toCreasedNormals(new ExtrudeGeometry(s, { depth: depth - bevel * 2, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: seg, curveSegments: curve }).translate(0, 0, bevel), 0.6), p = g.getAttribute("position"), n = g.getAttribute("normal");
  // The large faces are truly flat. Without this the rounded edges would bend their light.
  for (let i = 0; i < p.count; i += 3) { const z = p.getZ(i); if (Math.abs(z - p.getZ(i + 1)) + Math.abs(z - p.getZ(i + 2)) < 1e-6) for (let k = i; k < i + 3; k++) n.setXYZ(k, 0, 0, z > depth / 2 ? 1 : -1); }
  return g;
};
/** Turns a shape drawn on the wall into one lying on the desk, seen from above. */
const flat = <G extends BufferGeometry>(g: G, y: number) => { g.rotateX(-Math.PI / 2).translate(0, y, 0); return g; };
const canvas = (w: number, h: number, paint: (c: CanvasRenderingContext2D) => void, mips = 8) => { const c = document.createElement("canvas"); c.width = w; c.height = h; paint(c.getContext("2d")!); const t = new CanvasTexture(c); t.anisotropy = mips; t.colorSpace = SRGBColorSpace; return t; };

/** The sky the metal reflects: deep blue above, a bright horizon, cloud light from below, one soft sun and one thin rim light. */
function sky(renderer: WebGLRenderer, dark: boolean) {
  const scene = new Scene(), m = new ShaderMaterial({ side: BackSide, uniforms: { k: { value: dark ? 0.3 : 1 } }, vertexShader: "varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}", fragmentShader: `varying vec3 d;uniform float k;
    float box(vec3 n,vec3 c,vec2 s,float e){vec3 r=normalize(cross(vec3(0.,1.,0.),c)),u=cross(c,r);float z=dot(n,c);if(z<=0.)return 0.;vec2 q=abs(vec2(dot(n,r),dot(n,u))/z)-s;return smoothstep(e,-e,max(q.x,q.y));}
    void main(){vec3 n=normalize(d);vec3 c=mix(vec3(.70,.78,.86),vec3(.10,.17,.27),smoothstep(-.02,.65,n.y));c=mix(c,vec3(.50,.58,.66),smoothstep(.0,-.5,n.y));c*=k;
    c+=vec3(1.,.97,.92)*box(n,normalize(vec3(-.75,.8,.45)),vec2(.5,.34),.16)*mix(2.2,7.,k);c+=vec3(.85,.94,1.)*box(n,normalize(vec3(.95,.35,.1)),vec2(.10,.75),.07)*mix(2.,4.5,k);c+=vec3(.9,.96,1.)*box(n,normalize(vec3(0.,.5,-1.)),vec2(1.1,.12),.1)*mix(1.6,3.,k);gl_FragColor=vec4(c,1.);}` });
  const ball = new Mesh(new SphereGeometry(10, 48, 32), m); scene.add(ball); const p = new PMREMGenerator(renderer), t = p.fromScene(scene, 0.015); p.dispose(); ball.geometry.dispose(); m.dispose(); return t;
}

export function makeLaptop(el: HTMLCanvasElement, screens: { light: string[]; dark: string[] }, font: string, startDark: boolean): Laptop {
  const renderer = new WebGLRenderer({ canvas: el, alpha: true, antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.toneMapping = ACESFilmicToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFShadowMap;
  const mips = Math.min(16, renderer.capabilities.getMaxAnisotropy()), scene = new Scene(), camera = new PerspectiveCamera(24, 1, 1, 30), rig = new Group(), base = new Group(), lid = new Group();
  camera.position.z = FAR; scene.add(rig); rig.add(base, lid); lid.position.set(0, T + 0.004, -D / 2 + 0.035); base.position.y = -T / 2; lid.position.y -= T / 2;

  // Fine grain, so the metal scatters light the way anodised aluminium does.
  const grain = canvas(256, 256, (c) => { const d = c.createImageData(256, 256); for (let i = 0; i < d.data.length; i += 4) { const v = 206 + Math.random() * 49; d.data.set([v, v, v, 255], i); } c.putImageData(d, 0, 0); }, mips); grain.colorSpace = NoColorSpace; grain.wrapS = grain.wrapT = RepeatWrapping; grain.repeat.set(2.2, 2.2);
  const metal = new MeshPhysicalMaterial({ color: "#3f4348", metalness: 0.94, roughness: 0.44, roughnessMap: grain, bumpMap: grain, bumpScale: 0.12 });
  const under = new MeshStandardMaterial({ color: "#1d2126", metalness: 0.75, roughness: 0.6, roughnessMap: grain }), rubber = new MeshStandardMaterial({ color: "#08090a", roughness: 0.92 }), key = new MeshStandardMaterial({ color: "#0b0c0e", roughness: 0.74, metalness: 0.05 }), pit = new MeshStandardMaterial({ color: "#07080a", roughness: 0.85 });
  const add = (to: Group, g: BufferGeometry, m: MeshStandardMaterial | MeshBasicMaterial | ShaderMaterial, shade = true) => { const o = new Mesh(g, m); o.castShadow = shade; o.receiveShadow = shade; to.add(o); return o; };

  // Body. The keyboard sits in a real opening, so keys and edges cast real shadows.
  const body = round(W, D, 0.12), kz = KEYS_Z + KEYS_D / 2; body.holes.push(round(KEYS_W + 0.022, KEYS_D + 0.022, 0.03, 0, -kz, Path));
  // A finger notch at the front, to open the lid.
  add(base, flat(solid(body, T, 0.013, 5, 16), 0), metal);
  add(base, flat(new PlaneGeometry(KEYS_W + 0.05, KEYS_D + 0.05), T - 0.021).translate(0, 0, kz), pit);
  add(base, new ShapeGeometry(round(W - 0.05, D - 0.05, 0.1), 12).rotateX(Math.PI / 2).translate(0, -0.0006, 0), under);
  for (const x of [-1, 1]) for (const z of [-1, 1]) add(base, new CylinderGeometry(0.075, 0.085, 0.016, 32).translate(x * (W / 2 - 0.27), -0.008, z * (D / 2 - 0.24)), rubber);
  const keys = keyboard();
  add(base, mergeGeometries(keys.map((k) => flat(solid(round(k.w, k.d, 0.016), 0.019, 0.004, 2, 4), T - 0.021).translate(k.x, 0, k.z)))!, key);
  // Letters, printed on the key tops.
  const PX = 1000, letters = canvas(Math.round(KEYS_W * PX), Math.round(KEYS_D * PX), (c) => {
    c.fillStyle = "#fff"; c.textBaseline = "middle";
    for (const k of keys) {
      const x = (k.x + KEYS_W / 2) * PX, y = (k.z - KEYS_Z) * PX, w = k.w * PX, d = k.d * PX, word = k.main.length > 1, type = (s: number, weight = 500) => { c.font = `${weight} ${s}px ${font}`; };
      if (k.side) { type(30); c.textAlign = k.side === "l" ? "left" : "right"; c.fillText(k.main, x + (k.side === "l" ? -1 : 1) * (w / 2 - 16), y + d / 2 - 26); }
      else if (k.top) { type(46); c.textAlign = "center"; c.fillText(k.top, x, y - 32); c.fillText(k.main, x, y + 34); }
      else if (k.main) { type(word ? (d < 110 ? 30 : 31) : "←↑↓→".includes(k.main) ? 38 : 66); c.textAlign = "center"; c.fillText(k.main, x, word && d > 110 ? y + d / 2 - 26 : y + 2); }
    }
    c.strokeStyle = "#fff"; c.lineWidth = 5; c.lineCap = "round"; const p = keys[13]!, x = (p.x + KEYS_W / 2) * PX, y = (p.z - KEYS_Z) * PX; c.beginPath(); c.arc(x, y + 2, 16, -Math.PI * 0.3, Math.PI * 1.3); c.moveTo(x, y - 20); c.lineTo(x, y - 2); c.stroke();
    // The small bars that let fingers find F and J.
    for (const n of ["F", "J"]) { const k = keys.find((i) => i.main === n)!; c.fillRect((k.x + KEYS_W / 2) * PX - 20, (k.z - KEYS_Z) * PX + 50, 40, 5); }
  }, mips); letters.minFilter = LinearMipmapLinearFilter;
  const ink = new MeshBasicMaterial({ map: letters, transparent: true, depthWrite: false, toneMapped: false, opacity: 0.9 });
  add(base, flat(new PlaneGeometry(KEYS_W, KEYS_D), T - 0.0012).translate(0, 0, kz), ink, false);
  // Speaker holes on both sides of the keys.
  const holes = canvas(160, 1000, (c) => { c.fillStyle = "rgba(4,6,8,.85)"; for (let y = 8; y < 996; y += 13) for (let x = 8; x < 156; x += 13) { c.beginPath(); c.arc(x + ((y / 13) % 2 > 1 ? 6 : 0), y, 3.4, 0, 7); c.fill(); } }, mips);
  for (const x of [-1, 1]) add(base, flat(new PlaneGeometry(0.152, KEYS_D * 0.97), T + 0.0008).translate(x * (KEYS_W / 2 + 0.13), 0, kz), new MeshBasicMaterial({ map: holes, transparent: true, depthWrite: false }), false);
  // Trackpad: a dark hairline with a smoother plate inside it.
  const tz = KEYS_Z + KEYS_D + 0.07 + 0.37;
  add(base, flat(new ShapeGeometry(round(1.312, 0.752, 0.046), 10), T + 0.0006).translate(0, 0, tz), pit, false); const pad = add(base, flat(new ShapeGeometry(round(1.302, 0.742, 0.042), 10), T + 0.0012).translate(0, 0, tz), new MeshPhysicalMaterial({ color: "#393d42", metalness: 0.88, roughness: 0.38 }), false); pad.receiveShadow = true;
  // Ports, and the notch for a finger at the front edge.
  const port = (w: number, h: number, x: number, z: number) => { const g = new ShapeGeometry(round(w, h, h / 2.05), 8); g.rotateY(x > 0 ? Math.PI / 2 : -Math.PI / 2).translate(x, T / 2 - 0.004, z); add(base, g, rubber, false); }, e = W / 2 + 0.0008;
  port(0.12, 0.034, -e, -0.72); port(0.12, 0.034, -e, -0.54); port(0.045, 0.045, -e, -0.38); port(0.12, 0.034, e, -0.72); port(0.2, 0.042, e, -0.5);
  add(base, new ShapeGeometry(round(0.46, 0.022, 0.0105), 8).translate(0, T - 0.027, D / 2 + 0.0008), rubber, false);

  // Lid. It turns on the hinge; the glass faces you when it stands up.
  add(lid, new CylinderGeometry(0.022, 0.022, W * 0.82, 24).rotateZ(Math.PI / 2).translate(0, -0.004, -0.012), under);
  add(lid, solid(round(W, LID, 0.12, 0, LID / 2), LT, 0.012, 5, 16).translate(0, 0, -LT - 0.003), metal);
  add(lid, new ShapeGeometry(round(W - 0.03, LID - 0.03, 0.108, 0, LID / 2), 14).translate(0, 0, -0.0022), new MeshPhysicalMaterial({ color: "#030405", roughness: 0.3, specularIntensity: 0.14 }), false);
  const sw = 2.975, sh = (sw * 970) / 1600, sy = LID - 0.062 - sh / 2, pane = new ShapeGeometry(round(sw, sh, 0.05, 0, sy), 10), pos = pane.getAttribute("position"), uv: number[] = [];
  for (let i = 0; i < pos.count; i++) uv.push((pos.getX(i) + sw / 2) / sw, (pos.getY(i) - sy + sh / 2) / sh); pane.setAttribute("uv", new Float32BufferAttribute(uv, 2)); pane.translate(0, 0, -0.0012);
  const blank = new Texture(), shown = { a: { value: blank as Texture }, b: { value: blank as Texture }, t: { value: 0 }, on: { value: 0 } };
  add(lid, pane, new ShaderMaterial({ uniforms: shown, toneMapped: false, vertexShader: "varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}", fragmentShader: "varying vec2 v;uniform sampler2D a,b;uniform float t,on;void main(){vec3 c=mix(texture2D(a,v).rgb,texture2D(b,v).rgb,t);gl_FragColor=vec4(c*on,1.);}" }), false);
  // Only the reflections of the glass, laid over the picture.
  add(lid, new ShapeGeometry(round(sw, sh, 0.05, 0, sy), 10).translate(0, 0, -0.0004), new MeshPhysicalMaterial({ color: "#000", roughness: 0.3, metalness: 0, specularIntensity: 0.05, transparent: true, blending: AdditiveBlending, depthWrite: false }), false);
  add(lid, new ShapeGeometry(round(0.018, 0.018, 0.0088, 0, LID - 0.034), 10).translate(0, 0, -0.001), new MeshStandardMaterial({ color: "#16222e", roughness: 0.1, metalness: 0.4 }), false);
  // The finxan mark on the back. It reads the right way up when the lid is shut.
  for (const [c, pts] of [["#ee872a", [[166, 82], [420, 82], [398, 167], [90, 167]]], ["#2b90c6", [[90, 198], [243, 198], [90, 376]]], ["#6eb147", [[255, 230], [379, 230], [358, 315], [248, 315], [248, 407], [230, 425], [94, 425]]]] as [string, [number, number][]][]) {
    const k = 0.00165, g = new ShapeGeometry(new Shape(pts.map(([x, y]) => new Vector2((x - 255) * k, (253 - y) * k)))).rotateX(Math.PI).translate(0, LID / 2, -LT - 0.0036); add(lid, g, new MeshBasicMaterial({ color: c, toneMapped: false }), false);
  }
  // Light from the screen falling on the keys.
  const glow = canvas(64, 256, (c) => { const g = c.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, "rgba(190,222,245,.75)"); g.addColorStop(0.35, "rgba(170,208,236,.28)"); g.addColorStop(1, "rgba(150,195,230,0)"); c.fillStyle = g; c.fillRect(0, 0, 64, 256); }), spill = new MeshBasicMaterial({ map: glow, transparent: true, blending: AdditiveBlending, depthWrite: false, toneMapped: false });
  add(base, flat(new ShapeGeometry(round(W - 0.06, D - 0.08, 0.09), 8), T + 0.0022), spill, false); { const g = base.children.at(-1) as Mesh<BufferGeometry>, p = g.geometry.getAttribute("position"), u: number[] = []; for (let i = 0; i < p.count; i++) u.push(p.getX(i) / W + 0.5, 0.5 - p.getZ(i) / D); g.geometry.setAttribute("uv", new Float32BufferAttribute(u, 2)); }

  const sun = new DirectionalLight("#fff4e4", 2.6); sun.position.set(-3.2, 4.6, 3.4); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -2.6, right: 2.6, top: 2.6, bottom: -2.6, near: 1, far: 12 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.006; sun.shadow.radius = 5;
  const bounce = new HemisphereLight("#a9d4f2", "#dfe9f2", 0.5); scene.add(sun, bounce);

  let night = startDark, env = sky(renderer, night), w = 1, h = 1, live = true, from = 0, to = 0, t = 1, last = 0; scene.environment = env.texture;
  const light = () => { scene.environmentIntensity = night ? 0.8 : 0.85; sun.intensity = night ? 0.9 : 2.6; bounce.intensity = night ? 0.15 : 0.5; renderer.toneMappingExposure = night ? 0.95 : 1.05; ink.opacity = night ? 1 : 0.88; }; light();
  const loader = new TextureLoader(), sets: { light: Texture[]; dark: Texture[] } = { light: [], dark: [] };
  const load = (n: boolean) => { const k = n ? "dark" : "light"; if (sets[k].length) return Promise.resolve(); return Promise.all(screens[k].map((u) => loader.loadAsync(u))).then((all) => { for (const x of all) { x.colorSpace = NoColorSpace; x.anisotropy = mips; if (live) renderer.initTexture(x); } sets[k] = all; }); };
  const show = () => { const s = sets[night ? "dark" : "light"]; if (!s.length) return false; shown.a.value = s[from]!; shown.b.value = s[to]!; shown.t.value = t * t * (3 - 2 * t); return true; };
  const rad = Math.PI / 180;
  return {
    ready: load(night).then(() => { show(); }),
    size(a, b) { w = a; h = b; renderer.setSize(w, h, false); camera.aspect = w / h; },
    dark(on) { if (on === night) return; void load(on).then(() => { if (!live) return; night = on; env.dispose(); env = sky(renderer, night); scene.environment = env.texture; light(); }); },
    /** Returns true while the screen is still changing, so the caller keeps drawing. */
    draw(p, screen) {
      const now = performance.now(), dt = Math.min(60, now - last); last = now;
      if (screen !== to) { from = t > 0.5 ? to : from; to = screen; t = 0; } t = Math.min(1, t + dt / 420); if (!show()) return true;
      rig.rotation.set(p.rx * rad, p.ry * rad, p.rz * rad); lid.rotation.x = (90 - p.lid) * rad;
      const open = Math.min(1, Math.max(0, (p.lid - 6) / 50)); shown.on.value = open; spill.opacity = open * (night ? 0.5 : 0.34);
      // The laptop stays at the origin and the lens shifts, so it never stretches near the edges of the window.
      const unit = h / (2 * FAR * Math.tan((camera.fov * rad) / 2)); camera.zoom = p.width / W / unit; camera.setViewOffset(w, h, w / 2 - p.x, h / 2 - p.y, w, h); camera.updateProjectionMatrix(); renderer.render(scene, camera); return t < 1;
    },
    dispose() { live = false; env.dispose(); scene.traverse((o) => { if (o instanceof Mesh) { o.geometry.dispose(); const m = o.material as MeshStandardMaterial; m.map?.dispose(); m.dispose(); } }); grain.dispose(); [...sets.light, ...sets.dark].forEach((x) => x.dispose()); renderer.dispose(); },
  };
}
