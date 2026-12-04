// 3D dragon for the Dragon theme. Loaded only when that theme is on (dynamic
// import), so three.js never reaches other users.
//
// Model: "Chinese dragon" by MAXDESIGN-3D, CC BY 4.0
// https://sketchfab.com/3d-models/chinese-dragon-a5ad5ec06f43461f95bb93e95fe7553b
// Its own animation clip is a mix of walking and fighting, so it is dropped;
// the body swims through the air with a wave driven straight on the bones.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export const DRAGON_MODEL_SRC = '/effects/dragon.glb';

export interface DragonPose {
  w: number; h: number; dpr: number;
  x: number; y: number;   // head position in CSS px
  dir: 1 | -1;            // 1 = flying right
  pitch: number;          // radians, + = nose up
  len: number;            // body length in CSS px
  t: number;              // seconds
  wave: number;           // 0 = still body (reduced motion), 1 = full swim
}

export interface Dragon3D {
  draw(ctx: CanvasRenderingContext2D, p: DragonPose): void;
}

/** Bones from the tail tip to the head, each with its rest pose and place along the body (0 = head, 1 = tail tip). */
interface BodyBone { bone: THREE.Bone; restWorld: THREE.Quaternion; s: number; }

/** Walk down a bone chain, always taking the child with the biggest subtree. */
function chainFrom(start: THREE.Object3D): THREE.Bone[] {
  const size = (o: THREE.Object3D): number => { let n = 0; o.traverse(() => n++); return n; };
  const out: THREE.Bone[] = [];
  let c: THREE.Object3D | undefined = start;
  while (c && (c as THREE.Bone).isBone) {
    out.push(c as THREE.Bone);
    const kids: THREE.Object3D[] = c.children.filter((k) => (k as THREE.Bone).isBone);
    c = kids.sort((a, b) => size(b) - size(a))[0];
  }
  return out;
}

let loading: Promise<Dragon3D | null> | null = null;
/** One shared dragon (one WebGL context) however often the theme is switched on. */
export function getDragon3D(): Promise<Dragon3D | null> {
  return (loading ??= loadDragon3D().catch(() => null));
}

