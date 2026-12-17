// ==========================================
// 1. Constants & Dynamic Neighborhood State
// ==========================================
const DEFAULT_LOC = {
  name: '대전광역시 동구 가양동',
  country: 'KOREA',
  lat: 36.3485,
  lon: 127.4455,
};

let currentLoc = JSON.parse(localStorage.getItem('my_neighborhood') || 'null') || { ...DEFAULT_LOC };
const EARTH_RADIUS = 2.0;

let actualWeatherMode = 'clear';
let currentSimMode = 'auto';

// ==========================================
// 2. Three.js 3D Cinematic Earth Setup
// ==========================================
const globeContainer = document.getElementById('globe-container');
const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(
  45,
  window.innerWidth / window.innerHeight,
  0.1,
  1000
);
// Start far away in space for cinematic zoom-in
camera.position.set(0, 3.5, 9.5);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
globeContainer.appendChild(renderer.domElement);

const controls = new THREE.OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.05;
controls.enablePan = false;
controls.minDistance = 2.95;
controls.maxDistance = 10;
controls.rotateSpeed = 0.55;

// Lighting
const ambientLight = new THREE.AmbientLight(0x334155, 1.3);
scene.add(ambientLight);

const sunLight = new THREE.DirectionalLight(0xffffff, 2.2);
sunLight.position.set(6, 3.5, 5);
scene.add(sunLight);

const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.85);
rimLight.position.set(-5, -2, -4);
scene.add(rimLight);

// Starfield Background
function createStarfield() {
  const starGeo = new THREE.BufferGeometry();
  const starCount = 2600;
  const positions = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount * 3; i += 3) {
    const r = 40 + Math.random() * 60;
    const theta = 2 * Math.PI * Math.random();
    const phi = Math.acos(2 * Math.random() - 1);
    positions[i] = r * Math.sin(phi) * Math.cos(theta);
    positions[i + 1] = r * Math.sin(phi) * Math.sin(theta);
    positions[i + 2] = r * Math.cos(phi);
  }
  starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const starMat = new THREE.PointsMaterial({
    color: 0xe2e8f0,
    size: 0.14,
    transparent: true,
    opacity: 0.85,
  });
  return new THREE.Points(starGeo, starMat);
}
const stars = createStarfield();
scene.add(stars);

// Earth Textures (with Anisotropy for sharp close-up rendering)
const textureLoader = new THREE.TextureLoader();
const earthTexBase = 'https://raw.githubusercontent.com/mrdoob/three.js/r128/examples/textures/planets/';
const maxAniso = renderer.capabilities.getMaxAnisotropy();

const earthMapTex = textureLoader.load(earthTexBase + 'earth_atmos_2048.jpg');
earthMapTex.anisotropy = maxAniso;
const earthSpecTex = textureLoader.load(earthTexBase + 'earth_specular_2048.jpg');
earthSpecTex.anisotropy = maxAniso;
const cloudTex = textureLoader.load(earthTexBase + 'earth_clouds_1024.png');
cloudTex.anisotropy = maxAniso;

const earthGeo = new THREE.SphereGeometry(EARTH_RADIUS, 96, 96);
const earthMat = new THREE.MeshPhongMaterial({
  map: earthMapTex,
  specularMap: earthSpecTex,
  specular: new THREE.Color(0x334155),
  shininess: 18,
});
const earthMesh = new THREE.Mesh(earthGeo, earthMat);
scene.add(earthMesh);

// Cloud Layer
const cloudGeo = new THREE.SphereGeometry(EARTH_RADIUS * 1.018, 96, 96);
const cloudMat = new THREE.MeshPhongMaterial({
  map: cloudTex,
  transparent: true,
  opacity: 0.4,
  depthWrite: false,
});
const cloudMesh = new THREE.Mesh(cloudGeo, cloudMat);
scene.add(cloudMesh);

