import { JSXElement, onCleanup, onMount, untrack } from "solid-js";
import * as THREE from "three";

import { sfx } from "../../mini/mini-sounds";
import { ZooHabitat, ZOO_INFO, ZooSpecies } from "../zoo-animals";
import { HABITAT_INFO } from "../zoo-home";
import { ZooAnimalLook } from "../ZooMap";
import { Actor, createActor, heartSprite, updateActor } from "./actor3d";
import {
  box,
  cone,
  cylinder,
  flat,
  gameColor,
  part,
  sphere,
  toon,
} from "./toon";

/** Size of the home (x across, z front to back). */
const HOME_W = 9;
const HOME_D = 5.5;

const at = <T extends THREE.Object3D>(
  o: T,
  x: number,
  y: number,
  z: number,
  s = 1,
): T => {
  o.position.set(x, y, z);
  o.scale.setScalar(s);
  return o;
};

// --- little scenery pieces (about 1 unit tall, standing on y = 0) -----------

function bush(color = "green"): THREE.Group {
  const g = new THREE.Group();
  g.add(at(part(sphere(0.45), color), 0, 0.35, 0));
  g.add(at(part(sphere(0.35), color), 0.4, 0.28, 0.1));
  g.add(at(part(sphere(0.32), color), -0.38, 0.26, 0.05));
  return g;
}

function flower(color: string): THREE.Group {
  const g = new THREE.Group();
  g.add(at(part(cylinder(0.02, 0.3), "green", { outline: 0.008 }), 0, 0.15, 0));
  g.add(at(part(sphere(0.09), color, { outline: 0.01 }), 0, 0.32, 0));
  g.add(at(flat(sphere(0.04), "yellow"), 0, 0.33, 0.07));
  return g;
}

function rock(color = "grey", s = 1): THREE.Mesh {
  const m = part(sphere(0.5), color);
  m.scale.set(s * 1.2, s * 0.7, s);
  m.position.y = s * 0.2;
  return m;
}

function tree(leaf = "green"): THREE.Group {
  const g = new THREE.Group();
  g.add(at(part(cylinder(0.14, 1.4, 0.1), "brown"), 0, 0.7, 0));
  g.add(at(part(sphere(0.75), leaf), 0, 1.75, 0));
  g.add(at(part(sphere(0.5), leaf), 0.5, 1.5, 0.1));
  g.add(at(part(sphere(0.5), leaf), -0.5, 1.55, 0));
  return g;
}

function palm(): THREE.Group {
  const g = new THREE.Group();
  g.add(at(part(cylinder(0.12, 2, 0.08), "brown"), 0, 1, 0));
  for (let i = 0; i < 6; i++) {
    const leaf = part(box(1.1, 0.05, 0.3), "green", { outline: 0.012 });
    const hinge = new THREE.Group();
    leaf.position.x = 0.5;
    hinge.add(leaf);
    hinge.rotation.y = (i / 6) * Math.PI * 2;
    hinge.rotation.z = -0.45;
    hinge.position.y = 2;
    g.add(hinge);
  }
  g.add(at(part(sphere(0.12), "brown-dark"), 0.12, 1.88, 0.05));
  return g;
}

function acacia(): THREE.Group {
  const g = new THREE.Group();
  g.add(at(part(cylinder(0.12, 1.8, 0.08), "brown"), 0, 0.9, 0));
  const top = part(cylinder(1.2, 0.35, 1.0), "grass-dark");
  top.position.y = 1.95;
  g.add(top);
  return g;
}

function hay(): THREE.Mesh {
  const m = part(cylinder(0.35, 0.5), "yellow");
  m.rotation.z = Math.PI / 2;
  m.position.y = 0.35;
  return m;
}

function barn(): THREE.Group {
  const g = new THREE.Group();
  g.add(at(part(box(1.6, 1.1, 1.2), "red"), 0, 0.55, 0));
  const roof = part(cone(1.25, 0.8), "brown-dark");
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(1, 1, 0.85);
  roof.position.y = 1.5;
  g.add(roof);
  g.add(
    at(part(box(0.5, 0.7, 0.05), "cream", { outline: 0.01 }), 0, 0.35, 0.61),
  );
  return g;
}

