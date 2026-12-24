// 국내 출장 여비 계산기. regulation-agent 의 travel/domain (rates.py, model.py, rules.py) 을 그대로 옮긴 것이다.
// 금액을 모델이 외우거나 암산하지 않고 이 코드가 계산한다. 규정이 바뀌면 아래 표만 고친다.
export const REVISED = '2026.11.23'; // 여비규정 개정일

const DAILY: Record<string, number> = { 임원: 30_000, '1급': 25_000, '2급이하': 25_000 };
const MEAL: Record<string, number | null> = { 임원: null, '1급': 25_000, '2급이하': 25_000 };
const LODGING_CAP: Record<string, number> = { 서울: 100_000, 광역시: 80_000, 기타: 70_000 };
const FREE_LODGING = 20_000;
const CITY_UNDER_4H = 10_000;
const CITY_OVER_4H = 20_000;
const OUT_OF_CITY_DAY = 20_000;
const SPECIAL_DAY = 30_000;
const OFFICIAL_CAR_CUT = 10_000;
const LONG_STAY_DAYS = 15;

type Args = Record<string, unknown>;
const won = (n: number) => n.toLocaleString('en-US');
const KNOWN = new Set([
  'grade', 'round_trip_km', 'same_day', 'area', 'hours', 'days', 'nights', 'region', 'lodging_spent_per_night',
  'free_lodging_nights', 'same_place_long_stay', 'official_car', 'transport_spent',
]);

function count(args: Args, name: string, fallback: number, least = 0): number {
  const value = args[name] ?? fallback;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < least) throw new Error(`${name}는 ${least} 이상이어야 합니다: ${value}`);
  return value;
}

