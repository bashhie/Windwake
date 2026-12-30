import * as THREE from 'three';

const { sin, cos, PI, abs } = Math;
const V = THREE.Vector3;
const ribs = [-0.6, 0, 0.6];

// u runs along the inflated nose (-1 to 1), v runs aft to the leech (0 to 1).
function skin(u, v) {
  const a = abs(u), bend = 1 - cos(1.5 * u);
  const nose = new V(3.66 * sin(1.55 * u), 1.43 - 2.98 * bend, 1.38 * a ** 2.3);
  const tail = new V(3.04 * sin(1.36 * u), -0.075 - 1.43 * a ** 2.55, -0.35 + 1.96 * a * a);
  const p = nose.lerp(tail, v);
  const bay = sin(PI * u / 0.6) ** 2 * (1 - a ** 10);
  const panel = sin(10 * PI * u) ** 2;
  p.z -= (0.36 - 0.23 * a * a + 0.075 * bay + 0.016 * panel) * sin(PI * v ** 0.76);
  p.z += v ** 4 * (0.009 * sin(164 * u + 9 * v) - 0.019 * panel);
  p.y += v * v * (0.045 * bay + 0.013 * panel);
  return p;
}

// Pattern pieces are cut on a flat half-sail, then mirrored across the centre rib.
function ripstop() {
  const canvas = document.createElement('canvas');
  canvas.width = 3072;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.scale(3072 / 3000, 512 / 500);
  ctx.translate(1500, 0);
  const ink = '#151a23', cream = '#fff2cf';
  function patch(color, ...points) {
    ctx.beginPath();
    for (let i = 0; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
    ctx.fillStyle = color;
    ctx.fill();
  }
  function strip(color, x, y, w, h) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  }
  const dye = ctx.createLinearGradient(0, 0, 0, 500);
  for (const [v, color] of [[0, '#a51d0c'], [.24, '#ff5910'], [.62, '#ff3806'], [1, '#c8180b']]) {
    dye.addColorStop(v, color);
  }
  strip(dye, -1500, 0, 3000, 500);
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side, 1);
    patch('#ff7405', 125, 0, 780, 0, 1060, 500, 970, 500);
    patch('#ed2b09', 680, 0, 1430, 0, 1310, 470);
    patch('#b91c11', 1470, 85, 1190, 500, 530, 500);
    patch('#ff6108', 810, 0, 1020, 0, 1330, 412);
    // Broken ivory chevron and a narrow parallel flash.
    patch(cream, 450, 0, 727, 0, 1087, 500, 963, 500, 712, 238, 798, 283);
    patch(cream, 766, 0, 799, 0, 1017, 342);
    patch(ink, 1060, 0, 1500, 0, 1500, 500, 1250, 500, 1380, 332, 1130, 137, 1250, 155);
    patch('#30343b', 1330, 0, 1500, 0, 1500, 380);
    patch(cream, 1202, 0, 1300, 0, 1430, 185);
    patch('#ff5813', 1465, 165, 1465, 350, 1408, 416);
    patch(ink, 510, 500, 898, 453, 934, 467, 1165, 436, 1280, 391, 1500, 500);
    // Split swift insignia, with the centre bladder forming its spine.
    patch(cream, 27, 210, 222, 134, 92, 247, 139, 191, 27, 284);
    patch(cream, 27, 303, 91, 252, 27, 368);
    for (let i = 0; i < 10; ++i) {
      const x = i * 150;
      const shade = ctx.createLinearGradient(x, 0, x + 150, 0);
      shade.addColorStop(0, '#34061040');
      shade.addColorStop(.18, '#3a0c0707');
      shade.addColorStop(.69, '#ffb44313');
      shade.addColorStop(1, '#3a0c0726');
      strip(shade, x, 0, 150, 500);
      strip('#340b1459', x - 3, 0, 6, 500);
      strip('#fff2d66b', x + 3, 0, 1.5, 500);
      for (let y = 0; y < 500; y += 8) strip('#ffdb9485', x, y, 1, 4);
    }
    for (const y of [134, 423, 472]) {
      strip('#3b151840', 0, y, 1500, 4);
      strip('#fff3cd52', 0, y + 4, 1500, 1);
    }
    for (const x of [0, 900]) {
      const shadow = ctx.createLinearGradient(x - 47, 0, x + 65, 0);
      shadow.addColorStop(0, '#200c1100');
      shadow.addColorStop(.53, '#230c10aa');
      shadow.addColorStop(1, '#200c1100');
      strip(shadow, Math.max(0, x - 47), 0, x === 0 ? 65 : 112, 500);
      patch(ink, x - 54, 0, x + 54, 0, x + 16, 100, x - 16, 100);
      patch(ink, x - 46, 500, x, 447, x + 46, 500);
    }
    strip(ink, 1480, 0, 20, 500);
    ctx.restore();
  }
  const light = ctx.createRadialGradient(-590, 133, 35, -590, 133, 1040);
  light.addColorStop(0, '#ffbc4538');
  light.addColorStop(1, '#ff7c1800');
  strip(light, -1500, 0, 3000, 500);
  for (let i = -1500; i < 1500; i += 7) strip('#310e110c', i, 0, .8, 500);
  for (let i = 0; i < 500; i += 7) strip('#310e110c', -1500, i, 3000, .8);
  strip(ink, -1500, 490, 3000, 10);
  strip('#ffdeb6', -1500, 488, 3000, 1.5);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