function water(w: number, d: number, color = "blue"): THREE.Mesh {
  const m = flat(new THREE.CircleGeometry(1, 28), color, 0.85);
  m.rotation.x = -Math.PI / 2;
  m.scale.set(w, d, 1);
  m.position.y = 0.03;
  return m;
}

function iceberg(s = 1): THREE.Group {
  const g = new THREE.Group();
  g.add(at(part(cone(0.6, 1.1), "cloud"), 0, 0.55, 0));
  g.add(at(part(cone(0.4, 0.7), "mint"), 0.45, 0.35, 0.1));
  g.scale.setScalar(s);
  return g;
}

function bamboo(): THREE.Group {
  const g = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const h = 1.6 + (i % 2) * 0.5;
    const stalk = part(cylinder(0.06, h), "green", { outline: 0.01 });
    stalk.position.set((i - 1.5) * 0.18, h / 2, (i % 2) * 0.12);
    g.add(stalk);
  }
  return g;
}

function perch(): THREE.Group {
  const g = new THREE.Group();
  g.add(at(part(cylinder(0.05, 1.6), "brown-dark"), 0, 0.8, 0));
  const bar = part(cylinder(0.05, 0.9), "brown-dark");
  bar.rotation.z = Math.PI / 2;
  bar.position.y = 1.5;
  g.add(bar);
  return g;
}

function burrow(): THREE.Group {
  const g = new THREE.Group();
  const mound = part(sphere(0.6), "brown");
  mound.scale.set(1.2, 0.5, 1);
  mound.position.y = 0.1;
  g.add(mound);
  const hole = flat(new THREE.CircleGeometry(0.22, 16), "ink");
  hole.position.set(0, 0.2, 0.55);
  g.add(hole);
  return g;
}

