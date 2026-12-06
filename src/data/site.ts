// 사이트 이름, 링크 등 한곳에서 바꾸는 설정
export const SITE = {
  name: 'MODEL DOCK',
  github: 'https://github.com/smvtr123123-cyber/model-hub',
  huggingface: '', // Hugging Face 계정을 만들면 'https://huggingface.co/<아이디>' 로 채우기 (비어 있으면 메뉴에서 숨김)
};

export const CATEGORIES: Record<string, { label: string; en: string }> = {
  base: { label: '베이스', en: 'BASE' },
  lab: { label: '체험', en: 'LAB' },
  code: { label: '코딩', en: 'CODE' },
  general: { label: '일반상식', en: 'GENERAL' },
  tax: { label: '세무·회계', en: 'TAX' },
  public: { label: '공공·행정', en: 'PUBLIC' },
  agent: { label: '에이전트', en: 'AGENT' },
  embed: { label: '검색·임베딩', en: 'EMBED' },
};

export const STATUS: Record<string, { label: string; cls: string }> = {
  released: { label: '공개', cls: 'st-released' },
  training: { label: '학습 중', cls: 'st-training' },
  planned: { label: '계획', cls: 'st-planned' },
};
