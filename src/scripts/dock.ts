// "바로장착" 동작 원리
// ─────────────────────────────────────────────────────────────
// 이 사이트(브라우저)가 사용자의 PC에서 돌고 있는 Ollama(http://localhost:11434)에 직접 요청을 보낸다.
//   1) GET  /api/tags  → Ollama가 켜져 있는지, 어떤 모델이 이미 설치됐는지 확인
//   2) POST /api/pull  → 모델 다운로드. 응답이 한 줄씩 진행 상황(JSON)으로 흘러나오므로 그걸로 % 바를 그린다.
// 모델 파일은 우리 서버를 거치지 않고 Ollama가 Ollama 레지스트리/Hugging Face에서 직접 받는다.
//
// 전제 조건
//  - Ollama가 실행 중이어야 함
//  - 배포된 사이트(https://xxx.netlify.app)에서 쓰려면 Ollama의 OLLAMA_ORIGINS에 사이트 주소를 넣어야 함
//    (localhost 개발 서버는 Ollama 기본 허용 목록이라 설정 없이 동작)
//  - 크롬은 공개 사이트가 localhost에 접근할 때 "로컬 네트워크 접근 허용" 팝업을 띄울 수 있음 → 허용

export const OLLAMA = 'http://localhost:11434';
let installed: Set<string> | null = null;

export const norm = (m: string) => (m.includes(':') ? m : `${m}:latest`).toLowerCase();

export async function detect(): Promise<Set<string> | null> {
  try {
    const r = await fetch(`${OLLAMA}/api/tags`, { signal: AbortSignal.timeout(2500) });
    if (!r.ok) throw new Error(String(r.status));
    const data = await r.json();
    return new Set((data.models ?? []).map((m: { name: string }) => norm(m.name)));
  } catch {
    return null;
  }
}

function fmtBytes(n: number) {
  if (!n) return '0 B';
  const u = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(Math.floor(Math.log(n) / Math.log(1024)), 3);
  return `${(n / 1024 ** i).toFixed(i >= 2 ? 1 : 0)} ${u[i]}`;
}

const STATUS_KO: Record<string, string> = {
  'pulling manifest': '모델 정보 확인 중',
  'verifying sha256 digest': '파일 무결성 검사 중',
  'writing manifest': '등록 중',
  'removing any unused layers': '정리 중',
  'removing unused layers': '정리 중',
  success: '장착 완료',
};

function paintPill() {
  const pill = document.getElementById('ollama-pill');
  if (!pill) return;
  const label = pill.querySelector('span')!;
  if (installed) {
    pill.classList.add('on');
    label.textContent = `Ollama 연결됨 · ${installed.size}개 설치`;
  } else {
    pill.classList.remove('on');
    label.textContent = 'Ollama 미연결';
  }
  // 이미 설치된 모델 카드에 표시
  document.querySelectorAll<HTMLElement>('[data-model-pull]').forEach((el) => {
    const pull = el.dataset.modelPull!;
    el.classList.toggle('is-installed', !!installed?.has(norm(pull)));
  });
}

function setMsg(dock: HTMLElement, html: string, kind: '' | 'err' | 'ok' = '') {
  const msg = dock.querySelector<HTMLElement>('.dock-msg')!;
  msg.className = `dock-msg ${kind}`;
  msg.innerHTML = html;
  msg.hidden = !html;
}