export function travelExpense(args: Args): string {
  const unknown = Object.keys(args).filter((name) => !KNOWN.has(name));
  if (unknown.length) throw new Error(`모르는 인자입니다: ${unknown.join(', ')}`);
  const grade = String(args.grade);
  const region = String(args.region ?? '기타');
  if (!(grade in DAILY)) throw new Error(`grade는 ${Object.keys(DAILY).join(', ')} 중 하나여야 합니다: ${grade}`);
  if (!(region in LODGING_CAP)) throw new Error(`region은 ${Object.keys(LODGING_CAP).join(', ')} 중 하나여야 합니다: ${region}`);
  if (typeof args.same_day !== 'boolean') throw new Error('same_day(당일 귀임 여부)가 필요합니다');
  const sameDay = args.same_day;
  const sameCity = args.area === '시내';
  const car = args.official_car === true;
  const longStay = args.same_place_long_stay === true;
  const km = count(args, 'round_trip_km', sameCity ? 20 : sameDay ? 100 : 400);
  const hours = count(args, 'hours', 8);
  const transport = count(args, 'transport_spent', 0);
  const free = count(args, 'free_lodging_nights', 0);
  let days = count(args, 'days', 1, 1);
  let nights = count(args, 'nights', 0);
  const spent = args.lodging_spent_per_night == null ? null : count(args, 'lodging_spent_per_night', 0);
  if (nights > days) throw new Error(`nights(숙박 밤 수)는 0 이상, 여행 일수(${days}) 이하여야 합니다: ${nights}`);
  if (free > nights) throw new Error(`free_lodging_nights(${free})는 숙박 밤 수(${nights})보다 클 수 없습니다`);

  const trip = !sameDay ? '숙박출장' : km <= 120 ? (sameCity ? '시내출장' : '시외당일귀임') : km <= 240 ? '특별당일귀임' : '당일 국내여비';
  const lines: { item: string; amount: number; basis: string; note?: string }[] = [];
  const notes: string[] = [];
  if (km < 12 && sameDay) notes.push('근무지에서 편도 6km 미만이면 제19조의 당일 출장여비 대상이 아닐 수 있습니다. 부서에 확인하세요.');

  if (trip === '시내출장' || trip === '시외당일귀임' || trip === '특별당일귀임') {
    const [amount, basis] =
      trip === '시내출장'
        ? hours >= 4
          ? [CITY_OVER_4H, '여비규정 제19조①, 별표2 (4시간 이상)']
          : [CITY_UNDER_4H, '여비규정 제19조①, 별표2 (4시간 미만)']
        : trip === '시외당일귀임'
          ? [OUT_OF_CITY_DAY, '여비규정 제19조①, 별표3']
          : [SPECIAL_DAY, '여비규정 제19조②, 별표4 (일비 및 식비)'];
    lines.push({ item: `${trip} 여비`, amount: amount as number, basis: basis as string });
    if (car) {
      const table = { 시내출장: '별표2', 시외당일귀임: '별표3', 특별당일귀임: '별표4' }[trip];
      lines.push({ item: '공용차량 이용 감액', amount: -OFFICIAL_CAR_CUT, basis: `여비규정 ${table} 비고` });
    }
    if (trip === '특별당일귀임' && transport) lines.push({ item: '교통비', amount: transport, basis: '여비규정 별표4 (실비)' });
    if (trip !== '특별당일귀임') notes.push('시내·시외 당일 출장의 통행료는 영수증으로 정산할 수 있습니다 (제19조①).');
  } else {
    if (trip === '당일 국내여비') [days, nights] = [1, 0];
    const fullDays = longStay ? Math.min(days, LONG_STAY_DAYS) : days;
    const longDays = days - fullDays;
    const daily = car ? DAILY[grade] / 2 : DAILY[grade];
    const eighty = (n: number) => Math.trunc((n * 8) / 10); // 제17조: 16일째부터 80%
    lines.push({ item: `일비 ${fullDays}일 × ${won(daily)}원`, amount: fullDays * daily, basis: '여비규정 제16조, 별표1', note: car ? '공용차량 이용으로 일비 2분의 1 (별표1 비고6)' : '' });
    if (longDays) lines.push({ item: `일비 ${longDays}일 × ${won(daily)}원 × 80%`, amount: eighty(longDays * daily), basis: '여비규정 제17조', note: '같은 지역 15일 초과 체재' });
    const meal = MEAL[grade];
    if (meal === null) lines.push({ item: '식비 (임원 실비)', amount: 0, basis: '여비규정 별표1' });
    else {
      lines.push({ item: `식비 ${fullDays}일 × ${won(meal)}원`, amount: fullDays * meal, basis: '여비규정 제16조, 별표1' });
      if (longDays) lines.push({ item: `식비 ${longDays}일 × ${won(meal)}원 × 80%`, amount: eighty(longDays * meal), basis: '여비규정 제17조' });
    }
    const paid = Math.max(nights - free, 0);
    if (paid && grade === '임원') lines.push({ item: `숙박비 ${paid}박 (임원 실비)`, amount: paid * (spent ?? 0), basis: '여비규정 별표1' });
    else if (paid) {
      const cap = LODGING_CAP[region];
      const per = spent === null ? cap : Math.min(spent, cap);
      let note = spent === null ? '실제 금액을 몰라 상한액으로 가정' : '';
      if (spent !== null && spent > cap) {
        note = `실제 ${won(spent)}원 중 상한 ${won(cap)}원까지만 지급`;
        notes.push(`부득이하게 상한을 넘었다면 상한의 10분의 3(${won((cap * 3) / 10)}원)까지 추가 지급을 재신청할 수 있습니다 (별표1 비고4의2).`);
      }
      lines.push({ item: `숙박비 ${paid}박 × ${won(per)}원`, amount: paid * per, basis: `여비규정 제16조, 별표1 비고3 (${region} 상한 ${won(cap)}원)`, note });
    }
    if (free) lines.push({ item: `숙박비 미지출 ${free}박 × ${won(FREE_LODGING)}원`, amount: free * FREE_LODGING, basis: '여비규정 별표1 비고3①②' });
    if (transport && !car) lines.push({ item: '운임 (실비)', amount: transport, basis: '여비규정 제15조, 별표1' });
    if (car) {
      notes.push('공용차량을 이용하면 운임은 지급하지 않습니다 (제8조②).');
      if (transport) notes.push(`입력한 운임 ${won(transport)}원은 공용차량 이용으로 지급 대상이 아닙니다.`);
    }
    notes.push('운임·숙박비는 법인카드로 결제하고, 여행을 마친 다음 날부터 7일 이내에 정산을 요청해야 합니다 (제6조②③).');
  }
  return [
    `출장 구분: ${trip}`,
    ...lines.map((l) => `- ${l.item}: ${won(l.amount)}원 (${l.basis})${l.note ? ` — ${l.note}` : ''}`),
    `합계: ${won(lines.reduce((sum, l) => sum + l.amount, 0))}원`,
    ...notes.map((n) => `※ ${n}`),
  ].join('\n');
}
