// The pixel town: a small isometric 3D scene drawn at low resolution so it looks like a 90s sim game.
// index.html talks to it only through window.Town. Needs three.min.js loaded first.
window.Town = (() => {
  const T = THREE, W = 10, D = 8, H = 3.3, PEAK = 2.7, F = 3.2; // room width, depth, wall height, gable height, floor level
  const PX = 2; // one drawn pixel = 2 screen pixels
  const WALLS = [{ L: W, off: D / 2, a: 0 }, { L: D, off: W / 2, a: Math.PI / 2 }, { L: W, off: D / 2, a: Math.PI }, { L: D, off: W / 2, a: -Math.PI / 2 }];
  let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const pick = a => a[Math.floor(rnd() * a.length)];

  // ---------- textures and materials ----------
  function tex(w, h, paint, rx = 1, ry = 1) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'), w, h);
    const t = new T.CanvasTexture(c); t.magFilter = t.minFilter = T.NearestFilter; t.generateMipmaps = false;
    t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rx, ry); return t;
  }
  const mats = new Map(), lineMats = new Map();
  const memo = (m, k, f) => { if (!m.has(k)) m.set(k, f()); return m.get(k); };
  const mat = (c, glow) => memo(mats, c + (glow ? '*' : ''), () => new T.MeshLambertMaterial({ color: c, emissive: glow ? c : 0, emissiveIntensity: glow ? .75 : 0, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }));
  const texMat = (key, make) => memo(mats, key, () => new T.MeshLambertMaterial({ map: make(), polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1, side: T.DoubleSide }));
  const shade = (c, k) => '#' + new T.Color(c).multiplyScalar(k).getHexString();
  const siding = c => texMat('siding' + c, () => tex(4, 8, (g, w, h) => { g.fillStyle = c; g.fillRect(0, 0, w, h); g.fillStyle = shade(c, .72); g.fillRect(0, 0, w, 2); }, 1, 7));
  const shingles = c => texMat('shingle' + c, () => tex(16, 16, (g, w, h) => {
    g.fillStyle = c; g.fillRect(0, 0, w, h); g.fillStyle = shade(c, .6);
    g.fillRect(0, 0, 16, 1); g.fillRect(0, 8, 16, 1); g.fillRect(2, 0, 1, 8); g.fillRect(10, 0, 1, 8); g.fillRect(6, 8, 1, 8); g.fillRect(14, 8, 1, 8);
  }, .9, .9));
  const planks = c => texMat('planks' + c, () => tex(32, 32, (g, w, h) => {
    g.fillStyle = c; g.fillRect(0, 0, w, h); g.fillStyle = shade(c, .78);
    for (let y = 0; y < 32; y += 8) { g.fillRect(0, y, 32, 1); g.fillRect(y * 5 % 32, y, 1, 8); }
  }, 5, 4));
  const paper = (c, p) => texMat('paper' + c + p, () => tex(16, 16, (g, w, h) => {
    g.fillStyle = c; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(255,255,255,.38)';
    if (p === 'stripes') g.fillRect(0, 0, 8, 16);
    if (p === 'checks') { g.fillRect(0, 0, 8, 8); g.fillRect(8, 8, 8, 8); }
    if (p === 'dots') { g.fillStyle = 'rgba(255,255,255,.75)'; g.fillRect(3, 3, 3, 3); g.fillRect(11, 11, 3, 3); }
  }, .9, .9)); // walls are measured in world units, so this repeats just under once per unit
  const leaf = c => texMat('leaf' + c, () => tex(32, 32, (g, w, h) => {
    for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) { g.fillStyle = shade(c, .55 + rnd() * .75); g.fillRect(x, y, 1, 1); }
  }, 2, 2));
  const grass = () => texMat('grass', () => tex(64, 64, (g, w, h) => {
    g.fillStyle = '#2f8424'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 1100; i++) { g.fillStyle = pick(['#226b1b', '#3a962c', '#1c5a18', '#2f8424']); g.fillRect(rnd() * 64 | 0, rnd() * 64 | 0, 1, 1 + rnd() * 2 | 0); }
  }, 18, 18));

  // ---------- building blocks ----------
  const noHit = () => {};
  function outline(mesh, c) {
    const l = new T.LineSegments(new T.EdgesGeometry(mesh.geometry, 25), memo(lineMats, c, () => new T.LineBasicMaterial({ color: c })));
    l.raycast = noHit; mesh.add(l); return mesh;
  }
  function solid(geo, m, x, y, z, line) {
    const o = new T.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true;
    if (line !== false) outline(o, line || shade('#' + (m.map ? '777777' : m.color.getHexString()), .4));
    return o;
  }
  // y is the bottom of the shape, not its middle
  const box = (w, h, d, c, x = 0, y = 0, z = 0, line) => solid(new T.BoxGeometry(w, h, d), typeof c === 'string' ? mat(c) : c, x, y + h / 2, z, line);
  const cyl = (r1, r2, h, c, x = 0, y = 0, z = 0, n = 10, glow) => solid(new T.CylinderGeometry(r1, r2, h, n), mat(c, glow), x, y + h / 2, z);
  const ball = (r, c, x, y, z, glow) => solid(new T.IcosahedronGeometry(r, 1), typeof c === 'string' ? mat(c, glow) : c, x, y, z, false);
  const group = (...parts) => { const g = new T.Group(); if (parts.length) g.add(...parts); return g; };
  const anim = (o, how) => { o.userData.anim = how; return o; };

  // sloped skirt between a big rectangle (bottom) and a smaller one (top)
  function skirt(w1, d1, w2, d2, h, m) {
    const c = (w, d, y) => [[-w / 2, y, d / 2], [w / 2, y, d / 2], [w / 2, y, -d / 2], [-w / 2, y, -d / 2]], lo = c(w1, d1, 0), hi = c(w2, d2, h), p = [], uv = [];
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4, len = i % 2 ? d1 : w1;
      p.push(...lo[i], ...lo[j], ...hi[j], ...lo[i], ...hi[j], ...hi[i]); uv.push(0, 0, len, 0, len, 2, 0, 0, len, 2, 0, 2);
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
    return solid(g, m, 0, 0, 0, '#111111');
  }
  function extrude(pts, depth, m) {
    return solid(new T.ExtrudeGeometry(new T.Shape(pts.map(p => new T.Vector2(...p))), { depth, bevelEnabled: false }), m, 0, 0, 0, '#3a2a20');
  }
  function pane(w, h, x, y, z, a = 0) { // house window seen from the street
    const g = group(box(w + .3, h + .3, .1, '#ffffff', 0, 0, 0), box(w, h, .14, winMat, 0, .15, 0), box(.08, h, .18, '#ffffff', 0, .15, 0, false), box(w, .08, .18, '#ffffff', 0, .15 + h / 2, 0, false));
    g.position.set(x, y, z); g.rotation.y = a; return g;
  }
  const winMat = new T.MeshLambertMaterial({ color: '#8cc7e8', emissive: '#ffd45c', emissiveIntensity: 0 });

  function tree(x, z, fruit, s = 1) {
    const g = group(cyl(.22, .3, 1.7, '#6b4526', 0, 0, 0, 6));
    for (const [a, b, c, r] of [[0, 3, 0, 1.35], [.9, 2.5, .3, .95], [-.85, 2.6, .35, .95], [.1, 2.4, .95, .95], [0, 2.5, -.9, .95], [.3, 3.9, .1, .85]]) g.add(ball(r, leaf('#2f8a35'), a, b, c));
    if (fruit) for (let i = 0; i < 16; i++) { const t = rnd() * 6.28, y = 2 + rnd() * 2; g.add(box(.17, .17, .17, fruit, Math.cos(t) * 1.5, y, Math.sin(t) * 1.5, false)); }
    g.position.set(x, 0, z); g.scale.setScalar(s); return g;
  }
  function pine(x, z) {
    const g = group(cyl(.2, .25, .8, '#6b4526', 0, 0, 0, 6));
    for (let i = 0; i < 3; i++) { const c = new T.Mesh(new T.ConeGeometry(1.35 - i * .32, 1.7, 8), leaf('#1f6b45')); c.position.y = 1.5 + i * 1; c.castShadow = true; g.add(c); }
    g.position.set(x, 0, z); return g;
  }

  // ---------- furniture: faces +z, stands on y=0. Wall things are centred on 0,0 with their back at z=0 ----------
  const books = (g, x, y, w) => { for (let a = 0; a < w - .1; a += .16) g.add(box(.14, .42 + rnd() * .2, .3, pick(['#c9283a', '#f2c230', '#3b78c2', '#f4efe2', '#3f9a5a', '#7a4fb0']), x + a, y, .03, false)); };
  const THINGS = {
    window: { n: 'Window', wall: 1, at: { w: 0, u: 0, h: 2.1 }, make: () => group(box(1.9, 1.7, .1, '#ffffff', 0, -.85, .05), box(1.6, 1.4, .06, winMat, 0, -.7, .1), box(.1, 1.4, .1, '#ffffff', 0, -.7, .12, false), box(1.6, .1, .1, '#ffffff', 0, -.05, .12, false), box(.42, 1.8, .16, '#d23b3b', -.95, -.95, .16), box(.42, 1.8, .16, '#d23b3b', .95, -.95, .16), box(2.5, .14, .22, '#8a5a30', 0, .85, .16)) },
    lights: { n: 'String lights', wall: 1, at: { w: 1, u: 0, h: 2.95 }, make: () => { const g = group(); for (let i = 0; i <= 12; i++) { const x = -2.7 + i * .45, y = -.35 * Math.sin(i / 12 * Math.PI * 3) ** 2; g.add(box(.47, .05, .05, '#222222', x, y, .08, false), ball(.13, ['#ff5a6e', '#ffd84d', '#5fd0ff', '#7be07b'][i % 4], x, y - .12, .12, 1)); } return g; } },
    disco: { n: 'Disco ball', at: { x: .5, z: .5, r: 0 }, make: () => { const b = anim(group(solid(new T.SphereGeometry(.55, 10, 7), mat('#c9d4ea', 1), 0, 0, 0, '#6d7da6')), 'spin'); b.position.y = 3.3; return group(cyl(.03, .03, 1.3, '#222222', 0, 3.85, 0, 4), b); } },
    rug: { n: 'Rug', flat: 1, at: { x: .4, z: .6, r: 0 }, make: () => group(box(4.2, .05, 2.8, '#b3283a'), box(3.6, .07, 2.2, '#f0d9a8', 0, 0, 0), box(3, .09, 1.6, '#2f6f8a', 0, 0, 0), box(1.6, .11, .7, '#f0d9a8', 0, 0, 0)) },
    sofa: { n: 'Sofa', at: { x: -4.1, z: .8, r: 1 }, make: () => group(box(3, .55, 1.2, '#a8632c', 0, .12, 0), box(3, .95, .35, '#b8713a', 0, .5, -.45), box(.35, .85, 1.25, '#b8713a', -1.4, .12, 0), box(.35, .85, 1.25, '#b8713a', 1.4, .12, 0), box(1.15, .2, .85, '#d08c4e', -.6, .67, .12), box(1.15, .2, .85, '#d08c4e', .6, .67, .12), box(.5, .5, .2, '#e8c83c', -.85, .85, -.15)) },
    bed: { n: 'Bed', at: { x: 3.4, z: -2, r: 0 }, make: () => group(box(2.2, 1.4, .18, '#8a4f2d', 0, 0, -1.6), box(2.1, .4, 3.2, '#a8653b', 0, .1, 0), box(2, .3, 3.05, '#ffffff', 0, .5, 0), box(2.08, .36, 2.1, '#5b78c9', 0, .5, .5), box(1.3, .25, .6, '#ffe9f0', 0, .8, -1.1), box(2.2, .7, .15, '#8a4f2d', 0, 0, 1.6)) },
    record: { n: 'Record player', at: { x: -2.6, z: -3.4, r: 0 }, make: () => {
      const g = group(box(1.9, 1, .9, '#8a4f2d', 0, .12, 0), box(1.7, .8, .1, '#4a2816', 0, .2, .43)); books(g, -.75, .22, 1.6);
      g.children.slice(-10).forEach(b => { b.position.z = .42; });
      const disc = anim(group(cyl(.38, .38, .06, '#151515', 0, 0, 0, 14), cyl(.13, .13, .08, '#e23b3b', 0, 0, 0, 8), box(.3, .07, .05, '#8a8a8a', .2, .01, 0, false)), 'spin'); disc.position.set(-.18, 1.37, 0);
      g.add(box(1.2, .24, .85, '#e6ddc8', 0, 1.12, 0), disc, box(.06, .06, .5, '#999999', .42, 1.42, .05)); return g;
    } },
    lamp: { n: 'Lamp', at: { x: -4.4, z: -1.6, r: 0 }, lamp: 2.3, make: () => group(cyl(.35, .4, .1, '#3a2a20'), cyl(.05, .05, 1.9, '#3a2a20', 0, .1, 0, 5), cyl(.28, .52, .65, '#ffdf6b', 0, 1.95, 0, 10, 1)) },
    plant: { n: 'Plant', at: { x: -4.3, z: -3.3, r: 0 }, make: () => { const g = group(cyl(.38, .28, .6, '#c4623a')); for (let i = 0; i < 9; i++) { const a = i * .7, l = box(.2, 1.15 + i % 3 * .3, .07, i % 2 ? '#3f9a45' : '#2c7636', Math.cos(a) * .3, .5, Math.sin(a) * .3); l.rotation.set(Math.sin(a) * .5, -a, -Math.cos(a) * .5); g.add(l); } return g; } },
    shelf: { n: 'Bookshelf', at: { x: 2.4, z: -3.6, r: 0 }, make: () => { const g = group(box(1.8, 2.7, .1, '#5e331d', 0, 0, -.25), box(.1, 2.7, .6, '#8a4f2d', -.9, 0, 0), box(.1, 2.7, .6, '#8a4f2d', .9, 0, 0)); for (let y = 0; y < 4; y++) { g.add(box(1.8, .1, .6, '#8a4f2d', 0, y * .87, 0)); if (y < 3) books(g, -.74, y * .87 + .1, y === 1 ? 1.1 : 1.6); } g.add(ball(.2, '#3f9a5a', .55, 1.2, .1)); return g; } },
    table: { n: 'Coffee table', at: { x: -1.8, z: .8, r: 1 }, make: () => group(box(1.7, .12, .95, '#9c4a2a', 0, .6, 0), ...[[-.7, -.35], [.7, -.35], [-.7, .35], [.7, .35]].map(([x, z]) => box(.12, .6, .12, '#6e3019', x, 0, z)), cyl(.12, .1, .22, '#ffffff', -.4, .72, 0, 7), box(.55, .08, .4, '#3b78c2', .3, .72, 0), box(.5, .07, .36, '#e8c83c', .32, .8, .02)) },
    guitar: { n: 'Guitar', at: { x: .9, z: -3.6, r: 0 }, make: () => { const g = group(cyl(.42, .42, .2, '#d98336', 0, 0, 0, 10), cyl(.32, .32, .2, '#d98336', 0, 0, -.55, 10), cyl(.13, .13, .22, '#2a1408', 0, 0, -.35, 8), box(.13, .1, 1.3, '#5e331d', 0, .14, -1.3), box(.24, .12, .3, '#2a1408', 0, .13, -2)); g.rotation.x = 1.4; g.position.set(0, .45, .15); return group(g, box(.6, .1, .4, '#333333')); } },
    tv: { n: 'TV', at: { x: 2.2, z: 2.6, r: 2 }, make: () => group(box(1.7, .6, .8, '#8a4f2d'), box(1.4, 1.05, .75, '#c9772f', 0, .6, 0), box(1, .75, .06, '#7fd4f2', -.13, .75, .38), box(.14, .14, .08, '#ffffff', .55, 1.3, .38), box(.14, .14, .08, '#ffffff', .55, 1.05, .38), box(.04, .6, .04, '#222222', -.2, 1.65, 0), box(.04, .6, .04, '#222222', .2, 1.65, 0)) },
    fridge: { n: 'Fridge', at: { x: 4.2, z: -3.4, r: 0 }, make: () => group(box(1.15, 2.4, 1, '#f3f3ee'), box(1.05, .06, .04, '#777777', 0, 1.6, .5, false), box(.08, .5, .1, '#888888', -.42, 1.8, .53), box(.08, .6, .1, '#888888', -.42, .8, .53), box(.2, .2, .04, '#e23b3b', .2, 1.9, .51, false), box(.24, .3, .04, '#ffd84d', .1, 1.1, .51, false), box(.16, .16, .04, '#3b78c2', .38, 1.25, .51, false)) },
    cat: { n: 'Cat', at: { x: 1.6, z: 1.3, r: 0 }, make: () => { const c = '#e08a35', tail = box(.1, .6, .1, c, .2, .2, -.42); tail.rotation.x = -.4; return anim(group(box(.42, .4, .75, c, 0, .16, 0), box(.42, .38, .36, c, 0, .42, .42), box(.12, .16, .1, c, -.14, .8, .42), box(.12, .16, .1, c, .14, .8, .42), box(.07, .08, .03, '#111111', -.1, .6, .61, false), box(.07, .08, .03, '#111111', .1, .6, .61, false), box(.44, .1, .12, '#ffffff', 0, .3, .55, false), tail), 'bob'); } },
    kid: { n: 'Person', at: { x: 1.3, z: 2.4, r: 0 }, make: () => anim(group(box(.2, .7, .24, '#2f4fa8', -.14, 0, 0), box(.2, .7, .24, '#2f4fa8', .14, 0, 0), box(.56, .66, .32, '#d8323c', 0, .7, 0), box(.15, .58, .2, '#f0bd92', -.37, .76, 0), box(.15, .58, .2, '#f0bd92', .37, .76, 0), box(.42, .42, .4, '#f0bd92', 0, 1.38, 0), box(.48, .2, .46, '#1d1411', 0, 1.72, -.02), box(.48, .4, .14, '#1d1411', 0, 1.4, -.2), box(.06, .08, .03, '#111111', -.1, 1.56, .2, false), box(.06, .08, .03, '#111111', .1, 1.56, .2, false)), 'bob') }
  };
  const covers = new Map();
  function coverMat(url) { // shrink album art to 40px first so it turns into tidy pixel art
    return memo(covers, url, () => {
      const c = document.createElement('canvas'); c.width = c.height = 40; const g = c.getContext('2d'); g.fillStyle = '#b9a98a'; g.fillRect(0, 0, 40, 40);
      const t = new T.CanvasTexture(c); t.magFilter = t.minFilter = T.NearestFilter; t.generateMipmaps = false;
      const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => { g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, 40, 40); t.needsUpdate = true; dirty = true; }; im.src = url;
      return new T.MeshBasicMaterial({ map: t });
    });
  }
  function frame(o, playing) {
    const art = new T.Mesh(new T.PlaneGeometry(1.36, 1.36), coverMat(o.art)); art.position.z = .13;
    return group(box(1.6, 1.6, .1, playing ? '#ffe000' : '#6b3a1c', 0, -.8, .05, '#1a0d05'), art);
  }

  // ---------- the open house ----------
  function closedHouse(h) {
    const g = group(box(7, 3.6, 5.6, siding(h.out)), box(7.3, .3, 5.9, '#9a9488'));
    const roof = extrude([[-4.1, 0], [4.1, 0], [0, 3.1]], 6.6, shingles(h.roof)); roof.position.set(0, 3.6, -3.3); g.add(roof);
    for (const s of [1, -1]) {
      g.add(pane(1.1, 1.3, -2.1, 1.1, s * 2.82), pane(1.1, 1.3, 2.1, 1.1, s * 2.82), box(1.2, 2.3, .16, '#8a3a22', 0, .3, s * 2.82), box(1.8, .3, .9, '#b9b2a4', 0, 0, s * 3.2));
      g.add(pane(1.1, 1.2, s * 3.52, 1.2, 1.3, Math.PI / 2), pane(1.1, 1.2, s * 3.52, 1.2, -1.3, Math.PI / 2));
    }
    g.add(box(.8, 2, .8, '#a5452f', 2, 5, -1)); return g;
  }
  function openHouse(h) {
    const g = group(), white = '#ffffff', roof = shingles(h.roof);
    g.add(box(W + 3.4, .45, D + 3.4, '#a7a094'), box(W, F - .2, D, siding(h.out)));
    for (const [w, d, x, z] of [[W + 3.4, .1, 0, 1], [W + 3.4, .1, 0, -1], [.1, D + 3.4, 1, 0], [.1, D + 3.4, -1, 0]]) { // porch posts and rails
      const px = x * (W / 2 + 1.55), pz = z * (D / 2 + 1.55), len = Math.max(w, d) - .3, n = Math.round(len / 2.6), long = w > d;
      for (let i = 0; i <= n; i++) g.add(box(.16, 2.1, .16, white, long ? -len / 2 + i * len / n : px, .45, long ? pz : -len / 2 + i * len / n));
      for (let i = 0; i < n; i++) {
        if (z === 1 && i === Math.floor(n / 2)) continue; // gap for the stairs
        const c = -len / 2 + (i + .5) * len / n, l = len / n;
        g.add(long ? box(l, .1, .1, white, c, 1.2, pz, '#9aa0a8') : box(.1, .1, l, white, px, 1.2, c, '#9aa0a8'));
        for (let k = 1; k < 6; k++) { const q = c - l / 2 + k * l / 6; g.add(long ? box(.08, .72, .08, white, q, .48, pz, false) : box(.08, .72, .08, white, px, .48, q, false)); }
      }
    }
    const sk = skirt(W + 4, D + 4, W + .1, D + .1, .75, roof); sk.position.y = F - .75; g.add(sk);
    g.add(box(W + 4, .12, .12, white, 0, F - .82, D / 2 + 2), box(W + 4, .12, .12, white, 0, F - .82, -D / 2 - 2), box(.12, .12, D + 4, white, W / 2 + 2, F - .82, 0), box(.12, .12, D + 4, white, -W / 2 - 2, F - .82, 0));
    g.add(box(1.4, 2.1, .14, '#a8562c', 0, .45, D / 2 + .05), box(.14, .14, .1, '#ffe000', .45, 1.4, D / 2 + .14));
    for (let i = 0; i < 2; i++) g.add(box(2.4, .22 * (2 - i), .5, '#c9c2b4', 0, 0, D / 2 + 2.4 - i * .4));
    for (const s of [1, -1]) { for (const x of [-3.4, 3.4]) g.add(pane(1.4, 1.2, x, .8, s * (D / 2 + .03))); for (const z of [-2.2, 1.8]) g.add(pane(1.4, 1.2, s * (W / 2 + .03), .8, z, Math.PI / 2)); }
    const floor = box(W + .4, .2, D + .4, planks(h.floor), 0, F - .2, 0, '#3a2a20'); g.add(floor);
    WALLS.forEach((w, i) => { // four walls; the two nearest you are hidden
      const l = w.L / 2 + .2, gable = i % 2 === 0, pts = gable ? [[-l, 0], [l, 0], [l, H], [0, H + PEAK], [-l, H]] : [[-l, 0], [l, 0], [l, H], [-l, H]];
      const wall = extrude(pts, .2, [paper(h.wall, h.pattern), mat(shade(h.wall, .7))]); wall.position.z = -.2;
      const parts = [wall, box(w.L, .22, .08, white, 0, 0, .04)];
      if (gable) for (const s of [1, -1]) { const len = Math.hypot(l + .5, PEAK), b = box(len, .28, .75, roof, s * (l + .3) / 2, H + PEAK / 2 - .02, -.15, '#111111'); b.rotation.z = -s * Math.atan2(PEAK, l); parts.push(b); }
      else { const b = box(w.L + .9, .24, 1, roof, 0, H - .1, -.4, '#111111'); b.rotation.x = .5; parts.push(b); }
      const wg = group(...parts); wg.rotation.y = w.a; wg.position.set(-Math.sin(w.a) * w.off, F, -Math.cos(w.a) * w.off); wg.userData.wall = i; g.add(wg);
    });
    return g;
  }
  function setItem(obj, o) {
    const s = o.s || 1; obj.scale.setScalar(s);
    if (o.w != null) { const w = WALLS[o.w]; obj.rotation.y = w.a; obj.position.set(-Math.sin(w.a) * w.off + Math.cos(w.a) * o.u, F + o.h, -Math.cos(w.a) * w.off - Math.sin(w.a) * o.u); }
    else { obj.rotation.y = (o.r || 0) * Math.PI / 2; obj.position.set(o.x, F + (THINGS[o.k].flat ? 0 : .01), o.z); }
  }

  // ---------- neighbourhood ----------
  const LOTS = [[-17, -2, 1], [1, -16.5, 0], [21, -2, 3], [0, 21, 2]];
  function land() {
    const g = group(), ground = new T.Mesh(new T.PlaneGeometry(140, 140), grass()); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; g.add(ground);
    const slab = (w, d, c, x, z, y) => g.add(box(w, y, d, c, x, 0, z, false));
    slab(140, 1.6, '#b8b5ae', 0, 9.6, .08); slab(140, 4.4, '#2b2b2f', 0, 12.7, .04); slab(140, 1.6, '#b8b5ae', 0, 15.8, .08);
    slab(1.6, 140, '#b8b5ae', 10.6, 0, .09); slab(4.4, 140, '#2b2b2f', 13.7, 0, .05); slab(1.6, 140, '#b8b5ae', 16.8, 0, .09);
    slab(8.8, 4.4, '#2b2b2f', 13.7, 12.7, .1); slab(4.4, 7.6, '#2b2b2f', 13.7, 12.7, .1);
    for (let i = -60; i < 60; i += 1.6) { // pavement joints and road dashes
      g.add(box(.06, .1, 1.6, '#87847c', i, 0, 9.6, false), box(1.6, .11, .06, '#87847c', 10.6, 0, i, false));
      if (Math.abs(i - 13.7) > 4) g.add(box(.8, .06, .12, '#e8d85a', i, 0, 12.7, false)); if (Math.abs(i - 12.7) > 4) g.add(box(.12, .07, .8, '#e8d85a', 13.7, 0, i, false));
    }
    slab(2, 2.5, '#b8b5ae', 0, 7.6, .07);
    for (const [len, x, z, a] of [[6.6, -5.1, 8.3, 0], [6.6, 5.1, 8.3, 0], [16.8, 0, -7.6, 0], [15.9, -8.4, .35, 1], [15.9, 8.4, .35, 1]]) { // picket fence with flowers inside it
      const f = group(box(len, .1, .06, '#ffffff', 0, .3, 0, false), box(len, .1, .06, '#ffffff', 0, .65, 0, false));
      for (let q = -len / 2; q <= len / 2 + .01; q += .42) f.add(box(.18, .95, .1, '#ffffff', q, 0, 0, '#8f979c'));
      f.position.set(x, 0, z); f.rotation.y = a * Math.PI / 2; g.add(f);
      for (let q = -len / 2 + .3; q < len / 2; q += .32) { const inn = .45 + rnd() * .35, sx = a ? -Math.sign(x) * inn : q, sz = a ? q : -Math.sign(z) * inn; g.add(box(.2, .3 + rnd() * .25, .2, '#2c7636', x + sx, 0, z + sz, false), box(.17, .15, .17, pick(['#e23b3b', '#ffd84d', '#ff8ac0', '#ffffff', '#8b6be0']), x + sx, .45 + rnd() * .15, z + sz, false)); }
    }
    for (const [x, z, f, s] of [[-11.5, 6, '#e23b3b'], [-13.8, 7, '#e23b3b'], [-11, 1.5, '#e23b3b', .9], [-10.8, -7.5], [9.7, -11, '#ff9a2e', .9], [-7, -11], [18.8, 6.5, null, 1], [19.5, 18.8, '#e23b3b'], [-9, 18.5], [8, 18.8, null, .9], [-22, 6.5], [-9.5, -19]]) g.add(tree(x, z, f, s));
    for (const [x, z] of [[-13, -11], [-15.5, -9.5], [8, -16], [19, 10], [-13, 19], [12, -22]]) g.add(pine(x, z));
    const car = group(box(3, .7, 1.5, '#f2c230', 0, .3, 0), box(1.7, .6, 1.3, '#f7dc7a', -.1, 1, 0), ...[[-.9, .7], [.9, .7], [-.9, -.7], [.9, -.7]].map(([x, z]) => box(.6, .55, .25, '#111111', x, .05, z))); car.position.set(-6, .05, 13.6); g.add(car);
    const post = group(box(.12, 1, .12, '#6b4526'), box(.4, .4, .7, '#3b78c2', 0, 1, 0)); post.position.set(2.2, 0, 8.9); g.add(post);
    return g;
  }

  // ---------- scene, camera, drawing ----------
  let renderer, canvas, cb, scene, cam, rt, post, sun, sky, bulbs, houseG = null, itemsG = group(), hoods = group(), mark, dirty = true;
  let az = Math.PI / 4, goal = az, zoom = 1, night = false, playing = false, last = 0, clock = 0, data = null, key = '';
  const ray = new T.Raycaster();
  function free(g) { g?.traverse(o => { if (o.geometry) o.geometry.dispose(); }); } // materials are shared, so they stay

  function lightRig(s) { const a = new T.HemisphereLight('#ffffff', '#8a8f78', .62), d = new T.DirectionalLight('#fff3dc', .62); d.position.set(5, 14, 11); s.add(a, d); return [a, d]; }
  function init(el, callbacks) {
    canvas = el; cb = callbacks;
    renderer = new T.WebGLRenderer({ canvas, antialias: false, alpha: false }); renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.BasicShadowMap; renderer.setPixelRatio(1);
    scene = new T.Scene(); cam = new T.OrthographicCamera(-1, 1, 1, -1, .1, 200); [sky, sun] = lightRig(scene);
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 90 }); sun.shadow.bias = -.003; scene.add(sun.target);
    bulbs = [0, 1, 2, 3].map(() => { const l = new T.PointLight('#ffc765', 0, 15, 1.2); scene.add(l); return l; });
    mark = new T.Box3Helper(new T.Box3(), '#ffe000'); mark.raycast = noHit; mark.visible = false;
    scene.add(land(), itemsG, hoods, mark);
    rt = new T.WebGLRenderTarget(8, 8, { minFilter: T.NearestFilter, magFilter: T.NearestFilter });
    // second pass: limit the colours and dither them, like an old 256-colour screen
    const quad = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ uniforms: { t: { value: rt.texture } }, depthTest: false,
      vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: `varying vec2 v;uniform sampler2D t;float b2(vec2 a){a=floor(a);return fract(a.x/2.+a.y*a.y*.75);}
        void main(){vec3 c=texture2D(t,v).rgb;float d=b2(gl_FragCoord.xy*.5)*.25+b2(gl_FragCoord.xy)-.5;gl_FragColor=vec4(floor(c*11.+d*.55+.5)/11.,1.);}` }));
    quad.frustumCulled = false; post = { scene: new T.Scene(), cam: new T.Camera() }; post.scene.add(quad);
    new ResizeObserver(size).observe(canvas.parentElement); size(); pointer(); requestAnimationFrame(loop);
  }
  function size() {
    const r = canvas.parentElement.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return;
    const w = Math.ceil(r.width / PX), h = Math.ceil(r.height / PX);
    renderer.setSize(w, h, false); canvas.style.width = w * PX + 'px'; canvas.style.height = h * PX + 'px'; rt.setSize(w, h); aim();
  }
  function aim() {
    const w = canvas.width, h = canvas.height, tall = Math.max(18.5, 22 * h / w) / zoom, e = Math.PI / 6;
    cam.top = tall / 2; cam.bottom = -tall / 2; cam.right = tall * w / h / 2; cam.left = -cam.right; cam.updateProjectionMatrix();
    cam.position.set(Math.cos(az) * Math.cos(e) * 60, 60 * Math.sin(e) + 3.2, Math.sin(az) * Math.cos(e) * 60); cam.lookAt(0, 3.2, 0); cam.updateMatrixWorld();
    const s = az + .35; sun.position.set(Math.cos(s) * 22, 38, Math.sin(s) * 22); // the sun follows you so the open side is always lit
    houseG?.children.forEach(c => { if (c.userData.wall != null) c.visible = seen(c.userData.wall); });
    itemsG.children.forEach(c => { const o = data?.items[c.userData.i]; c.visible = !o || o.w == null || seen(o.w); });
    outlineSel(); dirty = true;
  }
  const seen = i => { const a = WALLS[i].a; return Math.sin(a) * Math.cos(az) + Math.cos(a) * Math.sin(az) > .02; };
  function outlineSel() {
    const o = itemsG.children.find(c => c.userData.i === data?.sel); mark.visible = !!o && o.visible;
    if (mark.visible) { o.updateMatrixWorld(true); mark.box.setFromObject(o).expandByScalar(.08); }
  }
  function mood() {
    sky.intensity = night ? .46 : .62; sky.color.set(night ? '#8fa0ff' : '#ffffff'); sun.intensity = night ? .2 : .62; sun.color.set(night ? '#9db0ff' : '#fff3dc');
    winMat.emissiveIntensity = night ? .85 : 0; winMat.color.set(night ? '#6b5a2a' : '#8cc7e8');
    const lamps = (data?.items || []).filter(o => THINGS[o.k]?.lamp);
    bulbs.forEach((b, i) => { const o = lamps[i]; b.intensity = o ? (night ? 1.5 : playing ? .5 : .15) : 0; if (o) b.position.set(o.x, F + 2.3 * (o.s || 1), o.z); });
    dirty = true;
  }
  function loop(t) {
    requestAnimationFrame(loop);
    if (!canvas.offsetParent) return;
    if (az !== goal) { const d = goal - az; az = Math.abs(d) < .03 ? goal : az + d * .22; aim(); }
    if (playing && t - last > 80) { // about 12 frames a second, on purpose
      last = t; clock++; dirty = true;
      itemsG.traverse(o => { if (o.userData.anim === 'spin') o.rotation.y -= .3; if (o.userData.anim === 'bob') o.position.y = o.userData.y + [0, .09, .18, .09][clock % 4]; });
    }
    if (!dirty) return; dirty = false;
    renderer.setClearColor('#1d5a18'); renderer.setRenderTarget(rt); renderer.render(scene, cam); renderer.setRenderTarget(null); renderer.render(post.scene, post.cam);
  }

  // d = {house, items (with art for songs), neighbours:[{id,name,out,roof}], sel, song: id of the song playing}
  function show(d) {
    data = d; const h = d.house, k = [h.out, h.roof, h.wall, h.pattern, h.floor].join();
    if (k !== key) { key = k; if (houseG) { scene.remove(houseG); free(houseG); } scene.add(houseG = openHouse(h)); }
    free(itemsG); itemsG.clear();
    d.items.forEach((o, i) => {
      if (o.hidden) return;
      const g = o.k === 'song' ? frame(o, o.song === d.song) : group(THINGS[o.k].make());
      g.userData.i = i; setItem(g, o); g.traverse(c => { if (c.userData.anim) c.userData.y = c.position.y; }); itemsG.add(g);
    });
    free(hoods); hoods.clear();
    d.neighbours.slice(0, LOTS.length).forEach((n, i) => { const [x, z, r] = LOTS[i], g = closedHouse(n); g.position.set(x, 0, z); g.rotation.y = r * Math.PI / 2; g.userData.id = n.id; g.userData.name = n.name; hoods.add(g); });
    mood(); aim();
  }

  // ---------- pointing at things ----------
  function aimRay(x, y) { const r = canvas.getBoundingClientRect(); ray.setFromCamera({ x: (x - r.left) / r.width * 2 - 1, y: 1 - (y - r.top) / r.height * 2 }, cam); return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; }
  const lim = (v, m) => Math.max(-m, Math.min(m, v)), snap = v => Math.round(v * 10) / 10;
  // where a thing would land under the pointer: {x,z} on the floor or {w,u,h} on a wall
  function spot(kind, x, y, grab) {
    if (!aimRay(x, y)) return null;
    const p = new T.Vector3();
    if (kind !== 'song' && !THINGS[kind].wall) { if (!ray.ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), -F), p)) return null; return { x: snap(lim(p.x + (grab?.x || 0), W / 2 - .5)), z: snap(lim(p.z + (grab?.z || 0), D / 2 - .5)) }; }
    let best = null, err = 1e9;
    WALLS.forEach((w, i) => {
      if (!seen(i)) return; const n = new T.Vector3(Math.sin(w.a), 0, Math.cos(w.a));
      if (!ray.ray.intersectPlane(new T.Plane(n, w.off), p)) return;
      const u = p.x * Math.cos(w.a) - p.z * Math.sin(w.a), h = p.y - F, cu = lim(u, w.L / 2 - .85), top = i % 2 ? H - .3 : H + PEAK * (1 - Math.abs(cu) / (w.L / 2)) - 1.1, ch = Math.max(.9, Math.min(Math.max(top, H - .9), h)), d = Math.hypot(u - cu, h - ch);
      if (d < err) { err = d; best = { w: i, u: snap(cu), h: snap(ch) }; }
    });
    return best;
  }
  function hit(x, y) {
    aimRay(x, y);
    const up = (o, k) => { while (o && o.userData[k] == null) o = o.parent; return o; };
    // look through rugs last so things standing on them win
    const f = ray.intersectObjects(itemsG.children.filter(c => c.visible), true).map(q => up(q.object, 'i')).filter(Boolean);
    const o = f.find(c => !THINGS[data.items[c.userData.i].k]?.flat) || f[0]; if (o) return { i: o.userData.i, o };
    const n = ray.intersectObjects(hoods.children, true)[0]; return n ? { id: up(n.object, 'id').userData.id, name: up(n.object, 'id').userData.name } : null;
  }
  function pointer() {
    let d = null;
    canvas.addEventListener('pointerdown', e => {
      if (e.button || d) return; canvas.setPointerCapture(e.pointerId);
      const h = hit(e.clientX, e.clientY); d = { h, x: e.clientX, y: e.clientY, at: null };
      if (h?.o) { const o = data.items[h.i], s = spot(o.k, e.clientX, e.clientY); d.grab = s && o.w == null ? { x: o.x - s.x, z: o.z - s.z } : null; }
    });
    canvas.addEventListener('pointermove', e => {
      if (!d) { const h = hit(e.clientX, e.clientY), o = h?.o && data.items[h.i]; canvas.style.cursor = h ? h.o ? 'grab' : 'pointer' : 'default'; canvas.title = o ? o.name || THINGS[o.k].n : h?.name || ''; return; }
      if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 5) return; d.moved = true;
      if (!d.h?.o) return; canvas.style.cursor = 'grabbing';
      const o = data.items[d.h.i], s = spot(o.k, e.clientX, e.clientY, d.grab); if (s) { d.at = s; setItem(d.h.o, { ...o, ...s }); if (d.h.i === data.sel) outlineSel(); dirty = true; }
    });
    const end = ok => { const q = d; d = null; if (!q) return; if (q.moved) { if (q.at && ok) cb.move(q.h.i, q.at); else show(data); } else if (ok) q.h?.id ? cb.visit(q.h.id) : cb.pick(q.h?.o ? q.h.i : -1); };
    canvas.addEventListener('pointerup', () => end(true)); canvas.addEventListener('pointercancel', () => end(false));
    canvas.addEventListener('wheel', e => { e.preventDefault(); zoom = Math.max(.6, Math.min(2.4, zoom * Math.exp(-e.deltaY * .0015))); aim(); }, { passive: false });
  }

  // small pictures of the models for buttons
  const shots = new Map();
  function shot(k, make, px, tilt = .5) {
    return memo(shots, k, () => {
      const s = new T.Scene(), o = make(); s.add(o); lightRig(s); o.updateMatrixWorld(true);
      const b = new T.Box3().setFromObject(o), c = b.getCenter(new T.Vector3()), r = b.getSize(new T.Vector3()).length() / 2 * .86, cm = new T.OrthographicCamera(-r, r, r, -r, .1, 100);
      cm.position.set(c.x + 20 * Math.cos(Math.PI / 4), c.y + 20 * tilt * 1.15, c.z + 20 * Math.sin(Math.PI / 4)); cm.lookAt(c);
      const t = new T.WebGLRenderTarget(px, px), buf = new Uint8Array(px * px * 4);
      renderer.setClearColor(0, 0); renderer.setRenderTarget(t); renderer.clear(); renderer.render(s, cm); renderer.readRenderTargetPixels(t, 0, 0, px, px, buf); renderer.setRenderTarget(null); t.dispose(); free(o);
      const cv = document.createElement('canvas'); cv.width = cv.height = px; const g = cv.getContext('2d'), im = g.createImageData(px, px);
      for (let y = 0; y < px; y++) im.data.set(buf.subarray((px - 1 - y) * px * 4, (px - y) * px * 4), y * px * 4);
      g.putImageData(im, 0, 0); return cv.toDataURL();
    });
  }
  return {
    THINGS, init, show, spot,
    thumb: k => shot(k, THINGS[k].make, 44),
    houseThumb: h => shot('house' + h.out + h.roof, () => closedHouse(h), 56),
    turn: d => { goal += d * Math.PI / 2; dirty = true; },
    setNight: v => { night = v; mood(); },
    setPlaying: v => { if (v !== playing) { playing = v; mood(); } },
    visibleWalls: () => [0, 1, 2, 3].filter(seen),
    // screen position of an item, used by tests
    where: i => { const o = itemsG.children.find(c => c.userData.i === i), p = new T.Box3().setFromObject(o).getCenter(new T.Vector3()).project(cam), r = canvas.getBoundingClientRect(); return { x: r.left + (p.x + 1) / 2 * r.width, y: r.top + (1 - p.y) / 2 * r.height }; }
  };
})();
