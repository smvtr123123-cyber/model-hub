// "바로 대화" 동작 원리
// ─────────────────────────────────────────────────────────────
//   1) 고른 모델에 [대화 + 도구 목록]을 보낸다. 답은 한 줄씩 JSON 으로 흘러나온다.
//      원본 모델은 /api/chat, 파인튜닝 모델은 학습 때 형식 그대로 /api/generate (qwen-prompt.ts 참고).
//   2) 모델이 "이 도구를 이 인자로 불러 달라"고 하면 브라우저가 계산하고, 결과를 대화에 붙여 다시 보낸다.
//   3) 도구 호출 없이 글로 답하면 그것이 최종 답이다.
// 모델이 쓴 글은 textContent 로만 넣는다. HTML 로 넣으면 답 속의 태그가 실행될 수 있다.
import regulation from '../data/regulation-tools.json';
import { OLLAMA, detect, norm } from './dock';
import { qwenPrompt, splitCalls, type Call, type Message } from './qwen-prompt';
import { travelExpense } from './travel';
import { FORM, conclude, judge, parse, type Trial } from './trial-check';
import { requestForm } from './request-form';

const MAX_STEPS = 5;
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const box = $('chat-box');
const modelEl = $<HTMLSelectElement>('chat-model');
const modeEl = $<HTMLSelectElement>('chat-mode');
const log = $('chat-log');
const input = $<HTMLTextAreaElement>('chat-input');
const send = $<HTMLButtonElement>('chat-send');
const state = $('chat-state');

let history: Message[] = [];
let running: AbortController | null = null;
let ready = false;
let lastMode = 'tools';
const trials: { 1?: Trial; 2?: Trial } = {}; // 이 화면을 닫으면 사라진다

const chosen = () => modelEl.selectedOptions[0];
const checking = () => chosen().dataset.check === 'true';
const QUESTION = input?.placeholder;

function add(parent: HTMLElement, tag: string, className: string, text = ''): HTMLElement {
  const el = document.createElement(tag);
  el.className = className;
  el.textContent = text;
  parent.append(el);
  return el;
}

const nearEnd = () => log.scrollHeight - log.scrollTop - log.clientHeight < 60;
function follow(change: () => void) {
  const stick = nearEnd(); // 위로 올려 읽는 중이면 끌어내리지 않는다
  change();
  if (stick) log.scrollTop = log.scrollHeight;
}

function restart() {
  history = []; // 방식이 바뀌면 앞 대화의 도구 결과가 맞지 않는다
  if (log.childElementCount) add(log, 'div', 'chat-split', '방식을 바꿔 새 대화를 시작합니다');
}

// Ko-PII-Mask 는 대화하는 모델이 아니다. 시험 숫자를 정해 둔 기준으로 계산해 준다. Ollama 는 필요 없다.
function showCheck() {
  modeEl.value = 'check';
  modeEl.disabled = true;
  modeEl.title = '이 모델은 대화형이 아니라서 시험 결과만 판정합니다';
  input.placeholder = '회사 PC에서 뽑은 숫자 양식을 붙여 넣으세요';
  ready = true;
  state.textContent = '시험 숫자를 정해 둔 기준으로 계산합니다. Ollama 없이 되고, 입력은 이 브라우저 밖으로 나가지 않습니다. 소스 코드나 결과 파일은 넣지 마세요. ';
  const fill = add(state, 'button', 'copy', '빈 양식 넣기') as HTMLButtonElement;
  fill.type = 'button';
  fill.onclick = () => {
    if (input.value.trim() && !confirm('입력창의 내용을 빈 양식으로 바꿀까요?')) return;
    input.value = FORM;
    input.dispatchEvent(new Event('input'));
    input.focus();
  };
  state.append(' ');
  const link = add(state, 'a', 'accent', '시험 방법 →') as HTMLAnchorElement;
  link.href = chosen().dataset.page!;
  if (!running) send.disabled = false;
}

