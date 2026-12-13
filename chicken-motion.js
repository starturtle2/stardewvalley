import * as T from "three";

let audio;
export function enableImpact() {
  try {
    audio ??= new (window.AudioContext || window.webkitAudioContext)();
    audio.resume().catch(() => {});
  } catch {} // Silent fallback on devices without Web Audio.
}

function thump() {
  if (audio?.state !== "running") return;
  const t = audio.currentTime;
  const osc = audio.createOscillator(), gain = audio.createGain();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(210, t);
  osc.frequency.exponentialRampToValueAtTime(56, t + .13);
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(.64, t + .006);
  gain.gain.exponentialRampToValueAtTime(.001, t + .29);
  osc.connect(gain).connect(audio.destination);
  osc.start(t);
  osc.stop(t + .3);
}

export const duration = 3.6;
const impact = 3.0;
const smooth = T.MathUtils.smoothstep;

export function chickenMotion(model, length) {
  const bounds = new T.Box3().setFromObject(model);
  const size = bounds.getSize(new T.Vector3());
  const unit = length / Math.max(size.x, size.y, size.z);
  const bird = model.getObjectByName("Body").parent;
  const floor = new T.Box3().setFromObject(model, true).min.y;
  const belly = new T.Box3().setFromObject(model.getObjectByName("Body"), true).min.y;
  // Keep the midpoint between the ankles fixed even though the tail is asymmetric.
  const legs = ["Cube13", "Cube6"].map(name => bird.getObjectByName(name));
  const center = legs[0].position.clone().lerp(legs[1].position, .5);
  const anchor = bird.localToWorld(center.clone());
  model.position.set(-anchor.x, -floor, -anchor.z);
  const root = new T.Group();
  root.add(model);
  // The beak points along local -Z before the glTF root's yaw.
  const forward = new T.Vector3(0, 0, -1).applyQuaternion(bird.quaternion);
  const frontYaw = Math.atan2(forward.x, forward.z);
  root.rotation.y = -frontYaw;

  // Pivots in the original bird's local axes. The toes stay on the floor.
  function pivot(position, parts) {
    const group = new T.Group();
    group.position.copy(position);
    bird.add(group);
    for (const part of parts) {
      part.position.sub(position);
      group.add(part);
    }
    return group;
  }
  const upper = bird.children.filter(part => !/^Cube(6|7|8|9|10|11|12|13)$/.test(part.name));
  const rest = belly - bird.position.y;
  const torso = pivot(new T.Vector3(center.x, rest, center.z), upper);
  const feet = [["Cube10","Cube11","Cube12"], ["Cube9","Cube8","Cube7"]].map((names,i) =>
    pivot(new T.Vector3(legs[i].position.x, floor - bird.position.y, legs[i].position.z),
      names.map(name => bird.getObjectByName(name))));
  const ankles = legs.map(leg => pivot(new T.Vector3(
    leg.position.x, floor + 4.6 - bird.position.y, leg.position.z
  ), [leg]));

  const dust = new T.Group();
  root.add(dust);
  const grain = new T.IcosahedronGeometry(1, 0);
  const clay = new T.MeshBasicMaterial({color:0xc99762, transparent:true, depthWrite:false});
  for (let i=0; i<18; i++) dust.add(new T.Mesh(grain, clay));

  let previous = 0;
  function pose(t, audible = true) {
    // Four pulses, each followed by a short hold at the new size.
    let beats = 0;
    for (let i = 0; i < 4; i++) {
      const onset = .12 + i * .6;
      const phase = smooth(t, onset, onset + .36);
      beats += 1 - (1 - phase) ** 2;
    }
    root.scale.setScalar(unit * (.01 + .99 * beats / 4));
    const fold = smooth(t, 2.58, 3.07);
    const drop = T.MathUtils.clamp((t - 2.6) / .4, 0, 1);
    torso.position.y = rest - (belly - floor) * drop ** 2;
    for (const ankle of ankles) {
      ankle.rotation.x = fold * 1.31;
      // Keep the lower corner of each rectangular shank above ground.
      ankle.position.y = floor - bird.position.y + Math.max(4.6,
        3.3 * Math.cos(ankle.rotation.x) + 4.7 * Math.sin(ankle.rotation.x));
    }
    for (const foot of feet) {
      foot.rotation.y = (foot.position.x > center.x ? 1 : -1) * fold * 1.05;
      foot.scale.y = 1 - .8 * smooth(t, 2.93, 3.07);
    }
    const squash = smooth(t, impact, 3.095) * (1 - smooth(t, 3.095, duration));
    const wide = 1 / Math.sqrt(1 - .088 * squash);
    torso.scale.set(wide, 1 - .088 * squash, wide);

    if (audible && previous < impact && t >= impact && t < duration) thump();
    previous = t;
    const u = (t - impact) / .56;
    dust.visible = u >= 0 && u < 1;
    if (!dust.visible) return;
    clay.opacity = .72 * (1-u*u);
    dust.children.forEach((p,i) => {
      const a = i * 2.4;
      const r = 48 + (45 + i%5*7) * u * (2-u);
      const s = (4+i%4) * (1-u);
      p.position.set(Math.cos(a)*r, s + (10+i%6*3)*4*u*(1-u), Math.sin(a)*r);
      p.scale.set(s*1.4,s,s);
    });
  }
  pose(0);
  return {root, pose, frontYaw};
}

// Store the clock on the GPS record, which survives unloading and re-entry.
export const cycleSeconds = 10;
export function playLoop(record, motion) {
  let lastPose;
  return now => {
    record.introStarted ??= now;
    const phaseMs = (now - record.introStarted) % (cycleSeconds * 1000);
    const t = Math.min(phaseMs / 1000, duration);
    if (lastPose === t) return false;
    motion.pose(t, lastPose !== undefined);
    lastPose = t;
    return true;
  };
}
