import { test } from 'node:test';
import assert from 'node:assert/strict';
import { problemOf, requestFile, uncovered } from '../src/scripts/training-request.ts';

const trial = { round: 1, counts: { 확정: 294 }, missed: { 이름: 30, 'DB 계정': 4 } } as any;

test('종류로 표시한 모양은 받는다', () => {
  for (const t of ['// 2009.03 [이름] 단가 수정', '-- 20090311 [이름] : v1.2.3', 'names[0] = "[이름]";', 'uid=[DB 계정]/[DB 비밀번호]', '# 2009-03-11 [이름]', 'export X="${ORA_ID}/[DB 비밀번호]"'])
    assert.equal(problemOf(t), '', t);
});
test('표시가 없거나 진짜 값처럼 보이는 것이 남으면 받지 않고, 입력한 글을 되풀이하지 않는다', () => {
  for (const t of ['', '// 홍길동 수정', '[이름] a.b@corp.example', '[이름] 10.1.2.3', '[이름] 010-1234-5678', '[이름] 900101', '[DB 계정] jdbc:oracle://db', '[이름] {NAME:홍길동}', '[API 키] AbCd1234EfGh5678IjKl90', '[이름]\n1\n2\n3', '[이름]' + 'a'.repeat(200)]) {
    const problem = problemOf(t);
    assert.ok(problem, t);
    for (const v of ['홍길동', 'corp', '10.1', '5678', '900101']) assert.ok(!problem.includes(v));
  }
});
test('요청서에는 숫자와 모양만 담긴다', () => {
  const shapes = [{ language: 'JAVA', text: '// [이름] 수정' }];
  assert.deepEqual(uncovered(trial, shapes), ['DB 계정']);
  const file = requestFile(trial, shapes);
  assert.equal(file.name, 'ko-pii-mask-request-1.json');
  assert.deepEqual(Object.keys(JSON.parse(file.body)), ['format', 'version', 'round', 'confirmed', 'missed', 'shapes']);
  assert.throws(() => requestFile(trial, []));
  assert.throws(() => requestFile(trial, [{ language: 'JAVA', text: '홍길동' }]));
});