function check(text: string): boolean {
  const turn = add(log, 'div', 'chat-turn');
  const me = add(turn, 'div', 'chat-me');
  const reply = add(turn, 'div', 'chat-reply');
  const who = add(reply, 'div', 'who');
  add(who, 'b', '', 'Ko-PII-Mask 시험 결과 판정');
  add(who, 'span', '', '계산으로 판정');
  let ok = false;
  try {
    const found = parse(text);
    if (new Set(found.map((t) => t.round)).size !== found.length) throw new Error('같은 차수의 결과가 두 번 들어 있습니다. 1차와 2차로 나눠 주세요.');
    me.textContent = `${found.map((t) => `${t.round}차`).join(', ')} 시험 결과를 입력했습니다`;
    const report = ['[Model Dock 판정]'];
    for (const trial of found) {
      trials[trial.round] = trial;
      const result = judge(trial);
      const missed = result.missPercent === null ? '계산할 값 없음' : `${result.missPercent.toFixed(1)}% (${trial.counts['직접 추가']}/${trial.counts['확정'] + trial.counts['직접 추가']}건)`;
      const lines = [`${trial.round}차 시험: ${result.outcome}`, `놓친 비율: ${missed}`, ...result.reasons.map((r) => `- ${r}`)];
      add(reply, 'div', `chat-text ${result.outcome === '통과' ? 'ok' : 'no'}`, lines[0]);
      add(reply, 'pre', 'chat-result', lines.slice(1).join('\n'));
      report.push(...lines, `놓친 종류: ${Object.entries(trial.missed).map(([k, n]) => `${k} ${n}`).join(', ') || '없음'}`);
    }
    const final = conclude(trials[1], trials[2]);
    add(reply, 'div', 'chat-text', final.text);
    if (final.passed) add(reply, 'div', 'chat-text', '시험 기준을 채웠다는 뜻이며, 민감정보가 하나도 없다는 보증은 아닙니다. 올리기 전에 사람이 한 번 더 확인하세요.');
    report.push(final.text);
    const copy = add(reply, 'button', 'copy chat-again', '판정 결과 복사') as HTMLButtonElement;
    copy.type = 'button';
    copy.dataset.copy = report.join('\n');
    for (const trial of found) if (Object.keys(trial.missed).length) reply.append(requestForm(trial));
    ok = true;
  } catch (e) {
    me.textContent = '입력한 내용을 판정하지 못했습니다'; // 소스가 섞였을 수 있어 원문을 화면에 남기지 않는다
    add(reply, 'div', 'chat-text no', (e as Error).message);
  }
  log.scrollTop = log.scrollHeight;
  return ok;
}

async function refresh() {
  const option = chosen();
  if (checking()) return showCheck();
  if (modeEl.value === 'check') modeEl.value = lastMode;
  input.placeholder = QUESTION;
  const toolsOnly = option.dataset.toolsOnly === 'true';
  if (toolsOnly && modeEl.value !== 'tools') {
    lastMode = 'tools';
    modeEl.value = 'tools';
    restart();
  }
  modeEl.disabled = toolsOnly;
  modeEl.title = toolsOnly ? '이 모델은 도구를 쓰는 규정 도우미로만 학습했습니다' : '';
  const installed = await detect();
  if (option !== chosen()) return; // 확인하는 사이 다른 모델을 골랐다
  ready = !!installed?.has(norm(option.value));
  state.replaceChildren();
  if (ready) state.textContent = '준비됐습니다. 처음 한 번은 모델을 메모리에 올리느라 오래 걸릴 수 있습니다.';
  else {
    state.append(installed ? `${option.text} 모델이 아직 내 PC에 없습니다. ` : 'Ollama에 연결되지 않았습니다. 아래에서 저장해 둔 답변을 볼 수 있습니다. ');
    const link = add(state, 'a', 'accent', installed ? '모델 페이지에서 장착하기 →' : '연결 방법 →') as HTMLAnchorElement;
    link.href = installed ? option.dataset.page! : '#dock';
  }
  if (!running) send.disabled = !ready;
}

