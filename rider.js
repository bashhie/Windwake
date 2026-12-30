import * as THREE from 'three';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1);
const TAU = Math.PI * 2;
const { sin, cos, abs, exp, PI } = Math;
const bell = x => exp(-x * x);

// Periodic, physical-scale surface relief. Keep the weave in the normal map
// so the mip chain can filter it out on the far side of the bar.
function relief(height, strength) {
  const n = 256, pixels = new Uint8Array(n * n * 4);
  const h = new Float32Array(n * n);
  let seed = 937;
  for (let i = 0; i < h.length; ++i) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    h[i] = height((i % n) * TAU / n, (i >> 8) * TAU / n, seed / 4294967296);
  }
  for (let i = 0; i < h.length; ++i) {
    const dx = h[i] - h[i % n === 255 ? i - 255 : i + 1];
    const dy = h[i] - h[(i + n) % h.length];
    const v = V(dx * strength, dy * strength, 1).normalize();
    pixels.set([128 + 127 * v.x, 128 + 127 * v.y, 128 + 127 * v.z, 255], i * 4);
  }
  const map = new THREE.DataTexture(pixels, n, n);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return map;
}

export function createRider() {
  const group = new THREE.Group();
  group.name = 'Windwake • control bar';
  const harness = new THREE.Group();
  harness.name = 'Safety release';
  group.add(harness);
  const tips = [];
  const center = V(0, .012, -.009);
  const cloth = relief((x, y, r) => .42 * sin(32 * x + sin(19 * y)) * cos(19 * y) + r, .57);
  const eva = relief((x, y, r) => .24 * r + Math.min(.68, abs(sin(4 * x + 3 * y) * sin(4 * x - 3 * y)) * 4), 1.35);
  const braid = relief((x, y, r) => sin(10 * x + 22 * y) * cos(10 * x - 22 * y) + r * .3, .9);
  const material = (roughness, metalness = 0, normalMap = null) =>
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness, metalness, normalMap });
  const neoprene = material(.43, 0, cloth), grip = material(.5, 0, eva);
  const rope = material(.54, 0, braid), metal = material(.24, .88);
  const rubber = material(.43), ink = material(.33);
  const black = 0x101518, carbon = 0x22292c, slate = 0x384347, ivory = 0xe0e9dc;
  const coral = 0xff431b, red = 0xc51c0b, mint = 0x8bdfd4, silver = 0xbcc5c6;

  // Model in millimetres. Batch the small mouldings, stitches and inset
  // graphics into indexed meshes by material, baking reflection and scale.
  let parent = group, side = 1;
  const batches = new Map();
  function surface(mat, color, rows, cols, point, closed = true, uScale = 1, vScale = 1, shade) {
    if (!batches.has(parent)) batches.set(parent, new Map());
    const parts = batches.get(parent);
    if (!parts.has(mat)) parts.set(mat, { position: [], uv: [], color: [], index: [] });
    const b = parts.get(mat), base = b.position.length / 3, c = new THREE.Color(color);
    const stride = closed ? cols : cols + 1;
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i < stride; i++) {
        const u = i / cols, v = j / rows, p = point(v, u);
        const ao = shade ? shade(v, u) : 1;
        b.position.push(p.x * side * .001, p.y * .001, p.z * .001);
        b.color.push(c.r * ao, c.g * ao, c.b * ao);
        b.uv.push(u * uScale, v * vScale);
        if (j === rows || i === cols) continue;
        const a = base + j * stride + i, d = base + j * stride + (i + 1) % stride;
        if (side > 0) b.index.push(a, d, a + stride, d, d + stride, a + stride);
        else b.index.push(a, a + stride, d, d, a + stride, d + stride);
      }
    }
  }

  // A sweep returns its skin as a function too, so printing and panel seams
  // can follow the very same compound curves as the fitted glove beneath.
  function sweep(mat, color, knots, axis, steps, segments, shape, shade, exponent = 1) {
    const path = new THREE.CatmullRomCurve3(knots.map(k => V(...k)));
    const widths = new THREE.CatmullRomCurve3(knots.map((k, i) => V(k[3], k[4] ?? k[3], i)), false, 'catmullrom');
    const frames = new Map();
    function skin(v, angle, offset = 0) {
      let frame = frames.get(v);
      if (!frame) {
        const tangent = path.getTangent(v);
        const up = tangent.clone().cross(axis).normalize();
        frame = [path.getPoint(v), up.clone().cross(tangent), up, widths.getPoint(v)];
        frames.set(v, frame);
      }
      const [p, across, up, w] = frame;
      const bump = offset + (shape ? shape(v, angle) : 0);
      const round = x => Math.sign(x) * abs(x) ** exponent;
      return p.clone().addScaledVector(across, round(cos(angle)) * (w.x + bump))
        .addScaledVector(up, round(sin(angle)) * (w.y + bump));
    }
    surface(mat, color, steps, segments, (v, u) => skin(v, TAU * u), true,
      TAU * knots[Math.floor(knots.length / 2)][3] / 28, path.getLength() / 28, shade);
    return skin;
  }

  function piping(points, radius, color, mat = rubber, segments = 6) {
    const curve = new THREE.CatmullRomCurve3(points);
    const n = points.length * 2;
    const frames = curve.computeFrenetFrames(n, false);
    const centers = curve.getPoints(n);
    surface(mat, color, n, segments, (v, u) => {
      const j = Math.round(v * n);
      return centers[j].clone().addScaledVector(frames.normals[j], radius * cos(u * TAU))
        .addScaledVector(frames.binormals[j], radius * sin(u * TAU));
    }, true, TAU * radius / 28, curve.getLength() / 28);
  }

  function patch(skin, mat, color, v0, v1, a0, a1, height, skew = 0, rows = 5, cols = 16) {
    surface(mat, color, rows, cols, (v, u) =>
      skin(v0 + v * (v1 - v0) + skew * (u - .5), a0 + u * (a1 - a0), height), false);
  }

  // Turned parts: axial distance, radius, optional second radius. Reversing
  // the profile along the inside edge leaves an actual open bore.
  function turn(mat, color, origin, dir, axis, profile, segments = 36, shade) {
    const normal = dir.clone().cross(axis);
    const r = profile[0][1];
    surface(mat, color, profile.length - 1, segments, (v, u) => {
      const [x, a, b = a] = profile[Math.round(v * (profile.length - 1))];
      return origin.clone().addScaledVector(dir, x).addScaledVector(axis, a * cos(TAU * u))
        .addScaledVector(normal, b * sin(TAU * u));
    }, true, TAU * r / 28, abs(profile.at(-1)[0] - profile[0][0]) / 28, shade);
  }

  const down = V(0, -.8, .6), front = V(0, .6, .8), origin = V(0, 0, 0);
  const spool = (mat, color, profile) => turn(mat, color, origin, down, X, profile);
  spool(metal, 0x6b797e, [[-15, 20, 12], [-14, 24, 15], [-10, 29, 16], [9, 29, 16],
    [14, 24, 15], [15, 20, 12], [15, 12, 9], [13, 11, 8], [-13, 11, 8], [-15, 12, 9], [-15, 20, 12]]);
  spool(metal, silver, [[-16, 12, 9], [-15.7, 15, 11], [-14, 16, 12], [-13, 12, 9],
    [13, 12, 9], [14, 16, 12], [15.7, 15, 11], [16, 12, 9], [15, 10, 7], [-15, 10, 7], [-16, 12, 9]]);
  for (const sign of [-1, 1]) {
    side = sign;
    const port = sign < 0, body = port ? coral : carbon, accent = port ? ivory : mint;
    const shaft = (mat, color, profile) => turn(mat, color, origin, X, Y, profile);
    shaft(rubber, black, [[18, 12], [24, 15.3], [29, 15.3], [33, 13], [254, 12.8]]);
    shaft(metal, silver, [[29, 15.3], [29.4, 15.5], [31, 15], [31.4, 14.5]]);
    const handle = sweep(grip, body, [[31, 0, 0, 14.4], [36, 0, 0, 14], [52, 0, 0, 13.6],
      [113, 0, 0, 13.5], [167, 0, 0, 13.5], [200, 0, 0, 13.7], [225, 0, 0, 15], [234, 0, 0, 16]],
      Y, 112, 36, (v, a) => .18 * cos(a * 12) + .16 * sin(v * 145),
      v => 1 - .66 * bell((v - .51) / .195) - .25 * bell((v - .96) / .035));
    patch(handle, rubber, port ? red : black, .08, .89, 1.85, 3.8, .36, .04, 70);
    for (const v of [.118, .174, .23, .819, .858]) {
      patch(handle, ink, accent, v, v + .018, -.36, 1.96, .51, -.057);
    }
    for (const x of [34, 37, 219, 222, 225]) {
      const r = x < 100 ? 14.4 : 15.3;
      shaft(rubber, x === 34 || x === 225 ? accent : black, [[x - .7, r - .4], [x, r + .5], [x + 1, r + .5], [x + 1.6, r - .4]]);
    }
    shaft(rubber, black, [[224, 14], [228, 17], [232, 21], [241, 22], [256, 20], [270, 17], [274, 13], [275, 0]]);

    // Dual-density float and flared line winder, with an exposed leader eye.
    const float = sweep(grip, body, [[243, -30, 21, 2], [248, -30, 20, 12, 10],
      [254, -20, 14, 19, 14], [256, -3, 2, 23, 20], [257, 14, -10, 22, 19],
      [260, 33, -24, 18, 16], [264, 60, -43, 15, 14], [267, 84, -61, 11.5],
      [268, 94, -69, 9], [268, 96, -71, 4]], X, 68, 36, null, v => .76 + .24 * sin(v * PI), .83);
    patch(float, rubber, port ? red : black, .14, .93, -.72, .78, .38, .02, 42);
    patch(float, rubber, black, .56, .94, .78, 1.68, .42, -.08, 24);
    patch(float, ink, accent, .59, .606, .78, 1.67, .75, -.08);
    for (let i = 0; i < 3; i++) {
      patch(float, ink, accent, .68 + i * .047, .706 + i * .047, 1.81, 2.59, .51, .041);
    }
    const mount = V(268, 94, -69), up = down.clone().negate();
    turn(rubber, black, mount, up, X, [[-4, 8], [0, 9], [5, 8], [9, 6], [10, 2]]);
    turn(metal, silver, mount, up, X, [[8, 5], [10, 5], [11, 4], [11, 2]]);
    const tip = V(271, 138, -99);
    piping([mount, V(269, 112, -82), tip], 2.15, port ? coral : ivory, rope, 12);
    turn(rope, black, V(270, 128, -92), up, X, [[-3, 2.1], [-2, 3.2], [5, 3.2], [6, 2.1]], 16);
    tips.push(V(side * tip.x, tip.y, tip.z).multiplyScalar(.001));
    for (const p of [V(21, 10, 12), V(250, 7, 17)]) {
      turn(metal, silver, p, front, X, [[-3, 4.3], [0, 4.3], [.6, 3.6], [.6, 1.7], [-1, 1.7]], 24);
      turn(rubber, black, p, front, X, [[-.6, 1.9], [.4, 1.9], [.4, 0]], 6);
    }

    makeHand();
  }

  function makeHand() {
    // Hand coordinates: distance along the metacarpals and height above
    // the shaft. Positive height is the dorsal (camera-facing) side.
    const hand = (x, s, h, w, d) => [x, .8 * s + .6 * h, -.6 * s + .8 * h, w, d];
    const inner = X.clone().negate();
    const seam = (skin, path, color = slate, radius = .53, lift = .24) =>
      piping(path.map(([v, a]) => skin(v, a, lift)), radius, color);
    const sleeve = sweep(neoprene, 0x151b20, [[400, -350, 260, 56, 53], [315, -232, 190, 53, 50],
      [232, -143, 131, 45, 41], hand(203, -139, 18, 39, 34), hand(185, -109, 18, 35, 30),
      hand(174, -84, 19, 31, 25)], inner, 96, 44,
      (v, a) => (1 + sin(a * 3 + 2 * v) * .44) * (1.32 * sin(75 * v + 2 * cos(a)) * bell((v - .76) / .13)
        + .5 * sin(115 * v + 3 * cos(a + v)) * bell((v - .68) / .17)), v => 1 - .48 * bell((v - .85) / .08));
    for (const a of [.83, 2.34]) {
      const line = Array.from({ length: 18 }, (_, i) => [i / 18, a + .31 * sin(i / 6)]);
      seam(sleeve, line, black, 1.2);
      seam(sleeve, line, slate, .34, 1.45);
    }
    const palm = sweep(neoprene, 0x191f23, [hand(189, -114, 18, 35, 29), hand(180, -98, 18, 36, 29),
      hand(173, -83, 18, 34, 26), hand(164, -65, 18, 36, 24), hand(154, -48, 18, 41, 24),
      hand(146, -29, 21, 45, 21), hand(141, -14, 25, 45, 16), hand(140, -4, 26, 43, 13),
      hand(139, 5, 25, 39, 9), hand(139, 9, 24, 29, 3)], inner, 78, 64,
      (v, a) => {
        const dorsal = Math.max(0, sin(a));
        const knuckles = -cos(cos(a) * 12.55 + .2) * 1.75 * bell((v - .748) / .157);
        const tendons = -.7 * cos(12 * cos(a) - 3 * v + 2) * bell((v - .55) / .18);
        const folds = 1.05 * sin(78 * v + 1.8 * sin(3 * a + 6 * v)) * bell((v - .29) / .105);
        return (knuckles + tendons) * dorsal + folds;
      }, (v, u) => .61 + .39 * Math.max(0, sin(u * TAU)) - .25 * bell((v - .19) / .035), .82);

    // Taper and stagger each finger. The first joint is partly buried in
    // the back panel and the last rolls around and under the grip.
    const digits = [[107, 11.7, 1], [129.7, 11.85, 3], [152.1, 11.1, 0], [172.5, 10, -4.2]];
    digits.forEach(([x, w, stagger], i) => {
      const f = i - 1.5, r = 13.2 + w;
      const finger = sweep(neoprene, 0x1a2024, [hand(x + 4, -17, 25, w * .94, 9),
        hand(x + 1, -5 + stagger, r + 1.6, w * 1.04, w + 1), hand(x, 4 + stagger, r, w, w + .8),
        hand(x - 1, 13 + stagger * .6, r - 4.2, w * .94, w - .2), hand(x - 1, r - 3, 12 + stagger * .42, w, w),
        hand(x, r, 1, w * .96, w * .94), hand(x + f, r - 3, -11, w * .88, w * .9),
        hand(x + f * 1.5, 11, -r + 4, w * .88, w * .88), hand(x + f, -3, -r + 1, w * .82, w * .82),
        hand(x, -13 - stagger, -17, w * .73, w * .7), hand(x, -16 - stagger, -14, .24, .24)],
        inner, 49, 24, (v, a) => .46 * sin(87 * v + 1.3 * cos(2 * a)) * (bell((v - .22) / .056) + bell((v - .52) / .071)),
        (v, u) => (.43 + .57 * Math.max(0, sin(TAU * u))) * (.64 + .36 * Math.min(1, v * 6)), .86);
      for (const a of [.48, 2.66]) {
        seam(finger, [[.12, a], [.2, a], [.31, a + .08], [.45, a], [.62, a - .08], [.8, a]], black, .64);
      }
      patch(finger, rubber, 0x10161b, .286, .477, .63, 2.51, .35, -.02, 12);
      for (let j = 0; j < 3; j++) {
        patch(finger, rubber, 0x2a3032, .31 + .052 * j, .33 + .052 * j, .82, 2.32, .67, -.02, 2);
      }
    });

    const thumb = sweep(neoprene, 0x13191d, [hand(149, -62, 18, 19, 14), hand(132, -49, 17, 20, 18),
      hand(119, -37, 13, 18, 17), hand(105, -30, 5, 15, 15), hand(96, -25, -5, 13, 13),
      hand(91, -18, -17, 12, 12), hand(93, -8, -25, 11, 10), hand(98, -2, -28, 7, 7),
      hand(100, 0, -28, .3, .3)], Z, 48, 28, (v, a) => .42 * sin(62 * v + a) * bell((v - .45) / .19));
    seam(thumb, [[.1, .7], [.24, .84], [.39, 1], [.54, 1.07], [.68, .87], [.83, .72]], black, .9);

    // Bound cuff, adjustable wrist tab and elastic panel seams.
    patch(palm, rubber, black, .013, .199, 0, TAU, 2, 0, 15, 56);
    patch(palm, neoprene, 0x272e31, .04, .173, .49, 2.97, 3.1, .013, 10, 36);
    for (const v of [.042, .164]) {
      seam(palm, Array.from({ length: 15 }, (_, i) => [v + .013 * (i / 14 - .5), .49 + 2.48 * i / 14]), 0x495152, .42, 3.3);
    }
    const binding = [[.186, .69], [.29, .74], [.414, .83], [.55, .76], [.638, .74],
      [.674, 1.08], [.685, 1.57], [.675, 2.06], [.636, 2.42], [.508, 2.34], [.36, 2.22], [.19, 2.19]];
    seam(palm, binding, black, 1.24, .41);
    seam(palm, binding, 0x363e40, .41, 1.49);
    // Screen-printed split chevron, worn silver over the back of each hand.
    for (let i = 0; i < 2; i++) {
      const v = .447 + i * .058;
      patch(palm, ink, i ? 0x94a2a2 : 0x596667, v, v + .029, 1.32, 1.57, .54, .093);
      patch(palm, ink, i ? 0x94a2a2 : 0x596667, v, v + .029, 1.57, 1.82, .54, -.093);
    }
  }

  // The trim line continues through the fairlead into a free-swivelling
  // release. Pivot only this lower assembly so the three kite anchors stay put.
  parent = harness;
  side = 1;
  spool(rope, 0x3a4244, [[-15, 5.7], [61, 5.7]]);
  piping([V(-6, 10, -7), V(-7, -25, 19), V(-6, -46, 34)], 1.8, coral, rope, 10);
  spool(rubber, black, [[42, 6], [44, 10], [48, 11], [53, 11], [56, 14], [66, 14]]);
  spool(metal, silver, [[48, 11], [49, 11.5], [52, 11.5], [53, 11]]);
  spool(rubber, 0xe7200b, [[54, 12], [55, 18], [57, 20], [63, 20], [68, 17], [78, 16], [91, 16],
    [99, 18], [101, 20], [106, 20], [109, 17], [109, 12]]);
  for (const x of [60, 64, 97, 101, 105]) {
    const r = x === 97 ? 17.7 : 20;
    spool(rubber, red, [[x - 1, r - 1], [x - .5, r + .55], [x + .5, r + .55], [x + 1, r - 1]]);
  }
  for (const distance of [72, 81]) {
    const chevron = [-6, -3, 0, 3, 6].map(x => down.clone().multiplyScalar(distance + abs(x))
      .addScaledVector(front, Math.sqrt(16.7 ** 2 - x * x)).addScaledVector(X, x));
    piping(chevron, .95, ivory, ink);
  }
  for (const x of [-12, 12]) {
    const pin = down.clone().multiplyScalar(104).addScaledVector(front, 16).addScaledVector(X, x);
    turn(metal, silver, pin, front, X, [[-4, 3], [1, 3], [2, 0]], 16);
  }
  spool(rubber, black, [[108, 13], [111, 16], [126, 15], [131, 11], [134, 8], [134, 0]]);
  spool(metal, silver, [[117, 16], [118, 16.4], [124, 16.4], [125, 15]]);
  piping([V(-8, -99, 74), V(-28, -130, 97), V(-31, -161, 121), V(0, -185, 139),
    V(31, -161, 121), V(28, -130, 97), V(8, -99, 74)], 6.5, black, rubber, 16);
  piping([V(0,-163,134), V(0,-190,139), V(0,-236,158), V(0,-370,217)], 9, slate, rope, 16);
  piping([V(-15,-181,139), V(0,-166,146), V(15,-181,139)], 4.8, silver, metal, 16);

  for (const [node, parts] of batches) {
    for (const [mat, b] of parts) {
      const geometry = new THREE.BufferGeometry();
      for (const key of ['position', 'color', 'uv']) {
        geometry.setAttribute(key, new THREE.Float32BufferAttribute(b[key], key === 'uv' ? 2 : 3));
      }
      geometry.setIndex(b.index);
      geometry.computeVertexNormals();
      const mesh = new THREE.Mesh(geometry, mat);
      mesh.castShadow = mesh.receiveShadow = true;
      node.add(mesh);
    }
  }

  function update(t, steer, power) {
    harness.rotation.z = .066 * steer + .012 * sin(t * 3.1) * (1 - power);
    harness.rotation.x = .042 * (.5 - power) + .009 * sin(t * 4.7);
  }
  return { group, update, tips, center };
}
