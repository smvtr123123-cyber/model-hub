import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FORM, conclude, judge, parse } from '../src/scripts/trial-check.ts';

const form = (over: Record<string, string | number> = {}) => {
  const v = { '시험 차수': 1, '폴더 번호': 'a1b2c3', '검사한 파일': 40, '검사 불가': 0, '탐지 모델': '사용', 미검토: 0, 확정: 120, 오탐: 15, '직접 추가': 4, '직접 추가 종류': '이름 3, 서버 호스트명 1', '끝까지 읽은 파일': 5, '재검사 미검토': 0, '남은 확정 값': 0, '업로드 판정': '가능', ...over };
  return ['[Ko-PII-Mask 시험 결과]', ...Object.entries(v).map(([k, x]) => `${k}: ${x}`)].join('\n');
};
const one = (over = {}) => parse(form(over))[0];

test('기준을 모두 채우면 통과한다', () => assert.equal(judge(one()).outcome, '통과'));
test('정확히 5%면 통과하고 넘으면 보완이 필요하다', () => {
  assert.equal(judge(one({ 확정: 95, '직접 추가': 5, '직접 추가 종류': '이름 5' })).outcome, '통과');
  assert.equal(judge(one({ 확정: 94, '직접 추가': 6, '직접 추가 종류': '이름 6' })).outcome, '보완 필요');
});
test('고위험 값은 한 건만 놓쳐도 보완이 필요하다', () => {
  for (const kind of ['DB 비밀번호', '하드코딩 비밀번호', '개인키·인증서', '주민등록번호', 'DB 접속 문자열', 'DB 계정'])
    assert.equal(judge(one({ 확정: 5000, '직접 추가': 1, '직접 추가 종류': `${kind} 1` })).outcome, '보완 필요', kind);
});
test('근거가 모자라면 통과시키지 않는다', () => {
  const cases: Record<string, string | number>[] = [{ '탐지 모델': '미사용' }, { 미검토: 1 }, { 확정: 10, '직접 추가': 0, '직접 추가 종류': '없음' }, { '끝까지 읽은 파일': 0 }, { '검사 불가': 10 }, { '업로드 판정': '불가' }, { '업로드 판정': '사본 없음', '재검사 미검토': '사본 없음', '남은 확정 값': '사본 없음' }, { '남은 확정 값': 2 }];
  for (const c of cases) assert.equal(judge(one(c)).outcome, '보류', JSON.stringify(c));
});
test('빈 결과를 통과로 보지 않는다', () => assert.equal(judge(one({ 확정: 0, '직접 추가': 0, '직접 추가 종류': '없음' })).outcome, '보류'));
test('양식이 아닌 내용은 되풀이하지 않고 거절한다', () => {
  for (const bad of ['String pw = "Sample!2026";', '{"findings": []}', '담당자: Sample!2026'])
    assert.throws(() => parse(`${form()}\n${bad}`), (e: Error) => !e.message.includes('Sample!2026') && e.message.includes('양식에 없는 줄'));
  assert.throws(() => parse(form({ '직접 추가 종류': 'Sample!2026 4' })), (e: Error) => !e.message.includes('Sample!2026'));
  assert.throws(() => parse(form({ 확정: 'Sample!2026' })), (e: Error) => !e.message.includes('Sample!2026'));
  assert.throws(() => parse(form({ '폴더 번호': 'C:\\회사' })), (e: Error) => !e.message.includes('회사'));
});
test('숫자가 서로 맞지 않으면 거절한다', () => {
  assert.throws(() => parse(form({ '직접 추가': 9 })), /합이 다릅니다/);
  assert.throws(() => parse(form({ '끝까지 읽은 파일': 41 })), /보다 많습니다/);
  assert.throws(() => parse(form({ 확정: -1 })), /숫자만/);
  assert.throws(() => parse(`${form()}\n확정: 3`), /두 번/);
});
test('빈 양식은 빠진 항목을 알린다', () => assert.throws(() => parse(FORM), /빠진 항목/));
test('쉼표와 단위를 읽는다', () => assert.equal(one({ 확정: '1,200건' }).counts['확정'], 1200));
test('다른 폴더로 두 번 통과해야 최종 통과다', () => {
  const [a, b] = parse(`${form()}\n\n${form({ '시험 차수': 2, '폴더 번호': 'd4e5f6' })}`);
  assert.equal(conclude(a, b).passed, true);
  assert.equal(conclude(a).passed, false);
  assert.equal(conclude(undefined, b).passed, false);
  assert.equal(conclude(a, one({ '시험 차수': 2 })).passed, false);
  assert.equal(conclude(a, one({ '시험 차수': 2, '폴더 번호': 'd4e5f6', 미검토: 1 })).passed, false);
});