// Atmospheric Fresnel Glow Shader
const atmosGeo = new THREE.SphereGeometry(EARTH_RADIUS * 1.08, 64, 64);
const atmosMat = new THREE.ShaderMaterial({
  vertexShader: `
    varying vec3 vNormal;
    void main() {
      vNormal = normalize(normalMatrix * normal);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    varying vec3 vNormal;
    void main() {
      float intensity = pow(0.66 - dot(vNormal, vec3(0.0, 0.0, 1.0)), 3.2);
      gl_FragColor = vec4(0.22, 0.74, 0.98, 1.0) * intensity * 1.15;
    }
  `,
  blending: THREE.AdditiveBlending,
  side: THREE.BackSide,
  transparent: true,
  depthWrite: false,
});
const atmosMesh = new THREE.Mesh(atmosGeo, atmosMat);
scene.add(atmosMesh);

// Convert Lat/Lon to 3D Vector on Sphere
function latLonToVector3(lat, lon, radius) {
  const phi = (90 - lat) * (Math.PI / 180);
  const theta = (lon + 180) * (Math.PI / 180);
  const x = -(radius * Math.sin(phi) * Math.cos(theta));
  const z = radius * Math.sin(phi) * Math.sin(theta);
  const y = radius * Math.cos(phi);
  return new THREE.Vector3(x, y, z);
}

// ==========================================
// 3. Neighborhood 3D Target Beacon
// ==========================================
const beaconGroup = new THREE.Group();
earthMesh.add(beaconGroup);

function updateBeaconPosition(lat, lon) {
  const pos = latLonToVector3(lat, lon, EARTH_RADIUS);
  beaconGroup.position.copy(pos);
  beaconGroup.lookAt(pos.clone().multiplyScalar(2));
}

// Glowing Core Dot
const pinGeo = new THREE.SphereGeometry(0.025, 16, 16);
const pinMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
const pinMesh = new THREE.Mesh(pinGeo, pinMat);
beaconGroup.add(pinMesh);

// Vertical Sci-Fi Light Beam
const beamGeo = new THREE.CylinderGeometry(0.005, 0.016, 0.28, 16);
beamGeo.rotateX(Math.PI / 2);
beamGeo.translate(0, 0, 0.14);
const beamMat = new THREE.MeshBasicMaterial({
  color: 0x38bdf8,
  transparent: true,
  opacity: 0.75,
});
const beamMesh = new THREE.Mesh(beamGeo, beamMat);
beaconGroup.add(beamMesh);

// Expanding Radar Pulse Ring
const ringGeo = new THREE.RingGeometry(0.03, 0.045, 32);
const ringMat = new THREE.MeshBasicMaterial({
  color: 0x22d3ee,
  side: THREE.DoubleSide,
  transparent: true,
  opacity: 0.9,
});
const pulseRing = new THREE.Mesh(ringGeo, ringMat);
pulseRing.position.z = 0.005;
beaconGroup.add(pulseRing);

updateBeaconPosition(currentLoc.lat, currentLoc.lon);

// Cinematic Camera Fly-To Animation
let flyAnimation = null;

function flyToCoords(lat, lon, duration = 2000, distance = 3.45) {
  const targetDir = latLonToVector3(lat, lon, EARTH_RADIUS).normalize();
  const endPos = targetDir.multiplyScalar(distance);
  const startPos = camera.position.clone();
  const startTime = performance.now();

  flyAnimation = { startPos, endPos, startTime, duration };
}

document.getElementById('fly-to-btn').addEventListener('click', () => {
  flyToCoords(currentLoc.lat, currentLoc.lon, 1500, 3.45);
});

// Trigger initial movie-style zoom-in
setTimeout(() => flyToCoords(currentLoc.lat, currentLoc.lon, 2400, 3.45), 350);

