// 히어로 3D 장면: 도메인 모델(점 구름 구체)들이 선으로 연결되고, 그 위로 신호가 흐른다.
// 외부 라이브러리 없이 Canvas 2D + 원근 투영으로 그린다. 마우스로 드래그해서 돌릴 수 있다.

type V3 = [number, number, number];

const LIME = [212, 248, 140];

function fibonacciSphere(n: number, r: number, jitter: number): V3[] {
  const pts: V3[] = [];
  const g = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) {
    const y = 1 - (i / (n - 1)) * 2;
    const rad = Math.sqrt(1 - y * y);
    const t = g * i;
    const rr = r * (1 + (Math.random() - 0.5) * jitter);
    pts.push([Math.cos(t) * rad * rr, y * rr, Math.sin(t) * rad * rr]);
  }
  return pts;
}

export function mountHero(canvas: HTMLCanvasElement, labels: string[]) {
  const ctx = canvas.getContext('2d')!;
  let W = 0, H = 0, dpr = 1;

  // 노드 = 모델 카테고리. 큰 노드 하나(라우터) + 주변 노드들
  const count = Math.max(3, Math.min(labels.length, 6));
  const nodes = Array.from({ length: count }, (_, i) => {
    const a = (i / count) * Math.PI * 2;
    const r = i === 0 ? 0 : 210;
    const center: V3 = i === 0 ? [0, -10, 0] : [Math.cos(a) * r, Math.sin(a * 2) * 70, Math.sin(a) * r];
    const size = i === 0 ? 92 : 50 + (i % 3) * 8;
    return { center, size, label: labels[i] ?? '', pts: fibonacciSphere(i === 0 ? 900 : 420, size, 0.18) };
  });

  // 링크: 중앙 → 모두, 그리고 이웃끼리
  const links: [number, number][] = [];
  for (let i = 1; i < count; i++) {
    links.push([0, i]);
    links.push([i, i + 1 < count ? i + 1 : 1]);
  }
  // 링크마다 여러 가닥 + 흐르는 펄스
  const strands = links.flatMap(([a, b]) =>
    Array.from({ length: 5 }, (_, k) => ({ a, b, bend: (k - 2) * 14, pulse: Math.random(), speed: 0.0015 + Math.random() * 0.002 })),
  );

  let rotY = 0.4, rotX = -0.28, auto = true, dragging = false, lx = 0, ly = 0, vy = 0.0016;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function project(p: V3): [number, number, number] {
    const cy = Math.cos(rotY), sy = Math.sin(rotY), cx = Math.cos(rotX), sx = Math.sin(rotX);
    let x = p[0] * cy - p[2] * sy;
    let z = p[0] * sy + p[2] * cy;
    let y = p[1] * cx - z * sx;
    z = p[1] * sx + z * cx;
    const scale = Math.min(W, H) / 640;
    const f = 900 / (900 + z);
    return [W / 2 + x * f * scale, H / 2 + y * f * scale, z];
  }

  function bez(a: V3, b: V3, bend: number, t: number): V3 {
    const m: V3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + bend - 40, (a[2] + b[2]) / 2 + bend];
    const u = 1 - t;
    return [
      u * u * a[0] + 2 * u * t * m[0] + t * t * b[0],
      u * u * a[1] + 2 * u * t * m[1] + t * t * b[1],
      u * u * a[2] + 2 * u * t * m[2] + t * t * b[2],
    ];
  }

  function rgba(alpha: number) {
    return `rgba(${LIME[0]},${LIME[1]},${LIME[2]},${alpha})`;
  }

  function frame() {
    if (auto && !dragging) rotY += vy;
    ctx.clearRect(0, 0, W, H);

    // 1) 연결선
    ctx.lineWidth = 0.7;
    for (const s of strands) {
      const A = nodes[s.a].center, B = nodes[s.b].center;
      ctx.beginPath();
      for (let i = 0; i <= 24; i++) {
        const [x, y] = project(bez(A, B, s.bend, i / 24));
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.strokeStyle = rgba(0.16);
      ctx.stroke();
      if (auto) s.pulse = (s.pulse + s.speed) % 1;
      const [px, py] = project(bez(A, B, s.bend, s.pulse));
      ctx.fillStyle = rgba(0.95);
      ctx.beginPath();
      ctx.arc(px, py, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2) 점 구름 (깊이에 따라 밝기·크기)
    const t = performance.now() / 1000;
    for (const [ni, n] of nodes.entries()) {
      const breathe = 1 + Math.sin(t * 1.2 + ni) * 0.025;
      for (const p of n.pts) {
        const [x, y, z] = project([n.center[0] + p[0] * breathe, n.center[1] + p[1] * breathe, n.center[2] + p[2] * breathe]);
        const depth = Math.max(0, Math.min(1, (420 - z) / 840));
        ctx.fillStyle = rgba(0.12 + depth * 0.75);
        const r = 0.5 + depth * 1.1;
        ctx.fillRect(x - r / 2, y - r / 2, r, r);
      }
      // 라벨
      const [lx2, ly2] = project([n.center[0], n.center[1] - n.size - 22, n.center[2]]);
      ctx.font = '600 10.5px Pretendard Variable, sans-serif';
      ctx.fillStyle = ni === 0 ? rgba(0.95) : 'rgba(200,204,192,0.75)';
      ctx.textAlign = 'center';
      ctx.fillText(n.label, lx2, ly2);
    }
    requestAnimationFrame(frame);
  }

  canvas.addEventListener('pointerdown', (e) => { dragging = true; lx = e.clientX; ly = e.clientY; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    rotY += (e.clientX - lx) * 0.006;
    rotX = Math.max(-1.1, Math.min(1.1, rotX + (e.clientY - ly) * 0.004));
    lx = e.clientX; ly = e.clientY;
  });
  canvas.addEventListener('pointerup', () => (dragging = false));
  window.addEventListener('resize', resize);
  resize();
  requestAnimationFrame(frame);

  return {
    toggle() { auto = !auto; return auto; },
    reset() { rotY = 0.4; rotX = -0.28; },
  };
}
