export default async function handler(req, res) {
  const host = ['raw', 'githubusercontent', 'com'].join('.');
  const path = ['trepet07186-eng', 'radar-pfo-web', 'main', 'radar_state.json'].join('/');
  let title = 'МОНИТОРИНГ ОБСТАНОВКИ';
  let sub = 'Нажмите, чтобы определить азимут и подлётное время';
  let color = '#10b981';

  try {
    const r = await fetch('https://' + host + '/' + path + '?t=' + Date.now());
    const data = await r.json();
    const active = (data.points || []).filter(p => ['fresh', 'medium', 'missile'].includes(p.state));
    if (active.length > 0) {
      const top = active[0];
      const isM = top.state === 'missile' || top.is_missile_alert;
      title = isM ? 'РАКЕТНАЯ ОПАСНОСТЬ!' : 'БЕСПИЛОТНАЯ ОПАСНОСТЬ!';
      sub = (top.loc || '').toUpperCase() + ' • ' + (top.ts || '');
      color = isM ? '#ef4444' : '#f59e0b';
    } else {
      title = 'АКТИВНЫХ УГРОЗ НЕТ';
      sub = 'Обновлено: ' + (data.updated_at || '');
    }
  } catch (e) {}

  const svg = `<svg width="800" height="420" xmlns="http://w3.org">
    <rect width="800" height="420" fill="#0f172a"/>
    <rect x="24" y="24" width="752" height="372" rx="24" fill="#1e293b" stroke="${color}" stroke-width="6"/>
    <text x="400" y="150" font-family="sans-serif" font-size="42" font-weight="bold" fill="${color}" text-anchor="middle">${title}</text>
    <text x="400" y="220" font-family="sans-serif" font-size="26" fill="#f8fafc" text-anchor="middle">${sub}</text>
    <text x="400" y="320" font-family="sans-serif" font-size="22" fill="#94a3b8" text-anchor="middle">Открыть компас направления угрозы →</text>
  </svg>`;

  res.setHeader('Content-Type', 'image/svg+xml');
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.status(200).send(svg);
}