// ==========================================
// 4. Open-Meteo Real-Time Weather Fetch
// ==========================================
const WMO_MAP = {
  0: { desc: '맑음', icon: '☀️', mode: 'clear' },
  1: { desc: '대체로 맑음', icon: '🌤️', mode: 'clear' },
  2: { desc: '구름 조금', icon: '⛅', mode: 'cloudy' },
  3: { desc: '흐림', icon: '☁️', mode: 'cloudy' },
  45: { desc: '안개', icon: '🌫️', mode: 'fog' },
  48: { desc: '짙은 안개', icon: '🌫️', mode: 'fog' },
  51: { desc: '가벼운 이슬비', icon: '🌦️', mode: 'rain' },
  53: { desc: '이슬비', icon: '🌦️', mode: 'rain' },
  55: { desc: '강한 이슬비', icon: '🌧️', mode: 'rain' },
  61: { desc: '약한 비', icon: '🌧️', mode: 'rain' },
  63: { desc: '비', icon: '🌧️', mode: 'rain' },
  65: { desc: '강한 비', icon: '🌧️', mode: 'rain' },
  71: { desc: '약한 눈', icon: '🌨️', mode: 'snow' },
  73: { desc: '눈', icon: '❄️', mode: 'snow' },
  75: { desc: '강한 눈', icon: '❄️', mode: 'snow' },
  77: { desc: '싸락눈', icon: '🌨️', mode: 'snow' },
  80: { desc: '소나기', icon: '🌦️', mode: 'rain' },
  81: { desc: '강한 소나기', icon: '🌧️', mode: 'rain' },
  82: { desc: '폭우', icon: '⛈️', mode: 'thunder' },
  85: { desc: '눈보라', icon: '❄️', mode: 'snow' },
  86: { desc: '강한 눈보라', icon: '❄️', mode: 'snow' },
  95: { desc: '뇌우', icon: '⛈️', mode: 'thunder' },
  96: { desc: '우박 동반 뇌우', icon: '⛈️', mode: 'thunder' },
  99: { desc: '강한 뇌우', icon: '⛈️', mode: 'thunder' },
};

function updateLocationHUD() {
  document.getElementById('location-title').textContent = currentLoc.name;
  document.getElementById('location-country').textContent = (currentLoc.country || 'EARTH').toUpperCase();
  const latStr = `${Math.abs(currentLoc.lat).toFixed(4)}° ${currentLoc.lat >= 0 ? 'N' : 'S'}`;
  const lonStr = `${Math.abs(currentLoc.lon).toFixed(4)}° ${currentLoc.lon >= 0 ? 'E' : 'W'}`;
  document.getElementById('location-coords').textContent = `${latStr}, ${lonStr}`;
}
updateLocationHUD();

async function fetchWeather() {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${currentLoc.lat}&longitude=${currentLoc.lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m&hourly=temperature_2m,weather_code&timezone=auto&forecast_days=1`;

  try {
    const res = await fetch(url);
    const data = await res.json();
    const cur = data.current;

    const wmo = WMO_MAP[cur.weather_code] || { desc: '알 수 없음', icon: '🌡️', mode: 'clear' };
    actualWeatherMode = wmo.mode;

    document.getElementById('weather-icon').textContent = wmo.icon;
    document.getElementById('current-temp').textContent = `${Math.round(cur.temperature_2m)}°`;
    document.getElementById('weather-desc').textContent = wmo.desc;
    document.getElementById('apparent-temp').textContent = `${Math.round(cur.apparent_temperature)}°C`;
    document.getElementById('humidity').textContent = `${cur.relative_humidity_2m}%`;
    document.getElementById('wind-speed').textContent = `${cur.wind_speed_10m} m/s`;
    document.getElementById('precipitation').textContent = `${cur.precipitation} mm`;

    const now = new Date();
    document.getElementById('update-time').textContent =
      `LIVE ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    // Populate next 6 hours
    const currentHour = now.getHours();
    const hourlyContainer = document.getElementById('hourly-forecast');
    hourlyContainer.innerHTML = '';

    for (let i = 1; i <= 6; i++) {
      const idx = currentHour + i;
      if (idx >= data.hourly.time.length) break;
      const hTemp = Math.round(data.hourly.temperature_2m[idx]);
      const hCode = data.hourly.weather_code[idx];
      const hWmo = WMO_MAP[hCode] || { icon: '🌡️' };
      const hourLabel = `${String(idx % 24).padStart(2, '0')}시`;

      const box = document.createElement('div');
      box.className = 'hour-box';
      box.innerHTML = `
        <span class="hour-time">${hourLabel}</span>
        <span>${hWmo.icon}</span>
        <span class="hour-temp">${hTemp}°</span>
      `;
      hourlyContainer.appendChild(box);
    }

    if (currentSimMode === 'auto') {
      setVFXMode(actualWeatherMode);
    }
  } catch (err) {
    console.error('날씨 데이터 로드 실패:', err);
    document.getElementById('weather-desc').textContent = '오프라인 모드';
  }
}

