import * as T from 'three';
import { colors, glow, landscape, port, release, ship } from './models';
import { type Point, type Entity, type World, type Pilot, byId } from './types';
const v = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const pos = (p: Point) => v(p.x, p.z || 0, p.y);
const sphere = (r: number) => new T.SphereGeometry(r, 72, 48);
const loader = new T.TextureLoader();
function texture(name: string) {
  const map = loader.load('/art/' + name + '.jpg');
  map.colorSpace = T.SRGBColorSpace;
  return map;
}
const sea = texture('astra'),
  stone = texture('lumen'),
  sky = texture('veil');
const palette = ['#ffffff', '#fcaa88', '#97e0ff', '#95ffd6', '#dda5fe', '#ffc983'];
function globe(r: number, variant: number, moon = false) {
  const body = new T.Group();
  const map = moon ? stone : sea;
  const globe = new T.Mesh(
    sphere(r),
    new T.MeshPhongMaterial({
      map,
      bumpMap: map,
      bumpScale: moon ? 0.3 : 0.085,
      color: moon ? '#e4d7cd' : palette[variant % palette.length],
      shininess: 8,
      specular: moon ? 0x111111 : 0x224557,
    }),
  );
  body.add(globe);
  if (moon) return body;
  const haze = new T.Mesh(
    sphere(r * 1.004),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `varying vec3 n;varying vec3 view;
   void main(){vec4 p=modelViewMatrix*vec4(position,1.); n=normalize(normalMatrix*normal); view=-p.xyz;gl_Position=projectionMatrix*p;}`,
      fragmentShader: `varying vec3 n; varying vec3 view;
   void main(){float k=1.-max(dot(normalize(n),normalize(view)),0.);
    float sun=clamp(.68 + dot(normalize(n),vec3(-.42,.46,.2)),.15,1.);
    gl_FragColor=vec4((vec3(.10,.54,1.)*pow(k,2.4)*1.3+vec3(.66,.95,1.)*pow(k,7.))*sun,1.);}`,
    }),
  );
  body.add(haze);
  for (let i = 1; i <= 5; i++) {
    const shell = new T.Mesh(
      sphere(r * (1.004 + 0.002 * i * i)),
      new T.MeshBasicMaterial({
        side: T.BackSide,
        color: '#269fff',
        blending: T.AdditiveBlending,
        transparent: true,
        opacity: 0.57 / (i * i),
        depthWrite: false,
      }),
    );
    body.add(shell);
  }
  if (variant % 3 === 1) {
    for (let i = 0; i < 13; i++) {
      const inner = r * (1.185 + i * 0.047);
      const ring = new T.Mesh(
        new T.RingGeometry(inner, inner + r * 0.044, 128),
        new T.MeshBasicMaterial({
          color: i % 3 ? '#ad9977' : '#dacfae',
          opacity: i === 6 ? 0.07 : 0.25 + ((i * 7) % 5) * 0.1,
          side: T.DoubleSide,
          transparent: true,
          depthWrite: false,
        }),
      );
      ring.rotation.set(-1.3, 0.2, 0.14);
      body.add(ring);
    }
  }
  return body;
}
function rocks(count: number, spread: number) {
  const geo = new T.IcosahedronGeometry(0.88, 1);
  const attr = geo.attributes.position;
  for (let i = 0; i < attr.count; i++) {
    const a = v().fromBufferAttribute(attr, i);
    a.multiplyScalar(1 + Math.sin(a.x * 7 + a.z * 7) * 0.14 + Math.cos(a.y * 9 - a.z * 4) * 0.145);
    attr.setXYZ(i, a.x, a.y * 0.83, a.z * 0.87);
  }
  geo.computeVertexNormals();
  const group = new T.InstancedMesh(
    geo,
    new T.MeshStandardMaterial({ color: '#73665c', map: stone, flatShading: true }),
    count,
  );
  const temp = new T.Object3D();
  for (let i = 0; i < count; i++) {
    const a = i * 5.323;
    const l = i === 0 ? 0 : 1.7 + Math.abs(Math.sin(i * 7.9)) * spread;
    temp.position.set(Math.sin(a) * l, Math.sin(i * 15.71) * l * 0.3, Math.cos(a) * l);
    temp.rotation.set(a, i, i * 0.048);
    temp.scale.setScalar(i === 0 ? 1.34 : 0.03 + 0.48 * Math.cos(i * 7.29) ** 8);
    temp.updateMatrix();
    group.setMatrixAt(i, temp.matrix);
  }
  return group;
}