async function pull(dock: HTMLElement) {
  const model = dock.dataset.pull!;
  const btn = dock.querySelector<HTMLButtonElement>('.dock-btn')!;
  const box = dock.querySelector<HTMLElement>('.dock-progress')!;
  const bar = box.querySelector<HTMLElement>('.dock-bar i')!;
  const st = box.querySelector<HTMLElement>('.st')!;
  const pct = box.querySelector<HTMLElement>('.pct')!;

  installed = await detect();
  paintPill();
  if (!installed) {
    setMsg(
      dock,
      `Ollama가 감지되지 않았어요. Ollama를 실행한 뒤 다시 누르거나, 터미널에서 <code>ollama pull ${model}</code> 을 실행하세요. <a class="accent" href="/#dock">설정 방법 →</a>`,
      'err',
    );
    return;
  }

  const ctrl = new AbortController();
  dock.querySelector<HTMLButtonElement>('.dock-cancel')!.onclick = () => ctrl.abort();
  btn.disabled = true;
  box.hidden = false;
  setMsg(dock, '');
  bar.style.width = '0%';
  st.textContent = '연결 중';
  pct.textContent = '0%';

  // 모델은 여러 파일(레이어)로 나뉘어 있다 → 레이어별 total/completed를 합쳐서 전체 %를 계산
  const layers = new Map<string, { total: number; completed: number }>();
  try {
    // Content-Type을 지정하지 않으면(text/plain) CORS 사전요청 없이 바로 보낼 수 있다. Ollama는 본문을 JSON으로 읽는다.
    const res = await fetch(`${OLLAMA}/api/pull`, {
      method: 'POST',
      body: JSON.stringify({ model, stream: true }),
      signal: ctrl.signal,
    });
    if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = '';
    let done = false;
    while (!done) {
      const chunk = await reader.read();
      if (chunk.done) break;
      buf += dec.decode(chunk.value, { stream: true });
      const lines = buf.split('\n');
      buf = lines.pop() ?? '';
      for (const line of lines) {
        if (!line.trim()) continue;
        const ev = JSON.parse(line);
        if (ev.error) throw new Error(ev.error);
        if (ev.digest && ev.total) layers.set(ev.digest, { total: ev.total, completed: ev.completed ?? 0 });
        const total = [...layers.values()].reduce((s, l) => s + l.total, 0);
        const comp = [...layers.values()].reduce((s, l) => s + l.completed, 0);
        const p = total ? Math.floor((comp / total) * 100) : 0;
        const status: string = ev.status ?? '';
        if (status.startsWith('pulling ') && ev.digest) {
          st.textContent = `다운로드 중 · ${fmtBytes(comp)} / ${fmtBytes(total)}`;
        } else {
          st.textContent = STATUS_KO[status] ?? status;
        }
        bar.style.width = `${status === 'success' ? 100 : p}%`;
        pct.textContent = `${status === 'success' ? 100 : p}%`;
        if (status === 'success') done = true;
      }
    }
    setMsg(dock, `장착 완료! 터미널에서 <code>ollama run ${model}</code> 로 바로 대화할 수 있어요.`, 'ok');
    installed = await detect();
    paintPill();
    document.dispatchEvent(new Event('dock:changed')); // 바로 대화의 모델 목록도 새로 고친다
  } catch (e) {
    const err = e as Error;
    setMsg(dock, err.name === 'AbortError' ? '취소했어요. 다시 누르면 받던 곳부터 이어받습니다.' : `실패: ${err.message}`, 'err');
  } finally {
    btn.disabled = false;
    setTimeout(() => (box.hidden = true), 1500);
  }
}

// 데이터셋 파일은 Ollama 대상이 아니므로 브라우저로 직접 받는다 (Hugging Face는 CORS를 허용함).
async function downloadFile(el: HTMLElement) {
  const url = el.dataset.download!;
  const name = url.split('/').pop()!;
  const dock = el.closest<HTMLElement>('.dock')!;
  const box = dock.querySelector<HTMLElement>('.dock-progress')!;
  const bar = box.querySelector<HTMLElement>('.dock-bar i')!;
  const st = box.querySelector<HTMLElement>('.st')!;
  const pct = box.querySelector<HTMLElement>('.pct')!;
  box.hidden = false;
  try {
    const res = await fetch(url);
    if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
    const total = Number(res.headers.get('content-length')) || 0;
    const reader = res.body.getReader();
    const parts: Uint8Array[] = [];
    let got = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value);
      got += value.length;
      const p = total ? Math.floor((got / total) * 100) : 0;
      bar.style.width = `${p}%`;
      pct.textContent = total ? `${p}%` : '';
      st.textContent = `데이터셋 받는 중 · ${fmtBytes(got)}${total ? ' / ' + fmtBytes(total) : ''}`;
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(parts as BlobPart[]));
    a.download = name;
    a.click();
    setMsg(dock, `${name} 저장 완료`, 'ok');
  } catch (e) {
    setMsg(dock, `실패: ${(e as Error).message}`, 'err');
  } finally {
    setTimeout(() => (box.hidden = true), 1500);
  }
}

document.addEventListener('click', (e) => {
  const t = e.target as HTMLElement;
  const dockBtn = t.closest<HTMLElement>('.dock-btn');
  if (dockBtn) {
    e.preventDefault();
    pull(dockBtn.closest<HTMLElement>('.dock')!);
    return;
  }
  const dl = t.closest<HTMLElement>('[data-download]');
  if (dl) {
    e.preventDefault();
    downloadFile(dl);
    return;
  }
  const copy = t.closest<HTMLElement>('[data-copy]');
  if (copy) {
    navigator.clipboard.writeText(copy.dataset.copy!);
    const old = copy.textContent;
    copy.textContent = '복사됨';
    setTimeout(() => (copy.textContent = old), 1200);
  }
});

detect().then((s) => {
  installed = s;
  paintPill();
});
