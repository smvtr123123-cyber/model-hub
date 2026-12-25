// Ko-PII-Mask 회사 시험 결과 판정. 모델이 아니라 정해 둔 기준으로 계산한다.
// 입력은 scripts/trial_numbers.py 가 찍는 양식이다. 어디에도 보내거나 저장하지 않는다.

export const LIMITS = { missPercent: 5, minValues: 30, minRead: 5, unreadablePercent: 5 };

export const FORM = `[Ko-PII-Mask 시험 결과]
시험 차수: 1
폴더 번호: 
검사한 파일: 
검사 불가: 
탐지 모델: 사용
미검토: 
확정: 
오탐: 
직접 추가: 
직접 추가 종류: 없음
끝까지 읽은 파일: 
재검사 미검토: 
남은 확정 값: 
업로드 판정: 가능`;

const HIGH_RISK = ['DB 비밀번호', '하드코딩 비밀번호', '개인키·인증서', '주민등록번호', 'DB 접속 문자열', 'DB 계정'];
export const KINDS = [...HIGH_RISK, '이름', '전화번호', '이메일', '주소', '계좌번호', '카드번호', '사업자번호', 'API 키', '토큰', '내부 IP', '서버 호스트명', '내부 URL'];
const COUNTS = ['검사한 파일', '검사 불가', '미검토', '확정', '오탐', '직접 추가', '끝까지 읽은 파일', '재검사 미검토', '남은 확정 값'] as const;
const CHOICES: Record<string, RegExp> = { '시험 차수': /^[12]$/, '폴더 번호': /^[0-9a-f]{6}$/, '탐지 모델': /^(사용|미사용)$/, '업로드 판정': /^(가능|불가|사본 없음)$/ };

export type Trial = { round: 1 | 2; folder: string; model: boolean; verdict: string; counts: Record<(typeof COUNTS)[number], number>; missed: Record<string, number> };
export type Outcome = '통과' | '보완 필요' | '보류';
export type Judged = { outcome: Outcome; missPercent: number | null; reasons: string[] };

/** 양식을 읽는다. 양식에 없는 줄이 하나라도 있으면 내용을 되풀이하지 않고 거절한다. */
export function parse(text: string): Trial[] {
  const blocks: Map<string, string>[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (line === '[Ko-PII-Mask 시험 결과]') {
      blocks.push(new Map());
      continue;
    }
    const cut = line.indexOf(':');
    const key = line.slice(0, cut).trim();
    const value = line.slice(cut + 1).trim();
    const known = cut > 0 && (key in CHOICES || key === '직접 추가 종류' || (COUNTS as readonly string[]).includes(key));
    if (!known) throw new Error('양식에 없는 줄이 있습니다. 결과 파일이나 소스 코드는 넣지 말고, 숫자 양식만 붙여 넣어 주세요.');
    if (!blocks.length) blocks.push(new Map());
    const block = blocks[blocks.length - 1];
    if (block.has(key)) throw new Error(`"${key}" 줄이 두 번 있습니다. 두 시험을 함께 넣을 때는 각각 [Ko-PII-Mask 시험 결과] 줄로 시작해 주세요.`);
    block.set(key, value);
  }
  if (!blocks.length) throw new Error('시험 결과 양식을 붙여 넣어 주세요.');
  return blocks.map(read);
}

function read(block: Map<string, string>): Trial {
  const missing = [...Object.keys(CHOICES), ...COUNTS, '직접 추가 종류'].filter((k) => !block.get(k));
  if (missing.length) throw new Error(`빠진 항목이 있습니다: ${missing.join(', ')}`);
  for (const [key, rule] of Object.entries(CHOICES)) if (!rule.test(block.get(key)!)) throw new Error(`"${key}" 값을 읽을 수 없습니다.`);
  const counts = {} as Trial['counts'];
  for (const key of COUNTS) {
    const value = block.get(key)!.replace(/,/g, '').replace(/(개|건|곳)$/, '');
    if (value === '사본 없음') counts[key] = 0; // 업로드 판정에서 보류로 처리한다
    else if (/^\d{1,7}$/.test(value)) counts[key] = Number(value);
    else throw new Error(`"${key}"에는 숫자만 적어 주세요.`);
  }
  const missed: Record<string, number> = {};
  if (block.get('직접 추가 종류') !== '없음')
    for (const part of block.get('직접 추가 종류')!.split(',')) {
      const m = /^(.+?)\s+(\d{1,7})$/.exec(part.trim());
      if (!m || !KINDS.includes(m[1])) throw new Error('"직접 추가 종류"는 "이름 5, 서버 호스트명 3"처럼 종류와 건수만 적어 주세요.');
      missed[m[1]] = (missed[m[1]] ?? 0) + Number(m[2]);
    }
  if (Object.values(missed).reduce((a, b) => a + b, 0) !== counts['직접 추가']) throw new Error('"직접 추가" 건수와 "직접 추가 종류"의 합이 다릅니다.');
  if (counts['끝까지 읽은 파일'] > counts['검사한 파일']) throw new Error('"끝까지 읽은 파일"이 "검사한 파일"보다 많습니다.');
  return { round: Number(block.get('시험 차수')) as 1 | 2, folder: block.get('폴더 번호')!, model: block.get('탐지 모델') === '사용', verdict: block.get('업로드 판정')!, counts, missed };
}