function canopy() {
  const geo = new THREE.PlaneGeometry(2, 1, 240, 36);
  const { position, uv } = geo.attributes;
  const modes = [[], [], [], []];
  for (let i = 0; i < position.count; ++i) {
    const u = uv.getX(i) * 2 - 1, v = 1 - uv.getY(i);
    const p = skin(u, v);
    position.setXYZ(i, p.x, p.y, p.z);
    // Pin the moving cloth along every spar and both steering tabs.
    const flex = sin(PI * u / (abs(u) < .6 ? .6 : .4) + (abs(u) < .6 ? 0 : PI / 2)) ** 2;
    const flutter = flex * v ** 4;
    modes[0].push(0, 0, -.098 * flex * sin(PI * v));
    modes[1].push(0, -.06 * u * flutter, .135 * u * flutter);
    for (let j = 0; j < 2; ++j) {
      const wave = flutter * sin(36 * u + 7 * v + j * PI / 2);
      modes[2 + j].push(0, .022 * wave, .047 * wave);
    }
  }
  geo.computeVertexNormals();
  geo.morphTargetsRelative = true;
  geo.morphAttributes.position = modes.map(m => new THREE.Float32BufferAttribute(m, 3));
  const map = ripstop();
  // Dyed cloth scatters the backlight; the sewn seams attenuate it twice.
  const sail = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
    map, emissiveMap: map, emissive: 0xffe4c2, emissiveIntensity: .78,
    roughness: .83, side: THREE.DoubleSide, color: 0xcbbfbe,
  }));
  sail.name = 'Ripstop';
  return sail;
}

export function createKite() {
  const group = new THREE.Group(), sail = canopy();
  group.name = 'Windwake LEI';
  group.add(sail);
  const tips = [], bridles = [];
  const positions = [], colors = [], indices = [];
  const coal = 0x171a20, saffron = 0xf6430e, tape = 0x34353a;

  // Batch the tapered bladders, reinforcement collars and lines in one mesh.
  function tube(path, radius, dye, steps, sides = 12) {
    const color = new THREE.Color();
    for (let i = 0; i <= steps; ++i) {
      const t = i / steps, p = path(t), r = radius(t);
      const tangent = path(Math.min(1, t + .001)).sub(path(Math.max(0, t - .001))).normalize();
      const across = new V(-tangent.y, tangent.x, 0).normalize();
      const up = new V().crossVectors(tangent, across);
      const offset = positions.length / 3;
      for (let j = 0; j < sides; ++j) {
        const angle = 2 * PI * j / sides;
        const point = p.clone().addScaledVector(across, r * cos(angle)).addScaledVector(up, r * sin(angle));
        positions.push(point.x, point.y, point.z);
        color.set(dye(t, angle));
        colors.push(color.r, color.g, color.b);
        if (!i) continue;
        const a = offset + j, b = offset + (j + 1) % sides;
        indices.push(a - sides, b - sides, a, a, b - sides, b);
      }
    }
  }
  const leading = t => skin(2 * t - 1, 0);
  tube(leading, t => {
    const a = abs(2 * t - 1);
    const seam = (Math.round(t * 400) % 20 === 0) ? .97 : 1;
    return (.145 - .084 * a ** 1.75) * seam * Math.min(1, (1 - a) * 110);
  }, (t, angle) => {
    const a = abs(2 * t - 1);
    if (a > .985 || a < .021 || abs(a - .6) < .025) return coal;
    if (a > .93 && a < .953) return 0xffda97;
    if (Math.round(t * 400) % 20 === 0) return 0x080a0d;
    if (a > .72) return a > .88 && a < .91 ? saffron : coal;
    if (cos(angle) > .25) return saffron;
    return sin(angle) > .95 ? tape : coal;
  }, 400, 20);
  for (const u of ribs) {
    const center = v => {
      const p = skin(u, v);
      p.z += .05 * (1 - v) + .01;
      return p;
    };
    tube(center, v => (.077 - .061 * v) * Math.min(1, (1 - v) * 48), v => {
      if (v < .16 || v > .9) return coal;
      if (v < .21) return 0xffd29a;
      return u === 0 ? 0x992210 : 0x29282a;
    }, 48);
  }
  function cord(a, b, radius, color) {
    tube(t => a.clone().lerp(b, t), () => radius, () => color, 1, 6);
  }
  for (const sign of [-1, 1]) {
    const tip = skin(sign, 1).add(new V(-sign * .026, -.035, .067));
    const junction = new V(sign * 1.95, -.88, 2.08);
    tips.push(tip);
    bridles.push(junction);
    cord(skin(sign, .82), tip, .025, coal);
    cord(skin(sign * .964, 1), tip, .014, saffron);
    const fork = new V(sign * 2.18, -.115, 1.05);
    for (const station of [.285, .59, .865]) {
      const start = skin(sign * station, 0);
      const end = station > .8 ? junction : fork;
      cord(start, end, .0065, 0x302b2a);
      cord(start, start.clone().lerp(end, .12), .017, coal);
    }
    cord(fork, junction, .0075, coal);
    cord(junction, junction.clone().lerp(fork, .11), .018, saffron);
  }
  const frame = new THREE.BufferGeometry();
  frame.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  frame.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  frame.setIndex(indices);
  frame.computeVertexNormals();
  const spars = new THREE.Mesh(frame, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .61 }));
  spars.name = 'Dacron frame and bridles';
  group.add(spars);

  function update(t, steer = 0, power = .5) {
    const m = sail.morphTargetInfluences;
    const phase = t * 10 + .65 * sin(3.2 * t);
    m[0] = power - .5 + .13 * sin(t * 2.8);
    m[1] = steer;
    m[2] = (.95 - .65 * power) * cos(phase);
    m[3] = (.95 - .65 * power) * sin(phase);
  }
  return { group, update, tips, bridles };
}
