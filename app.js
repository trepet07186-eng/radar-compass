const HOST = ['raw', 'githubusercontent', 'com'].join('.');
const PATH = ['trepet07186-eng', 'radar-pfo-web', 'main', 'radar_state.json'].join('/');
const DATA_URL = 'https://' + HOST + '/' + PATH;

let uLat = null, uLon = null, targetAz = 0, heading = 0;
let smoothHeading = null;
let sensorActive = false;
let isTestMode = false;
let testTimer = null;

const SVG = {
  uav: '<svg viewBox="0 0 24 24"><path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z"/></svg>',
  missile: '<svg viewBox="0 0 24 24"><path d="M12 2C10.5 4.5 10 7.5 10 11v5l-3 3v2l5-1.5 5 1.5v-2l-3-3v-5c0-3.5-.5-6.5-2-9z"/></svg>',
  safe: '<svg viewBox="0 0 24 24"><path d="M12 2L4 5v6.09c0 5.05 3.41 9.76 8 10.91 4.59-1.15 8-5.86 8-10.91V5l-8-3zm-1.06 13.54L7.4 12l1.41-1.41 2.12 2.12 4.24-4.24 1.41 1.41-5.64 5.66z"/></svg>'
};

const iconEl = document.getElementById('icon');
iconEl.innerHTML = SVG.safe;

// Долгое нажатие (1 сек) на центральную иконку запускает 5-секундный тест
let pressTimer = null;
const startPress = (e) => {
  if (isTestMode) return;
  pressTimer = setTimeout(() => {
    isTestMode = true;
    syncAlerts();
    clearTimeout(testTimer);
    testTimer = setTimeout(() => {
      isTestMode = false;
      if (uLat !== null) {
        syncAlerts();
      } else {
        document.getElementById('banner').className = 'banner safe';
        document.getElementById('compass').className = 'compass safe';
        document.getElementById('title').textContent = 'ОЖИДАНИЕ ЗАПУСКА';
        document.getElementById('time').textContent = 'Нажмите кнопку ниже';
        document.getElementById('desc').textContent = 'Приложение определит вашу геопозицию и покажет направление до ближайшей фиксации';
        iconEl.innerHTML = SVG.safe;
        document.getElementById('vDir').textContent = '—';
        document.getElementById('vDist').textContent = '—';
        document.getElementById('vEta').textContent = '—';
      }
    }, 5000);
  }, 1000);
};
const cancelPress = () => clearTimeout(pressTimer);

iconEl.addEventListener('touchstart', startPress, { passive: true });
iconEl.addEventListener('touchend', cancelPress);
iconEl.addEventListener('touchcancel', cancelPress);
iconEl.addEventListener('mousedown', startPress);
iconEl.addEventListener('mouseup', cancelPress);
iconEl.addEventListener('mouseleave', cancelPress);

function calcGeo(lat1, lon1, lat2, lon2) {
  const R = 6371, rad = d => d * Math.PI / 180, deg = r => r * 180 / Math.PI;
  const dLat = rad(lat2 - lat1), dLon = rad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) ** 2;
  const dist = R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const y = Math.sin(dLon) * Math.cos(rad(lat2));
  const x = Math.cos(rad(lat1)) * Math.sin(rad(lat2)) - Math.sin(rad(lat1)) * Math.cos(rad(lat2)) * Math.cos(dLon);
  return { dist, brng: (deg(Math.atan2(y, x)) + 360) % 360 };
}

function dirName(d) {
  const dirs = ['С', 'СВ', 'В', 'ЮВ', 'Ю', 'ЮЗ', 'З', 'СЗ'];
  return dirs[Math.round(d / 45) % 8] + ' (' + Math.round(d) + '°)';
}

function renderCompass() {
  const ring = document.getElementById('ring');
  const arrow = document.getElementById('arrow');
  if (ring) ring.style.transform = `rotate(${-heading}deg)`;
  if (arrow) arrow.style.transform = `rotate(${(targetAz - heading + 360) % 360}deg)`;
}

function updateHeading(rawDeg) {
  const screenAngle = (screen.orientation && screen.orientation.angle) || window.orientation || 0;
  const target = (rawDeg + screenAngle + 360) % 360;

  if (smoothHeading === null) {
    smoothHeading = target;
  } else {
    let diff = ((target - smoothHeading + 540) % 360) - 180;
    smoothHeading = (smoothHeading + diff * 0.15 + 360) % 360;
  }
  heading = smoothHeading;
  renderCompass();
}

let userRegion = '';

async function detectRegion(lat, lon) {
  try {
    const h = ['nominatim', 'openstreetmap', 'org'].join('.');
    const r = await fetch(`https://${h}/reverse?format=json&lat=${lat}&lon=${lon}&zoom=5&accept-language=ru`);
    const j = await r.json();
    const st = (j.address && (j.address.state || j.address.region)) || '';
    userRegion = st.toLowerCase().replace(/республика|область|край|автономный округ/g, '').trim();
  } catch (e) {}
}

function cleanText(str) {
  const txt = document.createElement('textarea');
  txt.innerHTML = (str || '').replace(/<[^>]*>?/gm, '').trim();
  return txt.value;
}