/** Fill a home with its habitat's scenery (+ a favourite thing per animal). */
function buildHome(species: ZooSpecies, habitat: ZooHabitat): THREE.Group {
  const g = new THREE.Group();
  const info = HABITAT_INFO[habitat];
  const ground = new THREE.Mesh(
    box(HOME_W + 14, 0.2, HOME_D + 10),
    toon(info.ground),
  );
  ground.position.y = -0.1;
  g.add(ground);
  const backL = -HOME_W / 2 - 0.4;
  const backZ = -HOME_D / 2 - 0.3;
  // place a piece (keeps its own height and shape; `s` scales it up/down)
  const add = (o: THREE.Object3D, x: number, z: number, s = 1): void => {
    o.position.x = x;
    o.position.z = z;
    if (s !== 1) {
      o.position.y *= s;
      o.scale.multiplyScalar(s);
    }
    g.add(o);
  };

  switch (habitat) {
    case "grass":
      add(bush(), backL, backZ + 1);
      add(bush("grass-dark"), 3.8, backZ + 0.4, 1.2);
      add(tree(), -2.8, backZ - 0.6, 1.1);
      add(burrow(), 2.6, -1.2);
      for (let i = 0; i < 9; i++) {
        add(
          flower(["pink", "yellow", "purple", "cloud"][i % 4] ?? "pink"),
          -4 + i * 1.0,
          (i % 2 === 0 ? 1.9 : -2.2) + (i % 3) * 0.15,
        );
      }
      break;
    case "farm":
      add(barn(), -3.2, backZ + 0.2);
      add(hay(), 2.6, backZ + 0.8);
      add(hay(), 3.4, backZ + 0.4);
      add(tree(), 4.2, backZ - 0.8);
      add(bush(), -4.4, 1.6, 0.8);
      break;
    case "jungle":
      add(palm(), -3.6, backZ, 1.1);
      add(palm(), 3.6, backZ + 0.3);
      add(tree("grass-dark"), 0.6, backZ - 1.2, 1.3);
      add(bush("frog"), -4.2, 1.8);
      add(bush(), 4.2, 1.5, 0.9);
      add(rock("grey", 0.7), 2.3, 1.7);
      break;
    case "savanna":
      add(acacia(), -3, backZ, 1.2);
      add(acacia(), 3.4, backZ - 0.8, 0.9);
      add(rock("brown", 0.8), 3.8, 1.4);
      add(rock("grey", 0.5), -4, 1.8);
      add(water(1.2, 0.7), -1.8, -1.4);
      break;
    case "ice":
      add(water(2.4, 1.1), 1.9, -1.2);
      add(iceberg(1.3), -3.4, backZ);
      add(iceberg(), 3.8, backZ - 0.3);
      add(iceberg(0.6), -1, backZ - 0.5);
      for (let i = 0; i < 5; i++) {
        add(rock("cloud", 0.4), -4 + i * 2, 2 + (i % 2) * 0.3);
      }
      break;
  }

  // each animal's favourite thing
  switch (species) {
    case "duck":
      add(water(1.7, 0.9), 2, 0.9);
      break;
    case "pig":
      add(water(1.3, 0.8, "brown"), 2.2, 1);
      break;
    case "goat":
      add(rock("grey", 1.1), 2.4, -0.6);
      add(rock("grey", 0.7), 3.2, 0.2);
      break;
    case "chick":
      add(barn(), 2.6, -1.3, 0.55);
      break;
    case "panda":
      add(bamboo(), -2, -1.4);
      add(bamboo(), 2.6, -1.6);
      add(bamboo(), 3.8, 0.4);
      break;
    case "parrot":
      add(perch(), 2.4, -1);
      break;
    case "monkey": {
      const vine = part(cylinder(0.04, 1.8), "grass-dark", { outline: 0.008 });
      vine.position.y = 1.4;
      add(vine, -3.3, backZ + 0.5);
      add(rock("grey", 0.6), 2.2, -1);
      break;
    }
    case "lion":
      add(rock("brown", 1.6), 2.6, -1.2);
      break;
    case "elephant":
      add(water(1.6, 0.9), 2.2, 1);
      break;
    case "giraffe":
      add(acacia(), 2.6, -1.4, 1.4);
      break;
    case "zebra":
      add(bush("grass-dark"), 2.4, -1.2, 0.8);
      break;
    default:
      break;
  }

  // a low fence at the back
  for (let x = -HOME_W / 2; x <= HOME_W / 2 + 0.01; x += 0.9) {
    add(
      part(cylinder(0.05, 0.5), "brown", { outline: 0.01 }),
      x,
      -HOME_D / 2 - 1.6,
    );
  }
  const rail = part(box(HOME_W, 0.06, 0.05), "brown", { outline: 0.008 });
  rail.position.set(0, 0.38, -HOME_D / 2 - 1.6);
  g.add(rail);
  return g;
}

/**
 * A pen visit in 3D: one animal, close up, wandering a bigger home built
 * for its habitat. Drag to turn the view; tap the animal (or call `pet`)
 * for a happy hop and a heart.
 */