function runTool(call: Call): { text: string; stop: boolean } {
  const { name } = call.function;
  try {
    const raw = call.function.arguments;
    const args = typeof raw === 'string' ? JSON.parse(raw) : (raw ?? {});
    if (name === 'calculate_travel_expense') return { text: travelExpense(args), stop: false };
    if (name === 'search_regulation') return { text: '', stop: true };
    return { text: `알 수 없는 도구: ${name}`, stop: false };
  } catch (e) {
    return { text: `도구 실행 오류: ${(e as Error).message}`, stop: false }; // 모델이 고쳐서 다시 부를 수 있게 알려 준다
  }
}

function shown(call: Call): string {
  const raw = call.function.arguments;
  const args = typeof raw === 'string' ? raw : Object.entries(raw ?? {}).map(([k, v]) => `${k}=${v}`).join(', ');
  return `${call.function.name}(${args})`;
}

async function answer(model: string, messages: Message[], tools: boolean, body: HTMLElement, signal: AbortSignal): Promise<Message> {
  const trained = tools && chosen().dataset.toolsOnly === 'true';
  const options = { temperature: tools ? 0 : 0.7, num_ctx: 8192 };
  const res = await fetch(`${OLLAMA}/api/${trained ? 'generate' : 'chat'}`, {
    method: 'POST',
    body: JSON.stringify(
      trained
        ? { model, prompt: qwenPrompt(messages, regulation.tools), raw: true, stream: true, options: { ...options, stop: ['<|im_start|>', '<|im_end|>'] } }
        : { model, messages, stream: true, think: false, options, ...(tools ? { tools: regulation.tools } : {}) },
    ),
    signal,
  });
  if (!res.ok || !res.body) {
    const detail = await res.text().catch(() => '');
    throw new Error(`Ollama 오류 ${res.status} ${detail.slice(0, 200)}`);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  const message: Message = { role: 'assistant', content: '' };
  let rest = '';
  let finished = false;
  const read = (line: string) => {
    if (!line.trim()) return;
    const event = JSON.parse(line);
    if (event.error) throw new Error(event.error);
    if (event.message?.tool_calls) message.tool_calls = [...(message.tool_calls ?? []), ...event.message.tool_calls];
    const piece = event.message?.content ?? event.response;
    if (piece) {
      message.content += piece;
      follow(() => (body.textContent = message.content.split('<tool_call>')[0])); // 호출문은 다 받은 뒤 따로 보여 준다
    }
    finished ||= event.done === true;
  };
  for (;;) {
    const { done, value } = await reader.read();
    rest += done ? decoder.decode() : decoder.decode(value, { stream: true });
    const lines = rest.split('\n');
    rest = done ? '' : lines.pop()!;
    lines.forEach(read);
    if (done) break;
  }
  if (!finished) throw new Error('답이 중간에 끊겼습니다');
  if (!trained) return message;
  const split = splitCalls(message.content);
  body.textContent = split.content;
  return split;
}

async function ask(question: string) {
  const model = modelEl.value;
  const name = chosen().text;
  const tools = modeEl.value === 'tools';
  const ctrl = new AbortController();
  running = ctrl;
  send.disabled = false;
  send.textContent = '멈추기';
  modelEl.disabled = modeEl.disabled = true;

  const before = history.length;
  history.push({ role: 'user', content: question });
  const turn = add(log, 'div', 'chat-turn');
  add(turn, 'div', 'chat-me', question);
  const reply = add(turn, 'div', 'chat-reply');
  const who = add(reply, 'div', 'who');
  add(who, 'b', '', name);
  const time = add(who, 'span', '', '생각하는 중');
  log.scrollTop = log.scrollHeight;
  const started = performance.now();
  const seconds = () => `${((performance.now() - started) / 1000).toFixed(1)}초`;
  try {
    let done = false;
    for (let step = 0; step < MAX_STEPS && !done; step++) {
      const body = add(reply, 'div', 'chat-text');
      const system: Message[] = tools ? [{ role: 'system', content: regulation.system }] : [];
      const message = await answer(model, [...system, ...history], tools, body, ctrl.signal);
      history.push(message);
      if (!message.content) body.remove();
      if (!message.tool_calls?.length) {
        if (!message.content) add(reply, 'div', 'chat-text', '(빈 답이 왔습니다)');
        done = true;
      }
      for (const call of message.tool_calls ?? []) {
        const { text, stop } = runTool(call);
        follow(() => {
          add(reply, 'code', 'chat-call', shown(call));
          if (stop) add(reply, 'div', 'chat-text', '여기까지가 모델의 판단입니다. 규정 검색 도구는 규정 원문이 필요해 이 사이트에는 넣지 않았습니다. 전체 동작은 GitHub의 regulation-agent에서 볼 수 있습니다.');
          else add(reply, 'pre', 'chat-result', text);
        });
        history.push({ role: 'tool', content: stop ? '이 화면에는 규정 검색 도구가 없습니다.' : text, tool_name: call.function.name });
        done ||= stop;
      }
    }
    if (!done) add(reply, 'div', 'chat-text', '단계 한도를 넘었습니다. 질문을 나눠서 다시 물어봐 주세요.');
    time.textContent = seconds();
  } catch (e) {
    const err = e as Error;
    history.length = Math.min(before, history.length); // 끝나지 않은 문답은 다음 질문에 넘기지 않는다
    time.textContent = err.name === 'AbortError' ? '멈춤' : '실패';
    if (err.name !== 'AbortError')
      add(reply, 'div', 'chat-text no', err instanceof TypeError ? 'Ollama와 연결이 끊겼습니다. Ollama가 켜져 있는지 확인해 주세요.' : err.message);
  } finally {
    running = null;
    send.textContent = '보내기';
    modelEl.disabled = false;
    const others = [...modelEl.options].filter((o) => o.value !== model && !o.dataset.check && !(o.dataset.toolsOnly === 'true' && !tools));
    for (const other of others) {
      const again = add(reply, 'button', 'copy chat-again', `${other.text}에도 물어보기`) as HTMLButtonElement;
      again.type = 'button';
      again.onclick = async () => {
        if (running) return;
        modelEl.value = other.value;
        await refresh();
        if (!ready || running) return;
        modeEl.value = tools ? 'tools' : 'plain';
        history.length = Math.min(before, history.length); // 같은 앞 대화에서 같은 질문을 받게 한다
        void ask(question);
      };
    }
    await refresh();
    input.focus({ preventScroll: true });
  }
}

$<HTMLFormElement>('chat-form').addEventListener('submit', (e) => {
  e.preventDefault();
  if (running) return running.abort();
  const question = input.value.trim();
  if (!question || !ready) return;
  if (checking()) {
    if (check(question)) input.value = '';
    input.dispatchEvent(new Event('input'));
    return;
  }
  input.value = '';
  input.style.height = '';
  void ask(question);
});
input.addEventListener('input', () => {
  input.style.height = 'auto';
  input.style.height = `${Math.min(input.scrollHeight + 2, checking() ? 360 : 160)}px`;
});
input.addEventListener('keydown', (e) => {
  // 한글을 조합하는 중의 Enter 는 글자를 확정하는 것이다
  if (e.key === 'Enter' && !checking() && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    if (!running) $<HTMLFormElement>('chat-form').requestSubmit();
  }
});
$('chat-new').addEventListener('click', () => {
  running?.abort();
  history = [];
  delete trials[1];
  delete trials[2];
  log.replaceChildren();
});
modelEl.addEventListener('change', refresh);
modeEl.addEventListener('change', () => {
  lastMode = modeEl.value;
  restart();
});
document.addEventListener('dock:changed', refresh);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && !running && !ready) void refresh();
});
if (box) {
  if (new URLSearchParams(location.search).get('check') === 'ko-pii-mask') modelEl.value = 'trial-check';
  void refresh();
}