fetchWeather();
setInterval(fetchWeather, 10 * 60 * 1000); // Refresh every 10 min

// ==========================================
// 4B. Global Typhoons & Severe Storms (NASA EONET)
// ==========================================
const stormMarkersGroup = new THREE.Group();
earthMesh.add(stormMarkersGroup);

async function fetchGlobalStorms() {
  const stormListEl = document.getElementById('storm-list');
  try {
    const res = await fetch('https://eonet.gsfc.nasa.gov/api/v3/events?category=severeStorms&status=open&limit=10');
    const data = await res.json();
    const events = data.events || [];

    // Clear old markers
    while (stormMarkersGroup.children.length > 0) {
      stormMarkersGroup.remove(stormMarkersGroup.children[0]);
    }

    if (events.length === 0) {
      stormListEl.innerHTML = '<div class="sim-hint">현재 활성화된 태풍/폭풍 특보가 없습니다.</div>';
      return;
    }

    stormListEl.innerHTML = '';
    events.forEach((ev) => {
      const geo = ev.geometry && ev.geometry[ev.geometry.length - 1];
      if (!geo || !geo.coordinates) return;
      const [lon, lat] = geo.coordinates;

      // Add 3D red/orange storm marker on globe
      const pos = latLonToVector3(lat, lon, EARTH_RADIUS * 1.006);
      const markerGeo = new THREE.RingGeometry(0.028, 0.048, 24);
      const markerMat = new THREE.MeshBasicMaterial({
        color: 0xf87171,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
      });
      const marker = new THREE.Mesh(markerGeo, markerMat);
      marker.position.copy(pos);
      marker.lookAt(pos.clone().multiplyScalar(2));
      stormMarkersGroup.add(marker);

      // Add to HUD list
      const item = document.createElement('div');
      item.className = 'storm-item';
      item.innerHTML = `
        <span class="storm-name" title="${ev.title}">🌀 ${ev.title}</span>
        <span class="storm-badge">이동</span>
      `;
      item.addEventListener('click', () => {
        flyToCoords(lat, lon, 1600, 3.6);
      });
      stormListEl.appendChild(item);
    });
  } catch (err) {
    console.error('전세계 기상 특보 로드 실패:', err);
    stormListEl.innerHTML = '<div class="sim-hint">기상 특보를 불러올 수 없습니다.</div>';
  }
}
fetchGlobalStorms();

// ==========================================
// 4C. Neighborhood Search Modal (Open-Meteo Geocoding)
// ==========================================
const locModal = document.getElementById('loc-modal');
const searchInput = document.getElementById('loc-search-input');
const searchResultsEl = document.getElementById('loc-search-results');

document.getElementById('change-loc-btn').addEventListener('click', () => {
  locModal.classList.remove('hidden');
  searchInput.focus();
});

document.getElementById('close-modal-btn').addEventListener('click', () => {
  locModal.classList.add('hidden');
});

