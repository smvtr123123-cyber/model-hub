// 판정 아래에 붙는 학습 요청서 작성 칸. 내용은 이 화면에만 있고, 받기를 눌러야 파일이 된다.
import { KINDS, type Trial } from './trial-check';
import { LANGUAGES, problemOf, requestFile, uncovered, type Shape } from './training-request';

const el = <K extends keyof HTMLElementTagNameMap>(parent: HTMLElement, tag: K, cls = '', text = '') => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text) node.textContent = text;
  if (node instanceof HTMLButtonElement) node.type = 'button';
  parent.append(node);
  return node;
};

function select(parent: HTMLElement, name: string, options: [string, string][]) {
  const label = el(parent, 'label', '', `${name} `);
  const node = el(label, 'select');
  for (const [value, text] of options) node.add(new Option(text, value));
  return node;
}

export function requestForm(trial: Trial): HTMLElement {
  const shapes: Shape[] = [];
  const box = document.createElement('details');
  box.className = 'request';
  el(box, 'summary', '', `${trial.round}차 학습 요청서 만들기`);
  el(box, 'p', 'chat-note', '놓친 값이 어떤 줄에 있었는지 적으면, 집 PC에서 비슷한 가짜 자료를 만들어 모델을 다시 가르칠 수 있습니다. 코드를 붙여 넣지 말고 비슷한 한 줄을 새로 지어 쓰세요. 값이 있던 자리에는 종류만 표시하고, 변수와 테이블 이름도 지어낸 것으로 바꿉니다.');
  el(box, 'pre', 'chat-result', '예) // 2009.03 [이름] 단가 수정\n예) sFtpPw = "[하드코딩 비밀번호]";');

  const row = el(box, 'div', 'request-row');
  const language = select(row, '언어', [['', '고르세요'], ...Object.entries(LANGUAGES)]);
  const missed = Object.keys(trial.missed);
  const kind = select(row, '종류', [...missed, ...KINDS.filter((k) => !missed.includes(k))].map((k) => [k, missed.includes(k) ? `${k} (놓침 ${trial.missed[k]})` : k]));
  const mark = el(row, 'button', 'copy', '커서 자리에 표시 넣기');
  const text = el(box, 'textarea');
  text.rows = 2;
  text.maxLength = 200;
  text.setAttribute('aria-label', '놓친 값이 있던 줄의 모양');
  text.placeholder = '놓친 줄의 모양을 지어 쓰세요';
  mark.onclick = () => {
    text.setRangeText(`[${kind.value}]`, text.selectionStart, text.selectionEnd, 'end');
    text.focus();
  };
  const add = el(box, 'button', 'copy', '모양 더하기');
  const problem = el(box, 'div', 'chat-text no');
  problem.setAttribute('role', 'alert');
  const list = el(box, 'ul');
  const left = el(box, 'p', 'chat-note');
  const agree = el(box, 'label', 'request-agree');
  const agreed = el(agree, 'input');
  agreed.type = 'checkbox';
  agree.append(' 진짜 이름·주소·서버 이름·비밀번호와 회사 코드가 들어 있지 않은 것을 직접 확인했습니다.');
  const save = el(box, 'button', 'btn btn-primary btn-sm', '학습 요청서 받기 ↓');
  el(box, 'p', 'chat-note', '서버에 저장하지 않으니 화면을 닫으면 사라집니다. 받은 파일을 회사 밖으로 가져가도 되는지 보안 담당자에게 확인하세요.');

  const draw = () => {
    list.replaceChildren();
    shapes.forEach((shape, i) => {
      const item = el(list, 'li');
      el(item, 'span', '', `${LANGUAGES[shape.language]} `);
      el(item, 'code', '', shape.text);
      const remove = el(item, 'button', 'copy', '빼기');
      remove.onclick = () => {
        shapes.splice(i, 1);
        agreed.checked = false;
        draw();
      };
    });
    const rest = uncovered(trial, shapes);
    left.textContent = rest.length ? `아직 모양을 적지 않은 종류: ${rest.join(', ')}` : '놓친 종류마다 모양을 적었습니다.';
    save.disabled = !shapes.length || !agreed.checked;
  };
  add.onclick = () => {
    const shape = { language: language.value, text: text.value.trim() };
    problem.textContent = !shape.language ? '언어를 골라 주세요.' : shapes.some((s) => s.language === shape.language && s.text === shape.text) ? '이미 더한 모양입니다.' : problemOf(shape.text);
    if (problem.textContent) return;
    shapes.push(shape);
    text.value = '';
    agreed.checked = false; // 새로 더한 것도 확인하게 한다
    draw();
  };
  agreed.onchange = draw;
  save.onclick = () => {
    const file = requestFile(trial, shapes);
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([file.body], { type: 'application/json' }));
    link.download = file.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
  };
  draw();
  return box;
}