/** 시험 한 번의 판정. 기준 미달이 확인되면 보완 필요, 근거가 모자라면 보류다. */
export function judge(trial: Trial): Judged {
  const c = trial.counts;
  const found = c['확정'];
  const missed = c['직접 추가'];
  const total = found + missed;
  const percent = total ? (missed / total) * 100 : null;
  const fail: string[] = [];
  const hold: string[] = [];
  const risky = HIGH_RISK.filter((k) => trial.missed[k]);
  if (risky.length) fail.push(`고위험 값을 놓쳤습니다: ${risky.map((k) => `${k} ${trial.missed[k]}건`).join(', ')} (기준 0건)`);
  if (total >= LIMITS.minValues && percent! > LIMITS.missPercent) fail.push(`놓친 비율이 ${percent!.toFixed(1)}%입니다 (기준 ${LIMITS.missPercent}% 이하)`);
  if (!trial.model) hold.push('탐지 모델 없이 검사한 결과라 모델을 검증할 수 없습니다');
  if (c['미검토']) hold.push(`미검토가 ${c['미검토']}건 남았습니다`);
  if (total < LIMITS.minValues) hold.push(`민감정보가 ${total}건뿐이라 판단하기에 적습니다 (기준 ${LIMITS.minValues}건 이상). 더 큰 폴더로 해 주세요`);
  if (c['끝까지 읽은 파일'] < LIMITS.minRead) hold.push(`원본을 끝까지 읽은 파일이 ${c['끝까지 읽은 파일']}개입니다 (기준 ${LIMITS.minRead}개 이상). 직접 읽지 않으면 놓친 값을 알 수 없습니다`);
  const files = c['검사한 파일'] + c['검사 불가'];
  if (files && (c['검사 불가'] / files) * 100 > LIMITS.unreadablePercent) hold.push(`검사하지 못한 파일이 ${c['검사 불가']}개입니다 (기준 ${LIMITS.unreadablePercent}% 이하)`);
  if (trial.verdict !== '가능') hold.push(trial.verdict === '불가' ? '업로드 판정이 "불가"입니다. 안내서 4.5를 보고 사본을 다시 만들어 주세요' : '사본을 만들지 않았습니다');
  else if (c['재검사 미검토'] || c['남은 확정 값']) hold.push('업로드 판정은 "가능"인데 남은 값이 있습니다. 숫자를 다시 확인해 주세요');
  return { outcome: fail.length ? '보완 필요' : hold.length ? '보류' : '통과', missPercent: percent, reasons: [...fail, ...hold] };
}

/** 두 번의 시험을 합친 최종 판정 */
export function conclude(first?: Trial, second?: Trial): { passed: boolean; text: string } {
  if (!first || !second) {
    const only = first ?? second;
    if (!only) return { passed: false, text: '아직 판정할 결과가 없습니다.' };
    return { passed: false, text: judge(only).outcome === '통과' ? `최종 검증까지 ${first ? 2 : 1}차 시험이 남았습니다. ${first ? '다른 언어나 다른 부서의 폴더로 해 주세요.' : ''}`.trim() : '이 시험을 먼저 통과해야 합니다.' };
  }
  if (first.folder === second.folder) return { passed: false, text: '1차와 2차가 같은 폴더입니다. 2차는 다른 폴더로 해 주세요.' };
  const failed = [first, second].filter((t) => judge(t).outcome !== '통과').map((t) => `${t.round}차`);
  return failed.length ? { passed: false, text: `${failed.join(', ')} 시험이 아직 통과하지 못했습니다.` } : { passed: true, text: '두 번 모두 기준을 통과했습니다. 최종 검증 통과입니다.' };
}