async function syncAlerts() {
  try {
    const lat = uLat !== null ? uLat : 56.6344;
    const lon = uLon !== null ? uLon : 47.8998;

    if (!isTestMode && !userRegion && uLat !== null) {
      await detectRegion(uLat, uLon);
    }

    const res = await fetch(DATA_URL + '?t=' + Date.now());
    const data = await res.json();
    const active = (data.points || []).filter(p =>
      ['fresh', 'medium', 'missile'].includes(p.state) && p.missile_phase !== 'faded'
    );
    const banner = document.getElementById('banner'), comp = document.getElementById('compass');

    let matched = [];
    active.forEach(p => {
      const g = calcGeo(lat, lon, p.lat, p.lon);
      if (isTestMode) {
        matched.push({ p, g, inReg: true });
      } else {
        const inReg = userRegion && ((p.loc || '').toLowerCase().includes(userRegion) || (p.text || '').toLowerCase().includes(userRegion));
        if (inReg || g.dist <= 250) matched.push({ p, g, inReg });
      }
    });

    matched.sort((a, b) => (b.inReg - a.inReg) || (a.g.dist - b.g.dist));
    const near = matched[0] || null;

    if (!near) {
      banner.className = 'banner safe';
      comp.className = 'compass safe';
      document.getElementById('title').textContent = isTestMode ? '[ТЕСТ] В ИСТОЧНИКЕ НЕТ УГРОЗ' : 'В РЕГИОНЕ СПОКОЙНО';
      document.getElementById('time').textContent = 'Обновлено: ' + (data.updated_at || '');
      document.getElementById('desc').textContent = isTestMode
        ? 'В данный момент во всем файле данных нет ни одной активной фиксации.'
        : (userRegion ? `По вашему региону (${userRegion.toUpperCase()}) активных тревог нет.` : 'Активных угроз в вашем регионе не зафиксировано.');
      iconEl.innerHTML = SVG.safe;
      document.getElementById('vDir').textContent = '—';
      document.getElementById('vDist').textContent = '—';
      document.getElementById('vEta').textContent = '—';
      return;
    }

    const isM = near.p.state === 'missile' || near.p.is_missile_alert;
    const eta = Math.max(1, Math.round((near.g.dist / (isM ? 850 : 140)) * 60));
    targetAz = near.g.brng;

    banner.className = isM ? 'banner missile' : 'banner';
    comp.className = isM ? 'compass missile' : 'compass';
    const baseTitle = isM ? 'РАКЕТНАЯ ОПАСНОСТЬ!' : 'БЕСПИЛОТНАЯ ОПАСНОСТЬ!';
    document.getElementById('title').textContent = isTestMode ? `[ТЕСТ 5с] ${baseTitle}` : baseTitle;
    document.getElementById('time').textContent = 'Время фиксации: ' + near.p.ts;
    document.getElementById('desc').textContent = cleanText(near.p.text);
    iconEl.innerHTML = isM ? SVG.missile : SVG.uav;
    document.getElementById('vDir').textContent = dirName(near.g.brng);
    document.getElementById('vDist').textContent = Math.round(near.g.dist) + ' км';
    document.getElementById('vEta').textContent = '~' + eta + ' мин';
    renderCompass();
  } catch (e) {
    document.getElementById('title').textContent = 'ОШИБКА СЕТИ';
    document.getElementById('desc').textContent = 'Не удалось прочитать файл данных.';
  }
}

function onOrient(e) {
  if (sensorActive) return;
  if (typeof e.webkitCompassHeading === 'number') {
    updateHeading(e.webkitCompassHeading);
  } else if (e.type === 'deviceorientationabsolute' && typeof e.alpha === 'number') {
    updateHeading(360 - e.alpha);
  } else if (e.absolute === true && typeof e.alpha === 'number') {
    updateHeading(360 - e.alpha);
  }
}

document.getElementById('btn').addEventListener('click', async () => {
  if ('AbsoluteOrientationSensor' in window) {
    try {
      const sensor = new AbsoluteOrientationSensor({ frequency: 20, referenceFrame: 'device' });
      sensor.addEventListener('reading', () => {
        sensorActive = true;
        const [x, y, z, w] = sensor.quaternion;
        const yaw = Math.atan2(2 * (w * z + x * y), 1 - 2 * (y * y + z * z));
        const deg = (360 - (yaw * 180 / Math.PI)) % 360;
        updateHeading(deg);
      });
      sensor.start();
    } catch (e) {}
  }

  if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
    try {
      if (await DeviceOrientationEvent.requestPermission() === 'granted') {
        window.addEventListener('deviceorientation', onOrient);
      }
    } catch (e) {}
  } else {
    window.addEventListener('deviceorientationabsolute', onOrient, true);
    window.addEventListener('deviceorientation', onOrient, true);
  }

  if ('geolocation' in navigator) {
    navigator.geolocation.getCurrentPosition(pos => {
      uLat = pos.coords.latitude;
      uLon = pos.coords.longitude;
      document.getElementById('btn').textContent = 'Обновить сейчас';
      syncAlerts();
      if (!window._timer) window._timer = setInterval(syncAlerts, 60000);
    }, () => alert('Разрешите доступ к GPS в настройках браузера'), { enableHighAccuracy: true });
  }
});