// "바로 대화"에서 고를 수 있는 모델. 첫 번째가 파인튜닝 모델, 두 번째가 그 원본이다.
export const CHAT_MODELS = [
  { id: 'ko-toolcall-4b', name: 'Ko-ToolCall-4B', ollama: 'hf.co/smjeong88/ko-toolcall-4b:Q4_K_M', toolsOnly: true },
  { id: 'base-qwen3-4b-instruct', name: 'Qwen3 4B (원본)', ollama: 'qwen3:4b-instruct', toolsOnly: false },
];