export default function ZooHome3D(props: {
  species: ZooSpecies;
  look: () => ZooAnimalLook;
  /** gets a function the Pet button calls */
  onReady?: (api: { pet: () => void }) => void;
}): JSXElement {
  let host: HTMLDivElement | undefined;
  // built once: the parent remounts this for each animal
  const species = untrack(() => props.species);
  const habitat = ZOO_INFO[species].habitat;
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  scene.background = gameColor(HABITAT_INFO[habitat].sky);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x7a9a66, 1.7));
  const sun = new THREE.DirectionalLight(0xffffff, 2.1);
  sun.position.set(-6, 12, 8);
  scene.add(sun);
  scene.add(buildHome(species, habitat));

  const actor: Actor = createActor(species, 0, {
    bare: true,
    roam: { x: HOME_W / 2 - 1.2, z: HOME_D / 2 - 0.9 },
  });
  // bigger than in the zoo map: this is a close-up
  actor.rig.root.scale.multiplyScalar(1.35);
  actor.rig.height *= 1.35;
  scene.add(actor.pen);

  const camera = new THREE.PerspectiveCamera(38, 16 / 10, 0.1, 80);
  let yaw = 0;
  let yawGoal = 0;
  const hearts: {
    sprite: THREE.Sprite;
    born: number;
    x: number;
    y: number;
    z: number;
  }[] = [];

  const pet = (): void => {
    const t = performance.now() / 1000;
    actor.trick = "cheer";
    actor.trickUntil = t + 1.3;
    const s = heartSprite();
    scene.add(s);
    hearts.push({
      sprite: s,
      born: t,
      x: actor.x,
      y: actor.rig.height + 0.4,
      z: actor.z,
    });
    sfx.pop();
  };

  let raf = 0;
  let last = performance.now();
  const frame = (): void => {
    raf = 0;
    if (document.hidden) return;
    const now = performance.now();
    draw(now, Math.min(0.05, (now - last) / 1000));
    last = now;
    raf = requestAnimationFrame(frame);
  };
  const draw = (now: number, dt: number): void => {
    const t = now / 1000;
    updateActor(actor, props.look(), t, dt, {
      editing: false,
      goldenBowls: false,
    });
    // the camera drifts a little and follows the animal gently
    yaw += (yawGoal + Math.sin(t * 0.15) * 0.12 - yaw) * Math.min(1, dt * 3);
    // frame by size: tall animals (giraffe) need the camera further back
    const h = actor.rig.height;
    const r = 6.4 + h * 0.9;
    const lookX = actor.x * 0.5;
    camera.position.set(
      lookX + Math.sin(yaw) * r,
      1.8 + h * 0.55,
      Math.cos(yaw) * r,
    );
    camera.lookAt(lookX, h * 0.42, actor.z * 0.3);
    for (let i = hearts.length - 1; i >= 0; i--) {
      const h = hearts[i];
      if (h === undefined) continue;
      const age = t - h.born;
      if (age > 1) {
        scene.remove(h.sprite);
        hearts.splice(i, 1);
        continue;
      }
      h.sprite.position.set(h.x, h.y + age * 0.9, h.z);
      h.sprite.material.opacity = 1 - age;
    }
    renderer.render(scene, camera);
  };
  const onVisibility = (): void => {
    if (!document.hidden && raf === 0) {
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }
  };

  // drag sideways to turn around the home; a tap on the animal pets it
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let down: { x: number; yaw: number } | null = null;
  let moved = 0;
  const onDown = (e: PointerEvent): void => {
    down = { x: e.clientX, yaw: yawGoal };
    moved = 0;
    renderer.domElement.setPointerCapture(e.pointerId);
  };
  const onMove = (e: PointerEvent): void => {
    if (down === null) return;
    const dx = e.clientX - down.x;
    moved = Math.max(moved, Math.abs(dx));
    yawGoal = Math.max(-0.9, Math.min(0.9, down.yaw - dx / 250));
  };
  const onUp = (e: PointerEvent): void => {
    down = null;
    if (moved > 8) return;
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.set(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1,
    );
    raycaster.setFromCamera(pointer, camera);
    if (
      raycaster
        .intersectObject(actor.rig.root, true)
        .some((h) => h.object.userData["actor"] !== undefined)
    ) {
      pet();
    }
  };

  if (import.meta.env.DEV) {
    // test hook: draw frames by hand (a hidden preview runs no frames)
    (window as unknown as { __zooHome?: unknown }).__zooHome = {
      step: (frames = 1) => {
        for (let i = 0; i < frames; i++) {
          draw(performance.now() + i * 50, 0.05);
        }
      },
      pet,
      turn: (y: number) => (yawGoal = y),
    };
  }

  onMount(() => {
    if (host === undefined) return;
    host.appendChild(renderer.domElement);
    const el = renderer.domElement;
    el.style.width = "100%";
    el.style.height = "100%";
    el.style.touchAction = "none";
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointercancel", () => (down = null));
    const resize = (): void => {
      if (host === undefined) return;
      const w = host.clientWidth;
      const h = host.clientHeight;
      if (w === 0 || h === 0) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(host);
    resize();
    document.addEventListener("visibilitychange", onVisibility);
    raf = requestAnimationFrame(frame);
    props.onReady?.({ pet });
    onCleanup(() => ro.disconnect());
  });

  onCleanup(() => {
    if (raf !== 0) cancelAnimationFrame(raf);
    document.removeEventListener("visibilitychange", onVisibility);
    renderer.dispose();
    renderer.forceContextLoss();
    renderer.domElement.remove();
  });

  return (
    <div
      ref={(el) => {
        host = el;
      }}
      class="absolute inset-0"
    ></div>
  );
}