async function loadDragon3D(): Promise<Dragon3D | null> {
  const canvas = document.createElement('canvas');
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
  } catch {
    return null; // no WebGL: caller keeps the painted 2D dragon
  }
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const gltf = await new GLTFLoader().loadAsync(DRAGON_MODEL_SRC);
  const model = gltf.scene;

  // Body takes the site theme colour (set in draw); the scale pattern (emissive map) glows gold.
  const skins: THREE.MeshPhysicalMaterial[] = [];
  model.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.MeshPhysicalMaterial | undefined;
    if (!m || !(o as THREE.Mesh).isMesh) return;
    if (m.name.includes('eye')) { m.emissive.set('#f5c542'); return; }
    m.emissive.set('#d9a93a');
    m.emissiveIntensity = 0.22;
    m.roughness = 0.35;
    m.metalness = 0.2;
    skins.push(m);
  });
  let themeHex = '', themeCheckAt = 0;
  const hsl = { h: 0, s: 0, l: 0 };
  /** Follow the theme's --color-primary; checked about once a second, since the theme can change while flying. */
  function syncThemeColour(now: number) {
    if (now < themeCheckAt) return;
    themeCheckAt = now + 1000;
    const hex = getComputedStyle(document.documentElement).getPropertyValue('--color-primary').trim();
    const bg = new THREE.Color(getComputedStyle(document.body).backgroundColor || '#fff');
    const key = hex + bg.getHexString();
    if (!hex || key === themeHex) return;
    themeHex = key;
    const c = new THREE.Color(hex);
    c.getHSL(hsl);
    // Light page: deeper than the flat UI colour so the glossy body stands out. Dark page: keep it bright.
    const darkPage = bg.getHSL({ h: 0, s: 0, l: 0 }).l < 0.3;
    c.setHSL(hsl.h, Math.min(1, hsl.s * 1.1), hsl.l * (darkPage ? 0.9 : 0.55));
    for (const m of skins) m.color.copy(c);
  }

  // Node transforms in the file hold a walking pose; start from the straight bind pose.
  model.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) (o as THREE.SkinnedMesh).skeleton.pose(); });
  const bone = (n: string) => model.getObjectByName(n) as THREE.Bone;
  // Body = tail (tip → base) + hips + spine up to the head. Names come from the model file.
  const tail = chainFrom(bone('drgon_0206')).reverse();
  const spine = chainFrom(bone('drgon_04')).slice(0, 22); // ends at the head bone drgon_025
  model.updateMatrixWorld(true);
  const v = new THREE.Vector3();
  // Parents before children. Helper bones sitting at the origin are skipped: they just follow their parent.
  const ordered = [bone('drgon_03'), ...spine, ...tail.reverse()].filter((b) => b.getWorldPosition(v).lengthSq() > 1);
  // Leg roots; a helper bone at the origin is swapped for its child (the real shoulder/hip).
  const legs = ['drgon_0154', 'drgon_0175', 'drgon_0234', 'drgon_0253'].map((n) => {
    const b = bone(n);
    return b.getWorldPosition(v).lengthSq() > 1 ? b : (b.children.find((c) => (c as THREE.Bone).isBone) as THREE.Bone);
  });
  const zs = ordered.map((b) => b.getWorldPosition(v).z);
  const zHead = Math.max(...zs), zTail = Math.min(...zs);
  const body: BodyBone[] = ordered.map((b, i) => ({
    bone: b,
    restWorld: b.getWorldQuaternion(new THREE.Quaternion()),
    s: (zHead - zs[i]) / (zHead - zTail),
  }));
  const legRest = legs.map((b) => ({
    bone: b,
    restWorld: b.getWorldQuaternion(new THREE.Quaternion()),
    parentRestInv: b.parent!.getWorldQuaternion(new THREE.Quaternion()).invert(),
  }));

  // Head at the origin, facing +Z; outer groups place it on screen.
  model.position.z = -zHead;
  const root = new THREE.Group(); root.add(model);
  const modelLen = zHead - zTail;

  const scene = new THREE.Scene();
  // Soft studio reflections, like the Sketchfab viewer; without them the glossy coat looks flat.
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();
  scene.add(root);
  scene.add(new THREE.HemisphereLight('#fff6dc', '#2c4a3c', 0.8));
  const sun = new THREE.DirectionalLight('#ffe7b0', 1.6); sun.position.set(0.4, 1, 1); scene.add(sun);
  const camera = new THREE.OrthographicCamera(0, 1, 0, -1, -1e5, 1e5);

  const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0);
  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), qp = new THREE.Quaternion();
  const tuck = new THREE.Quaternion().setFromAxisAngle(X, 0.9); // legs fold back while flying

  /** Body bend at place s: up-down swim plus a small side sway, both travelling head → tail. */
  function bend(s: number, t: number, wave: number, out: THREE.Quaternion) {
    const amp = wave * (0.25 + 0.75 * s); // head steadier than tail
    const up = Math.sin(s * 8 - t * 2.6) * 0.75 * amp;
    const side = Math.sin(s * 6 - t * 1.7 + 1) * 0.22 * amp;
    return out.setFromAxisAngle(X, up).multiply(qa.setFromAxisAngle(Y, side));
  }

  function pose(t: number, wave: number) {
    // World-space bend for each bone, turned into a local rotation under its (already posed) parent.
    for (const b of body) {
      const world = bend(b.s, t, wave, qb).multiply(b.restWorld);
      b.bone.parent!.getWorldQuaternion(qp);
      b.bone.quaternion.copy(qp.invert().multiply(world));
      b.bone.updateMatrixWorld(true);
    }
    for (const l of legRest) {
      // Follow the parent's bend, then fold back.
      l.bone.parent!.getWorldQuaternion(qp);
      const world = qb.copy(qp).multiply(l.parentRestInv).multiply(tuck).multiply(l.restWorld);
      l.bone.quaternion.copy(qp.invert().multiply(world));
      l.bone.updateMatrixWorld(true);
    }
  }

  return {
    draw(ctx, p) {
      const pr = Math.min(p.dpr, 1.5);
      if (canvas.width !== Math.round(p.w * pr) || canvas.height !== Math.round(p.h * pr)) {
        renderer.setPixelRatio(pr);
        renderer.setSize(p.w, p.h, false);
        camera.right = p.w; camera.bottom = -p.h; camera.updateProjectionMatrix();
      }
      syncThemeColour(performance.now());
      // Bend is worked out with the dragon at the origin (rest quaternions were taken there).
      root.position.set(0, 0, 0); root.rotation.set(0, 0, 0); root.scale.setScalar(1);
      root.updateMatrixWorld(true);
      pose(p.t, p.wave);

      // Side view facing the flight direction, tipped a little toward the viewer for depth.
      root.position.set(p.x, -p.y, 0);
      root.scale.setScalar(p.len / modelLen);
      root.rotation.set(0.35, p.dir * Math.PI / 2, 0, 'XYZ');
      root.rotateX(-p.pitch);

      renderer.render(scene, camera);
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(canvas, 0, 0, ctx.canvas.width, ctx.canvas.height);
      ctx.restore();
    },
  };
}