async function searchNeighborhood() {
  const q = searchInput.value.trim();
  if (!q) return;
  searchResultsEl.innerHTML = '<div class="sim-hint">검색 중...</div>';

  try {
    const res = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6&language=ko&format=json`
    );
    const data = await res.json();
    const results = data.results || [];

    if (results.length === 0) {
      searchResultsEl.innerHTML = '<div class="sim-hint">검색 결과가 없습니다. 다른 지역명으로 시도해보세요.</div>';
      return;
    }

    searchResultsEl.innerHTML = '';
    results.forEach((place) => {
      const fullName = [place.admin1, place.admin2, place.name].filter(Boolean).join(' ');
      const item = document.createElement('div');
      item.className = 'search-result-item';
      item.innerHTML = `
        <div>
          <div style="font-weight:600; font-size:0.9rem;">${fullName}</div>
          <div style="font-size:0.75rem; color:#94a3b8;">${place.country || ''} (${place.latitude.toFixed(2)}, ${place.longitude.toFixed(2)})</div>
        </div>
        <span style="color:#38bdf8; font-size:0.8rem;">선택</span>
      `;
      item.addEventListener('click', () => {
        currentLoc = {
          name: fullName,
          country: place.country || 'EARTH',
          lat: place.latitude,
          lon: place.longitude,
        };
        localStorage.setItem('my_neighborhood', JSON.stringify(currentLoc));
        updateLocationHUD();
        updateBeaconPosition(currentLoc.lat, currentLoc.lon);
        flyToCoords(currentLoc.lat, currentLoc.lon, 1800, 3.45);
        fetchWeather();
        locModal.classList.add('hidden');
      });
      searchResultsEl.appendChild(item);
    });
  } catch (err) {
    console.error('지역 검색 실패:', err);
    searchResultsEl.innerHTML = '<div class="sim-hint">검색 중 오류가 발생했습니다.</div>';
  }
}

document.getElementById('loc-search-btn').addEventListener('click', searchNeighborhood);
searchInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') searchNeighborhood();
});

// ==========================================
// 5. Full-Screen Weather VFX Canvas Simulator
// ==========================================
const vfxCanvas = document.getElementById('weather-vfx-canvas');
const ctx = vfxCanvas.getContext('2d');
const lightningEl = document.getElementById('lightning-overlay');

function resizeVFX() {
  vfxCanvas.width = window.innerWidth;
  vfxCanvas.height = window.innerHeight;
}
resizeVFX();

let activeVFX = 'clear';
let particles = [];
let nextLightningTime = 0;

function initParticles(mode) {
  particles = [];
  const w = vfxCanvas.width;
  const h = vfxCanvas.height;

  if (mode === 'rain' || mode === 'thunder') {
    const count = mode === 'thunder' ? 280 : 170;
    for (let i = 0; i < count; i++) {
      particles.push({
        x: Math.random() * w,
        y: Math.random() * h,
        len: 14 + Math.random() * 18,
        speed: 14 + Math.random() * 10,
        opacity: 0.25 + Math.random() * 0.45,
      });
    }
  } else if (mode === 'snow') {
    for (let i = 0; i < 140; i++) {
      particles.push({
        x: Math.random() * w,
        y: Math.random() * h,
        r: 1.5 + Math.random() * 3.5,
        speed: 1.0 + Math.random() * 2.0,
        drift: Math.random() * Math.PI * 2,
        opacity: 0.4 + Math.random() * 0.5,
      });
    }
  } else if (mode === 'clear') {
    for (let i = 0; i < 35; i++) {
      particles.push({
        x: Math.random() * w,
        y: Math.random() * h,
        r: 1.5 + Math.random() * 3,
        vx: (Math.random() - 0.5) * 0.4,
        vy: -0.2 - Math.random() * 0.4,
        opacity: 0.15 + Math.random() * 0.35,
      });
    }
  } else if (mode === 'cloudy' || mode === 'fog') {
    const count = mode === 'fog' ? 18 : 10;
    for (let i = 0; i < count; i++) {
      particles.push({
        x: Math.random() * w,
        y: Math.random() * h,
        r: 140 + Math.random() * 220,
        vx: 0.3 + Math.random() * 0.5,
        opacity: mode === 'fog' ? 0.08 + Math.random() * 0.07 : 0.04 + Math.random() * 0.05,
      });
    }
  }
}

function setVFXMode(mode) {
  activeVFX = mode;
  initParticles(mode);
  if (mode === 'thunder') {
    nextLightningTime = performance.now() + 1500;
  }
}

// Simulation Buttons
document.querySelectorAll('.sim-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.sim-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    currentSimMode = btn.dataset.sim;
    if (currentSimMode === 'auto') {
      setVFXMode(actualWeatherMode);
    } else {
      setVFXMode(currentSimMode);
    }
  });
});

function drawWeatherVFX(now) {
  const w = vfxCanvas.width;
  const h = vfxCanvas.height;
  ctx.clearRect(0, 0, w, h);

  if (activeVFX === 'rain' || activeVFX === 'thunder') {
    ctx.strokeStyle = 'rgba(148, 210, 255, 0.55)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    for (const p of particles) {
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - 3, p.y + p.len);
      p.x -= 2.2;
      p.y += p.speed;
      if (p.y > h) {
        p.y = -p.len;
        p.x = Math.random() * (w + 100);
      }
    }
    ctx.stroke();

    if (activeVFX === 'thunder' && now > nextLightningTime) {
      lightningEl.classList.add('flash');
      setTimeout(() => lightningEl.classList.remove('flash'), 110);
      setTimeout(() => {
        lightningEl.classList.add('flash');
        setTimeout(() => lightningEl.classList.remove('flash'), 70);
      }, 160);
      nextLightningTime = now + 3000 + Math.random() * 5000;
    }
  } else if (activeVFX === 'snow') {
    for (const p of particles) {
      ctx.fillStyle = `rgba(240, 248, 255, ${p.opacity})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      p.drift += 0.02;
      p.x += Math.sin(p.drift) * 0.8;
      p.y += p.speed;
      if (p.y > h) {
        p.y = -10;
        p.x = Math.random() * w;
      }
    }
  } else if (activeVFX === 'clear') {
    // Subtle warm sun glow in top-right
    const grad = ctx.createRadialGradient(w * 0.85, h * 0.12, 10, w * 0.85, h * 0.12, w * 0.45);
    grad.addColorStop(0, 'rgba(253, 224, 71, 0.14)');
    grad.addColorStop(1, 'rgba(253, 224, 71, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    for (const p of particles) {
      ctx.fillStyle = `rgba(253, 230, 138, ${p.opacity})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      p.x += p.vx;
      p.y += p.vy;
      if (p.y < -10) {
        p.y = h + 10;
        p.x = Math.random() * w;
      }
    }
  } else if (activeVFX === 'cloudy' || activeVFX === 'fog') {
    for (const p of particles) {
      const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r);
      grad.addColorStop(0, `rgba(203, 213, 225, ${p.opacity})`);
      grad.addColorStop(1, 'rgba(203, 213, 225, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      p.x += p.vx;
      if (p.x - p.r > w) p.x = -p.r;
    }
  }
}

// ==========================================
// 6. Main Animation Loop & Resize
// ==========================================
function animate(now) {
  requestAnimationFrame(animate);

  // Rotate clouds & stars subtly
  cloudMesh.rotation.y += 0.00025;
  stars.rotation.y += 0.00008;

  // Pulse Gayang-dong beacon ring
  const pulseScale = 1 + ((now * 0.0015) % 2.2);
  pulseRing.scale.set(pulseScale, pulseScale, 1);
  ringMat.opacity = Math.max(0, 1 - (pulseScale - 1) / 2.2);

  // Handle Fly-To camera animation
  if (flyAnimation) {
    const elapsed = now - flyAnimation.startTime;
    const t = Math.min(1, elapsed / flyAnimation.duration);
    // Ease out cubic
    const ease = 1 - Math.pow(1 - t, 3);
    camera.position.lerpVectors(flyAnimation.startPos, flyAnimation.endPos, ease);
    camera.lookAt(0, 0, 0);
    if (t >= 1) flyAnimation = null;
  }

  controls.update();
  renderer.render(scene, camera);
  drawWeatherVFX(now);
}

requestAnimationFrame(animate);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  resizeVFX();
  initParticles(activeVFX);
});
