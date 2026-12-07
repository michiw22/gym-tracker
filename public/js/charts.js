import { escapeHtml, formatDateShort, formatNumber, pluralizePl } from './state.js';

/**
 * Renderuje interaktywny wykres liniowy SVG (np. szacowane 1RM).
 */
export function renderLineChart(container, { points, valueKey, unit, accentColor, label }) {
  if (!points || points.length === 0) {
    container.innerHTML = `<p class="muted small">Brak ukończonych sesji do wyrysowania wykresu.</p>`;
    return;
  }

  const width = 620;
  const height = 220;
  const padLeft = 48;
  const padRight = 18;
  const padTop = 18;
  const padBottom = 32;
  const innerW = width - padLeft - padRight;
  const innerH = height - padTop - padBottom;

  const values = points.map((p) => Number(p[valueKey]) || 0);
  const rawMin = Math.min(...values);
  const rawMax = Math.max(...values);
  const span = rawMax - rawMin;
  const minVal = span === 0 ? Math.max(0, rawMin - Math.max(5, rawMin * 0.15)) : Math.max(0, rawMin - span * 0.15);
  const maxVal = span === 0 ? rawMax + Math.max(5, rawMax * 0.15) : rawMax + span * 0.15;
  const range = maxVal - minVal || 1;

  const coords = points.map((pt, i) => {
    const x =
      points.length === 1 ? padLeft + innerW / 2 : padLeft + (i / (points.length - 1)) * innerW;
    const y = padTop + innerH - ((Number(pt[valueKey]) - minVal) / range) * innerH;
    return { x, y, pt, i };
  });

  const gridLines = 4;
  const yTicks = Array.from({ length: gridLines + 1 }, (_, idx) => {
    const ratio = idx / gridLines;
    const val = maxVal - ratio * range;
    const y = padTop + ratio * innerH;
    return { val, y };
  });

  const linePath = coords.map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ');
  const areaPath =
    coords.length > 1
      ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(padTop + innerH).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padTop + innerH).toFixed(1)} Z`
      : '';

  const gradId = `grad-${Math.random().toString(36).slice(2, 8)}`;
  const xLabelStep = Math.max(1, Math.ceil(points.length / 5));

  let activeIndex = points.length - 1;

  container.innerHTML = `
    <div class="chart-wrap">
      <svg class="chart-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeHtml(label)}">
        <defs>
          <linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="${accentColor}" stop-opacity="0.28" />
            <stop offset="100%" stop-color="${accentColor}" stop-opacity="0.01" />
          </linearGradient>
        </defs>

        ${yTicks
          .map(
            (t) => `
          <line x1="${padLeft}" y1="${t.y.toFixed(1)}" x2="${width - padRight}" y2="${t.y.toFixed(1)}" stroke="currentColor" stroke-opacity="0.08" stroke-dasharray="3 4" />
          <text x="${padLeft - 8}" y="${(t.y + 4).toFixed(1)}" text-anchor="end" fill="currentColor" fill-opacity="0.52" font-size="11" class="mono">${formatNumber(t.val)}</text>
        `,
          )
          .join('')}

        ${areaPath ? `<path d="${areaPath}" fill="url(#${gradId})" />` : ''}
        ${
          coords.length > 1
            ? `<path d="${linePath}" fill="none" stroke="${accentColor}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" />`
            : ''
        }

        ${coords
          .map((c) => {
            const showLabel = c.i === 0 || c.i === points.length - 1 || c.i % xLabelStep === 0;
            return `
            ${
              showLabel
                ? `<text x="${c.x.toFixed(1)}" y="${height - 8}" text-anchor="middle" fill="currentColor" fill-opacity="0.52" font-size="10.5" class="mono">${formatDateShort(c.pt.date).slice(0, 5)}</text>`
                : ''
            }
            <circle
              cx="${c.x.toFixed(1)}"
              cy="${c.y.toFixed(1)}"
              r="${c.i === activeIndex ? 5.5 : 4}"
              fill="${accentColor}"
              stroke="var(--bg-surface)"
              stroke-width="2"
              data-point-index="${c.i}"
              style="cursor: pointer;"
            />
            <circle
              cx="${c.x.toFixed(1)}"
              cy="${c.y.toFixed(1)}"
              r="14"
              fill="transparent"
              data-point-index="${c.i}"
              style="cursor: pointer;"
            />
          `;
          })
          .join('')}
      </svg>
      <div class="chart-tooltip" data-tooltip></div>
    </div>
  `;

  const tooltipEl = container.querySelector('[data-tooltip]');

  function updateActive(idx) {
    activeIndex = idx;
    const pt = points[idx];
    const topStr = pt.topSet ? `${formatNumber(pt.topSet.weightKg)} kg × ${pt.topSet.reps}` : '—';
    tooltipEl.innerHTML = `
      <span>${formatDateShort(pt.date)} · ${escapeHtml(pt.workoutName)}</span>
      <span class="mono"><strong>${formatNumber(pt[valueKey])} ${unit}</strong> <span class="muted">(${topStr})</span></span>
    `;
    container.querySelectorAll('circle[r="5.5"], circle[r="4"]').forEach((dot) => {
      const isSelected = Number(dot.dataset.pointIndex) === idx;
      dot.setAttribute('r', isSelected ? '6' : '4');
    });
  }

  updateActive(activeIndex);

  container.addEventListener('pointerover', (e) => {
    const idx = e.target.dataset?.pointIndex;
    if (idx !== undefined) updateActive(Number(idx));
  });
  container.addEventListener('click', (e) => {
    const idx = e.target.dataset?.pointIndex;
    if (idx !== undefined) updateActive(Number(idx));
  });
}

/**
 * Renderuje interaktywny wykres słupkowy SVG (np. objętość treningowa w kg).
 */
export function renderBarChart(container, { points, valueKey, unit, accentColor, label }) {
  if (!points || points.length === 0) {
    container.innerHTML = `<p class="muted small">Brak ukończonych sesji do wyrysowania wykresu.</p>`;
    return;
  }

  const width = 620;
  const height = 210;
  const padLeft = 52;
  const padRight = 14;
  const padTop = 16;
  const padBottom = 32;
  const innerW = width - padLeft - padRight;
  const innerH = height - padTop - padBottom;

  const values = points.map((p) => Number(p[valueKey]) || 0);
  const maxVal = Math.max(...values, 10) * 1.12;

  const slotW = innerW / points.length;
  const barW = Math.min(36, Math.max(8, slotW * 0.58));
  const xLabelStep = Math.max(1, Math.ceil(points.length / 5));

  const yTicks = [0, 0.33, 0.66, 1].map((r) => ({
    val: Math.round(maxVal * (1 - r)),
    y: padTop + r * innerH,
  }));

  let activeIndex = points.length - 1;

  container.innerHTML = `
    <div class="chart-wrap">
      <svg class="chart-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeHtml(label)}">
        ${yTicks
          .map(
            (t) => `
          <line x1="${padLeft}" y1="${t.y.toFixed(1)}" x2="${width - padRight}" y2="${t.y.toFixed(1)}" stroke="currentColor" stroke-opacity="0.08" stroke-dasharray="3 4" />
          <text x="${padLeft - 8}" y="${(t.y + 4).toFixed(1)}" text-anchor="end" fill="currentColor" fill-opacity="0.52" font-size="10.5" class="mono">${t.val.toLocaleString('pl-PL')}</text>
        `,
          )
          .join('')}

        ${points
          .map((pt, i) => {
            const val = Number(pt[valueKey]) || 0;
            const h = Math.max(3, (val / maxVal) * innerH);
            const x = padLeft + i * slotW + (slotW - barW) / 2;
            const y = padTop + innerH - h;
            const showLabel = i === 0 || i === points.length - 1 || i % xLabelStep === 0;
            return `
            <rect
              x="${x.toFixed(1)}"
              y="${y.toFixed(1)}"
              width="${barW.toFixed(1)}"
              height="${h.toFixed(1)}"
              rx="4"
              fill="${accentColor}"
              fill-opacity="${i === activeIndex ? '1' : '0.68'}"
              data-bar-index="${i}"
              style="cursor: pointer; transition: fill-opacity 120ms ease;"
            />
            ${
              showLabel
                ? `<text x="${(x + barW / 2).toFixed(1)}" y="${height - 8}" text-anchor="middle" fill="currentColor" fill-opacity="0.52" font-size="10.5" class="mono">${formatDateShort(pt.date).slice(0, 5)}</text>`
                : ''
            }
          `;
          })
          .join('')}
      </svg>
      <div class="chart-tooltip" data-tooltip></div>
    </div>
  `;

  const tooltipEl = container.querySelector('[data-tooltip]');

  function updateActive(idx) {
    activeIndex = idx;
    const pt = points[idx];
    tooltipEl.innerHTML = `
      <span>${formatDateShort(pt.date)} · ${pluralizePl(pt.completedSets, 'seria', 'serie', 'serii')}</span>
      <span class="mono"><strong>${Math.round(pt[valueKey]).toLocaleString('pl-PL')} ${unit}</strong></span>
    `;
    container.querySelectorAll('rect[data-bar-index]').forEach((rect) => {
      const isSelected = Number(rect.dataset.barIndex) === idx;
      rect.setAttribute('fill-opacity', isSelected ? '1' : '0.65');
    });
  }

  updateActive(activeIndex);

  container.addEventListener('pointerover', (e) => {
    const idx = e.target.dataset?.barIndex;
    if (idx !== undefined) updateActive(Number(idx));
  });
  container.addEventListener('click', (e) => {
    const idx = e.target.dataset?.barIndex;
    if (idx !== undefined) updateActive(Number(idx));
  });
}
