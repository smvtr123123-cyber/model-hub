// 히어로 터미널 데모: "바로장착"이 실제로 하는 일(ollama pull → run)을 타이핑 애니메이션으로 보여준다.
// 아직 공개 전 모델들의 시연용 화면이다 (화면 하단에 DEMO 표시).

type Scene = { model: string; repo: string; gb: number; q: string; a: string };

const SCENES: Scene[] = [
  {
    model: 'ko-tax-4b',
    repo: 'hf.co/model-dock/ko-tax-4b-GGUF:Q4_K_M',
    gb: 2.5,
    q: '부가세 1기 확정신고 기한은 언제야?',
    a: '1기(1~6월) 확정신고·납부 기한은 7월 25일입니다.\n    근거: 부가가치세법 제49조 (확정신고와 납부)',
  },
  {
    model: 'ko-code-4b',
    repo: 'hf.co/model-dock/ko-code-4b-GGUF:Q4_K_M',
    gb: 2.5,
    q: 'MyBatis에서 IN 조건을 동적으로 만드는 법',
    a: '<foreach collection="ids" item="id"\n             open="(" separator="," close=")">#{id}</foreach>',
  },
  {
    model: 'ko-regulation-1.7b',
    repo: 'hf.co/model-dock/ko-regulation-1.7b-GGUF:Q4_K_M',
    gb: 1.1,
    q: '출장 일비가 뭐야?',
    a: '출장 중 현지 교통비·통신비 등에 쓰도록 하루 단위\n    정액으로 지급하는 여비입니다. 근거: 공무원 여비 규정',
  },
];

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const hex = () => Math.random().toString(16).slice(2, 8);

export function mountTerminal(el: HTMLElement, label: HTMLElement) {
  let paused = false;
  let lines: string[] = [];
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const wait = async (ms: number) => {
    await sleep(reduce ? 0 : ms);
    while (paused) await sleep(120);
  };
  const render = () => (el.innerHTML = lines.join('\n') + '<span class="tcursor"></span>');
  const push = async (html: string, ms = 260) => {
    lines.push(html);
    render();
    await wait(ms);
  };
  const type = async (prefix: string, text: string, speed = 34) => {
    lines.push(prefix);
    for (const ch of text) {
      lines[lines.length - 1] += esc(ch);
      render();
      await wait(speed + Math.random() * 45);
    }
  };
  const bar = async (gb: number) => {
    const i = lines.push('') - 1;
    const W = 22;
    const id = hex().slice(0, 6);
    for (let p = 0; p <= 100; p = Math.min(100, p + 2 + Math.floor(Math.random() * 5))) {
      const fill = Math.round((p / 100) * W);
      lines[i] =
        `<span class="t-dim">pulling ${id}…</span> ` +
        `<span class="t-acc">${'█'.repeat(fill)}</span><span class="t-dim">${'░'.repeat(W - fill)}</span> ` +
        `${String(p).padStart(3)}%  ${((gb * p) / 100).toFixed(1)}/${gb} GB`;
      render();
      if (p === 100) break;
      await wait(70);
    }
    await wait(250);
  };

  async function scene(s: Scene) {
    lines = [];
    label.textContent = s.model;
    await type('<span class="t-acc">PS C:\\&gt;</span> ', `ollama pull ${s.repo}`);
    await wait(350);
    await push('pulling manifest');
    await bar(s.gb);
    await push(`pulling ${hex()}… <span class="t-acc">${'█'.repeat(22)}</span> 100%  1.2 KB`, 180);
    await push('verifying sha256 digest', 380);
    await push('writing manifest', 260);
    await push('<span class="t-ok">success</span>  <span class="t-dim">← 바로장착 완료</span>', 700);
    await type('<span class="t-acc">PS C:\\&gt;</span> ', `ollama run ${s.model}`);
    await wait(500);
    await type('<span class="t-dim">&gt;&gt;&gt;</span> ', s.q, 45);
    await wait(500);
    await type('    ', s.a, 18);
    await wait(3200);
  }

  (async () => {
    for (let i = 0; ; i = (i + 1) % SCENES.length) await scene(SCENES[i]);
  })();

  return {
    toggle() {
      paused = !paused;
      return !paused;
    },
  };
}
