// 회사 시험에서 놓친 값의 "모양"만 담은 학습 요청서. 값이 있던 자리는 [이름]처럼 종류로 적는다.
// 같은 검사를 ko-pii-mask/scripts/request_dataset.py 가 한 번 더 한다. 한쪽을 고치면 다른 쪽도 고친다.
import { KINDS, type Trial } from './trial-check.ts';

export const LANGUAGES: Record<string, string> = {
  JAVA: 'Java', JSP: 'JSP', PHP: 'PHP', C: 'C', PRO_C: 'Pro*C', POWERBUILDER: 'PowerBuilder', SQL: 'SQL',
  CONFIG: '설정 파일', TUXEDO_CONFIG: 'Tuxedo 설정', SHELL: '셸·배치 스크립트', PLAIN_TEXT: '일반 텍스트',
};
export type Shape = { language: string; text: string };

const MARKS = new RegExp(KINDS.map((k) => `\\[${k}\\]`).join('|'), 'g');
// 데이터 생성기가 쓰는 표시. 본문에 있으면 가짜 값으로 바뀌어 버린다.
const RESERVED = /\{(NAME|RESIDENT_NUMBER|PHONE|EMAIL|ADDRESS|ACCOUNT_NUMBER|CARD_NUMBER|BUSINESS_NUMBER|DB_URL|DB_USER|DB_PASSWORD|API_KEY|TOKEN|PRIVATE_KEY|PASSWORD|INTERNAL_IP|HOSTNAME|INTERNAL_URL)[:}]/;
const LEFTOVERS: [RegExp, string][] = [
  [/[\w.+-]+@[\w-]+\.\w/, '이메일'],
  [/\d{1,3}(\.\d{1,3}){3}/, 'IP 주소'],
  [/\w:\/\/\w/, '접속 주소'],
  [/\d{2,}-\d{3,}/, '전화번호나 계좌 같은 번호'],
  [/(?<!\d)(?!(?:19|20)\d{6}(?!\d))\d{5,}/, '긴 숫자'],
  [/-----BEGIN/, '개인키나 인증서'],
  [/(?=[A-Za-z0-9+/]*\d)(?=[A-Za-z0-9+/]*[A-Za-z])[A-Za-z0-9+/]{20,}/, '키 같은 긴 글자'],
];

export const marksOf = (text: string) => [...text.matchAll(MARKS)].map((m) => m[0].slice(1, -1));

/** 문제가 있으면 이유를, 없으면 빈 문자열을 돌려준다. 입력한 글은 되풀이하지 않는다. */
export function problemOf(text: string): string {
  if (!text.trim()) return '모양을 한 줄 적어 주세요.';
  if (text.length > 200 || text.split('\n').length > 3) return '200자, 3줄까지만 적을 수 있습니다. 코드를 붙여 넣지 말고 놓친 줄만 지어 써 주세요.';
  if (!marksOf(text).length) return '값이 있던 자리에 [이름]처럼 종류 표시를 넣어 주세요.';
  if (RESERVED.test(text)) return '{NAME}이나 {DB_USER} 같은 중괄호 낱말은 쓸 수 없습니다. 값 자리면 [이름]처럼, 변수면 다른 이름으로 적어 주세요.';
  const rest = text.replace(MARKS, ' ');
  const found = LEFTOVERS.find(([rule]) => rule.test(rest));
  return found ? `${found[1]}처럼 보이는 값이 남아 있습니다. 종류 표시로 바꿔 주세요.` : '';
}

export function uncovered(trial: Trial, shapes: Shape[]): string[] {
  const covered = new Set(shapes.flatMap((s) => marksOf(s.text)));
  return Object.keys(trial.missed).filter((kind) => !covered.has(kind));
}

export function requestFile(trial: Trial, shapes: Shape[]) {
  if (!shapes.length) throw new Error('모양을 하나 이상 더해 주세요.');
  for (const s of shapes) {
    const problem = s.language in LANGUAGES ? problemOf(s.text) : '언어를 골라 주세요.';
    if (problem) throw new Error(problem);
  }
  const data = { format: 'ko-pii-mask-request', version: 1, round: trial.round, confirmed: trial.counts['확정'], missed: trial.missed, shapes };
  return { name: `ko-pii-mask-request-${trial.round}.json`, body: JSON.stringify(data, null, 2) + '\n' };
}