type Actor = { mesh: T.Object3D; data: Entity; goal: T.Vector3; label: HTMLButtonElement };
type Mode = 'Chase' | 'Tactical' | 'Cockpit';
export class Space {
  renderer: T.WebGLRenderer;
  scene = new T.Scene();
  camera = new T.PerspectiveCamera(55, 1, 0.035, 1300);
  menu = new T.Group();
  sector = new T.Group();
  craft = new T.Group();
  actors = new Map<string, Actor>();
  private surface?: T.Group;
  private surfaceKey = '';
  private lastCode = '';
  private craftKey = '';
  private transform = new T.Quaternion();
  private destination = v();
  private velocity = v();
  private lastUpdate = 0;
  private flight = v();
  private initial = true;
  private clock = new T.Clock();
  private dust: T.Points;
  private explosionUntil = 0;
  private sparkles = new Map<T.Object3D, number>();
  private startPlanet = globe(16, 0);
  private skyDome = new T.Mesh(
    sphere(800),
    new T.MeshBasicMaterial({ side: T.BackSide, map: sky, depthWrite: false }),
  );
  private sun = new T.Group();
  private chart?: T.Group;
  private chartHits: T.Mesh[] = [];
  private planetView = false;
  private landing = 0;
  private drillUntil = 0;
  private freighter?: T.Group;
  private path?: T.Line;
  private lastRoute = '';
  tilt = 0;
  private light = new T.DirectionalLight(0xfff6e4, 3.35);
  mode: Mode = 'Chase';
  quality = localStorage.getItem('vm-quality') || (matchMedia('(pointer:coarse)').matches ? 'Eco' : 'High');
  yaw = 0.54;
  pitch = 0;
  roll = 0;
  zoom = 1;
  turn = 0;
  throttle = 0;
  mapFocus = '';
  onSelect = (code: string) => {};
  onMap = (code: string) => {};
  get mapping() {
    return !!this.chart;
  }
  constructor() {
    this.renderer = new T.WebGLRenderer({
      canvas: byId('view'),
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    const scene = this.scene;
    this.light.position.set(-7, 6, 3);
    const rim = new T.DirectionalLight('#70caff', 2.5);
    rim.position.set(1, -0.7, -3);
    scene.add(
      this.skyDome,
      this.light,
      rim,
      new T.HemisphereLight('#cde6ff', '#364469', 1.1),
      this.menu,
      this.sector,
      this.sun,
    );
    const stars = [],
      tints = [];
    for (let i = 0; i < 11000; i++) {
      const pt = v().randomDirection().multiplyScalar(630);
      stars.push(...pt.toArray());
      const b = Math.random() ** 4;
      tints.push(0.07 + b * 0.74, 0.12 + b * 0.78, 0.2 + b * 0.8);
    }
    const starGeo = new T.BufferGeometry();
    starGeo.setAttribute('position', new T.Float32BufferAttribute(stars, 3));
    starGeo.setAttribute('color', new T.Float32BufferAttribute(tints, 3));
    const starfield = new T.Points(
      starGeo,
      new T.PointsMaterial({
        size: 1.4,
        sizeAttenuation: false,
        vertexColors: true,
        transparent: true,
        opacity: 0.88,
        depthWrite: false,
      }),
    );
    this.skyDome.add(starfield);
    for (let i = 0; i < 65; i++) {
      const pt = v().randomDirection().multiplyScalar(580);
      glow(this.skyDome, pt.x, pt.y, pt.z, 6 + Math.random() * 11, '#daefff');
    }
    const dustGeo = new T.BufferGeometry();
    const points = Array.from({ length: 300 * 3 }, () => Math.random() * 34 - 17);
    dustGeo.setAttribute('position', new T.Float32BufferAttribute(points, 3));
    this.dust = new T.Points(
      dustGeo,
      new T.PointsMaterial({ size: 0.023, color: '#c4eaff', transparent: true, opacity: 0.65 }),
    );
    this.sector.add(this.dust);
    glow(this.sun, 0, 0, 0, 100, '#ffac60');
    glow(this.sun, 0, 0, 0, 32, '#ffeaba');
    this.sun.add(new T.Mesh(sphere(1.65), new T.MeshBasicMaterial({ color: 0xffffee })));
    this.menu.add(this.startPlanet);
    const moon = globe(1.08, 0, true);
    moon.position.set(-2.2, 4, -18);
    this.menu.add(moon);
    const belt = rocks(145, 12);
    belt.position.set(8, -5, -7);
    belt.rotation.z = 0.32;
    this.menu.add(belt);
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }
  resize() {
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(
      this.quality === 'Eco' ? Math.min(devicePixelRatio, 1) : Math.min(devicePixelRatio, 1.8),
    );
    this.renderer.setSize(innerWidth, innerHeight, false);
  }
  showShip(code: string, paint?: string, modules = 0) {
    const key = [code, paint, modules].join('/');
    if (key === this.craftKey) return;
    this.craftKey = key;
    release(this.craft);
    this.craft = ship(code, paint, modules);
    this.scene.add(this.craft);
  }
  sync(world: World, p: Pilot) {
    this.menu.visible = false;
    const changing = this.lastCode !== world.sectorCode;
    if (changing) {
      for (const a of this.actors.values()) {
        release(a.mesh);
        a.label.remove();
      }
      this.actors.clear();
      this.initial = true;
      this.lastCode = world.sectorCode;
      this.skyDome.rotation.y = world.dangerLevel * 0.67;
      this.lastRoute = '';
      if (this.freighter) release(this.freighter);
      if (this.path) {
        release(this.path);
        this.path = undefined;
      }
      this.freighter = ship('HAULER', '#fcaa26');
      this.freighter.scale.setScalar(0.16);
      this.sector.add(this.freighter);
    }
    const next = pos(p.position);
    if (this.initial || next.distanceTo(this.destination) > 6) {
      this.flight.copy(next);
      this.initial = false;
    }
    if (!this.destination.equals(next) || !this.velocity.equals(pos(p.velocity)))
      this.lastUpdate = performance.now();
    this.destination.copy(next);
    this.velocity.copy(pos(p.velocity));
    this.showShip(p.activeShip.shipCode, p.paint || colors[p.faction], p.modules.length);
    const entities: Entity[] = [
      ...world.nodes,
      ...world.hostiles.map((x) => ({ ...x, type: 'hostile' })),
      ...world.players.map((x) => ({ ...x, type: 'pilot' })),
    ];
    if (p.escort?.alive)
      entities.push({
        ...p.escort,
        z: p.escort.z ?? p.position.z,
        name: 'Convoy',
        code: 'ESCORT',
        type: 'escort',
      });
    for (const e of world.activeEvents)
      if (e.signalX != null && e.signalY != null)
        entities.push({
          code: 'SOS' + e.eventId,
          name: 'Distress signal',
          type: 'signal',
          x: e.signalX,
          y: e.signalY,
          z: 0,
        });
    for (const [code, a] of this.actors)
      if (!entities.some((e) => e.code === code)) {
        release(a.mesh);
        a.label.remove();
        this.actors.delete(code);
      }
    for (const data of entities) {
      const goal = pos(data);
      const old = this.actors.get(data.code);
      if (old && old.data.paint === data.paint && old.data.shipCode === data.shipCode) {
        old.data = data;
        old.goal.copy(goal);
        continue;
      }
      if (old) {
        release(old.mesh);
        old.label.remove();
      }
      let mesh: T.Object3D;
      switch (data.type) {
        case 'planet':
          mesh = globe(5.6, Number(world.sectorCode[2]) + Number(world.sectorCode[4]) * 2);
          break;
        case 'moon':
          mesh = globe(2.54, 0, true);
          break;
        case 'station':
        case 'relay':
          mesh = port(data.type === 'relay');
          mesh.scale.setScalar(2);
          break;
        case 'asteroid':
          mesh = rocks(59, 4);
          break;
        case 'signal':
          mesh = new T.Group();
          glow(mesh, 0, 0, 0, 3, '#ffbd48');
          break;
        default:
          mesh = ship(
            data.shipCode || (data.type === 'escort' ? 'HAULER' : 'INTERCEPTOR'),
            data.paint || colors[data.faction || ''] || '#fe6938',
            0,
            data.type === 'hostile',
          );
          mesh.scale.setScalar(0.23);
      }
      mesh.position.copy(goal);
      this.sector.add(mesh);
      const label = document.createElement('button');
      label.className = 'marker ' + data.type;
      label.textContent = data.name;
      label.onclick = () => this.onSelect(data.code);
      byId('markers').append(label);
      this.actors.set(data.code, { data, mesh, goal, label });
    }
    const surface = p.navigation.docked && p.navigation.dockedNodeType === 'planet';
    const key = surface
      ? p.locationNode + ':' + (this.actors.get(p.locationNode)?.data.ownership?.colonyLevel || 0)
      : '';
    if (key !== this.surfaceKey) {
      if (this.surface) release(this.surface);
      this.surfaceKey = key;
      if (surface) {
        this.surface = landscape(this.actors.get(p.locationNode)?.data.ownership?.colonyLevel || 0);
        this.scene.add(this.surface);
      }
      if (surface !== this.planetView) {
        this.landing = this.clock.elapsedTime;
        this.planetView = surface;
        byId('entry').animate([{ opacity: 0 }, { opacity: 0.94, offset: 0.32 }, { opacity: 0 }], {
          duration: 1450,
        });
      }
    }
    const goal = p.navigation.autopilotNodeCode || '';
    if (goal !== this.lastRoute) {
      if (this.path) release(this.path);
      const dest = this.actors.get(goal);
      if (dest) {
        this.path = new T.Line(
          new T.BufferGeometry().setFromPoints([next, dest.goal]),
          new T.LineDashedMaterial({ color: '#4bcaff', dashSize: 0.41, gapSize: 0.48 }),
        );
        this.path.computeLineDistances();
        this.sector.add(this.path);
      }
      this.lastRoute = goal;
    }
  }
  toggleMap(world: World) {
    if (this.chart) {
      release(this.chart);
      this.chart = undefined;
      this.chartHits = [];
      return;
    }
    const chart = (this.chart = new T.Group());
    this.mapFocus = world.sectorCode;
    this.scene.add(chart);
    for (const s of world.sectors) {
      const [, x, y] = s.code.split('-').map(Number);
      const point = new T.Mesh(
        new T.SphereGeometry(0.105, 12, 8),
        new T.MeshBasicMaterial({ color: s.pvpEnabled ? '#ff7954' : '#99cbe5' }),
      );
      point.position.set(x - 4.5, Math.sin(x * 0.6 + y * 0.8) * 0.25, y - 4.5);
      point.name = s.code;
      point.userData.base = s.pvpEnabled ? '#ff7954' : '#99cbe5';
      chart.add(point);
      this.chartHits.push(point);
      glow(
        chart,
        point.position.x,
        point.position.y,
        point.position.z,
        1,
        s.pvpEnabled ? '#ff6130' : '#1dcdff',
      );
    }
    const grid = new T.GridHelper(10, 10, 0x25516e, 0x25516e);
    grid.position.y = -0.35;
    chart.add(grid);
  }
  pick(x: number, y: number) {
    const ray = new T.Raycaster();
    ray.setFromCamera(new T.Vector2((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), this.camera);
    if (this.chart) {
      ray.params.Points.threshold = 0.4;
      const nearest = this.chartHits.find((hit) => ray.ray.distanceToPoint(hit.getWorldPosition(v())) < 0.38);
      if (nearest) this.onMap(nearest.name);
    } else if (!this.planetView) {
      const map = new Map([...this.actors.values()].map((a) => [a.mesh, a.data.code]));
      const hit = ray.intersectObjects([...map.keys()], true)[0];
      if (!hit) return;
      let obj: T.Object3D | null = hit.object;
      while (obj && !map.has(obj)) obj = obj.parent;
      if (obj) this.onSelect(map.get(obj)!);
    }
  }
  beam(from: Point, to: Point, color: string, hit: boolean, duration = 0.34) {
    if (this.planetView) this.drillUntil = this.clock.elapsedTime + duration;
    const a = this.planetView ? v(0, 1.1, 0) : pos(from);
    const b = this.planetView ? v(3.95, 0.65, -2) : pos(to);
    if (b.distanceTo(a) < 1) b.add(v(1.6, -1, -1));
    const path = new T.LineCurve3(a, b);
    const beam = new T.Mesh(
      new T.TubeGeometry(path, 1, 0.028, 6),
      new T.MeshBasicMaterial({ color, transparent: true, blending: T.AdditiveBlending }),
    );
    if (hit) glow(beam, b.x, b.y, b.z, 3.6, color);
    this.scene.add(beam);
    this.sparkles.set(beam, this.clock.elapsedTime + duration);
  }
  impact(dead = false) {
    const flash = glow(
      this.scene,
      this.craft.position.x,
      this.craft.position.y,
      this.craft.position.z + 1,
      dead ? 12 : 4,
      dead ? '#ff8536' : '#45bcff',
    );
    this.sparkles.set(flash, this.clock.elapsedTime + (dead ? 1 : 0.36));
    if (dead) this.explosionUntil = this.clock.elapsedTime + 1;
  }
  cycle() {
    this.mode = this.mode === 'Chase' ? 'Tactical' : this.mode === 'Tactical' ? 'Cockpit' : 'Chase';
    this.zoom = 1;
  }
  aim(pt: Point, p: Pilot) {
    const d = pos(pt).sub(pos(p.position));
    if (d.length() < 0.01) return;
    this.yaw = Math.atan2(-d.x, -d.z);
    this.pitch = Math.atan2(d.y, Math.hypot(d.x, d.z));
  }
  orientation() {
    return this.transform.setFromEuler(new T.Euler(this.pitch, this.yaw, this.roll, 'YXZ'));
  }
  draw(p: Pilot | undefined, selected: string) {
    const dt = Math.min(0.08, this.clock.getDelta()),
      time = this.clock.elapsedTime;
    const camera = this.camera,
      small = innerWidth < 760;
    this.craft.visible = true;
    this.sector.visible = !!p && !this.planetView && !this.chart;
    if (this.surface) this.surface.visible = this.planetView && !this.chart;
    this.scene.fog = null;
    this.sun.visible = !this.chart;
    const menu = !p;
    if (menu) {
      camera.position.set(0, 0, 11);
      camera.rotation.set(0, 0, 0);
      camera.fov = 46;
      this.skyDome.rotation.y = 0.32;
      this.startPlanet.position.set(camera.aspect * 7.6, 11, -30);
      this.startPlanet.rotation.y = 0.2 + time * 0.009;
      this.craft.position.set(
        small ? 0 : camera.aspect * 1.78,
        small ? 3.03 : 0.06 + Math.sin(time * 0.62) * 0.08,
        0,
      );
      this.craft.rotation.set(
        0.28 + Math.sin(time * 0.3) * 0.055,
        1.98 + Math.sin(time * 0.25) * 0.33,
        -0.25,
        'ZXY',
      );
      this.craft.scale.setScalar(
        small ? Math.min(0.69, camera.aspect * 1.05) : Math.min(1.2, camera.aspect * 0.68),
      );
      this.sun.position.set(6.9, 6.2, -25);
    } else if (this.chart) {
      this.craft.visible = false;
      this.chart.rotation.y = this.tilt;
      for (const m of this.chartHits) {
        const focus = m.name === this.mapFocus,
          here = m.name === p.sectorCode;
        m.scale.setScalar(focus ? 1.95 : here ? 1.6 : 1);
        (m.material as T.MeshBasicMaterial).color.set(here ? '#58ffd2' : focus ? '#fff9a2' : m.userData.base);
      }
      const factor = Math.max(1, 1.16 / camera.aspect);
      camera.position.set(0, 11 * factor, 7 * factor);
      camera.lookAt(0, 0, 0);
      camera.fov = 57;
    } else if (this.planetView) {
      this.scene.fog = new T.FogExp2(0x7589aa, 0.029);
      const drill = this.surface?.getObjectByName('drill');
      if (drill) {
        drill.visible = time < this.drillUntil;
        for (const [i, o] of drill.children.entries()) {
          const t = (time * 1.65 + i * 0.09) % 1;
          o.position.set(Math.sin(i * 4) * t, Math.sin(t * 3.14) * 1.6, Math.cos(i * 4) * t);
        }
      }
      const height = Math.max(0, 1 - (time - this.landing) / 2.3) ** 2;
      this.craft.position.set(0, 1.17 + height * 8 + 0.06 * Math.cos(time), 0);
      this.craft.scale.setScalar(0.55);
      this.craft.rotation.set(0, -0.32, 0);
      camera.fov = 48;
      camera.position.set(4, 3.2 + height * 6, small ? 10 : 6.7);
      camera.lookAt(0, 1.25 + height * 6, 0);
      this.sun.position.set(-88, 44, -135);
    } else {
      const smooth = 1 - Math.exp(-dt * 13);
      this.flight.lerp(
        this.destination
          .clone()
          .addScaledVector(this.velocity, Math.min(0.26, (performance.now() - this.lastUpdate) / 1000)),
        smooth,
      );
      const ship = this.craft;
      ship.position.copy(this.flight);
      ship.scale.setScalar(0.31);
      ship.quaternion.slerp(this.orientation(), smooth);
      ship.rotateZ(this.turn * 0.018);
      const cockpit = this.mode === 'Cockpit',
        tactical = this.mode === 'Tactical';
      ship.visible = !cockpit && !p.isRespawning && this.explosionUntil < time;
      camera.fov = cockpit ? 72 : tactical ? 56 : 58;
      if (tactical) {
        camera.position.copy(this.flight).add(v(0, 34, 17).multiplyScalar(this.zoom));
        camera.lookAt(this.flight);
      } else {
        const offset = cockpit
          ? v(0, 0.19, -0.28)
          : v(0, small ? 1.36 : 1.08, small ? 5.5 : 3.55).multiplyScalar(this.zoom);
        camera.position.copy(this.flight).add(offset.applyQuaternion(this.orientation()));
        camera.quaternion.copy(this.transform);
        if (!cockpit) camera.rotateX(-0.133);
      }
      this.sun.position.copy(this.flight).add(v(-38, 35, -178));
      const dust = this.dust.geometry.attributes.position;
      for (let i = 0; i < dust.count; i++) {
        const d = v().fromBufferAttribute(dust, i);
        for (const axis of ['x', 'y', 'z'] as const)
          d[axis] += 34 * Math.round((this.flight[axis] - d[axis]) / 34);
        dust.setXYZ(i, d.x, d.y, d.z);
      }
      dust.needsUpdate = true;
      this.dust.frustumCulled = false;
      if (this.freighter) {
        const t = time * 0.059;
        this.freighter.position.set(50 + 13 * Math.sin(t), 2, 50 - 13 * Math.cos(t));
        this.freighter.rotation.y = -Math.PI / 2 - t;
      }
    }
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    this.skyDome.position.copy(camera.position);
    for (const o of this.craft.children)
      if (o instanceof T.Sprite) {
        const thrust = menu ? 0.35 : Math.min(1, Math.abs(this.throttle) + (p?.velocity.speed || 0) * 0.45);
        o.material.opacity = o.name === 'trail' ? thrust * 0.86 : 0.65 + thrust * 0.35;
        if (o.name === 'trail') o.position.z = 2.9 + thrust * 0.94 + Math.sin(time * 21) * 0.07;
      }
    const busy: T.Vector3[] = [];
    for (const [id, a] of this.actors) {
      const target = selected === id;
      const { mesh, label, data, goal } = a;
      if (!this.sector.visible) {
        label.hidden = true;
        continue;
      }
      const drift = goal.clone().sub(mesh.position);
      if (drift.length() > 0.028) mesh.rotation.y = Math.atan2(-drift.x, -drift.z);
      mesh.position.lerp(goal, 1 - Math.exp(-dt * 7));
      if (data.type === 'planet' || data.type === 'moon') mesh.rotation.y += 0.024 * dt;
      if (data.type === 'station' || data.type === 'relay') mesh.rotation.y += 0.134 * dt;
      const range = this.flight.distanceTo(goal);
      // Hide very near bodies to leave the docking corridor unobstructed.
      const radius =
        data.type === 'planet'
          ? 5.7
          : data.type === 'moon'
            ? 2.54
            : data.type === 'station' || data.type === 'relay'
              ? 2.3
              : 1.14;
      mesh.visible = range > radius * 0.85 && camera.position.distanceTo(mesh.position) > radius;
      const ndc = mesh.position.clone().project(camera);
      const px = (ndc.x * innerWidth) / 2,
        py = (ndc.y * innerHeight) / 2;
      label.hidden =
        range < 1 ||
        ndc.z > 1 ||
        ndc.z < -1 ||
        Math.abs(ndc.x) > 0.91 ||
        Math.abs(ndc.y) > 0.72 ||
        (!target && busy.some((b) => Math.abs(b.x - px) < 120 && Math.abs(b.y - py) < 32));
      if (label.hidden) continue;
      busy.push(v(px, py));
      label.classList.toggle('lock', target);
      label.style.transform = 'translate(-50%,-50%) translate(' + px + 'px,' + -py + 'px)';
    }
    for (const [obj, end] of this.sparkles)
      if (end < time) {
        release(obj);
        this.sparkles.delete(obj);
      }
    this.renderer.render(this.scene, this.camera);
  }
}
