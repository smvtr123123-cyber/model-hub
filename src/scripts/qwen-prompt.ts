// 파인튜닝 모델에 보낼 글을 학습 때와 똑같은 형식으로 만든다.
// Hugging Face 에서 받은 GGUF 에는 Ollama 가 자체 Qwen3 템플릿을 붙인다. 학습한 형식과 달라서
// 도구 호출이 글로 새고 숙박비 같은 인자가 빠지므로, /api/chat 대신 완성된 글을 raw 로 보낸다.
export type Call = { function: { name: string; arguments: Record<string, unknown> | string } };
export type Message = { role: string; content: string; tool_calls?: Call[]; tool_name?: string };

/** 파이썬 json.dumps(ensure_ascii=False) 와 같은 모양: 쉼표와 쌍점 뒤에 한 칸을 둔다. */
function pythonJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(pythonJson).join(', ')}]`;
  if (value && typeof value === 'object') return `{${Object.entries(value).map(([k, v]) => `${JSON.stringify(k)}: ${pythonJson(v)}`).join(', ')}}`;
  return JSON.stringify(value);
}

export function qwenPrompt(messages: Message[], tools: unknown[]): string {
  const [first, ...others] = messages;
  let out = `<|im_start|>system\n${first.content}\n\n# Tools\n\nYou may call one or more functions to assist with the user query.\n\nYou are provided with function signatures within <tools></tools> XML tags:\n<tools>`;
  for (const tool of tools) out += `\n${pythonJson(tool)}`;
  out += '\n</tools>\n\nFor each function call, return a json object with function name and arguments within <tool_call></tool_call> XML tags:\n<tool_call>\n{"name": <function-name>, "arguments": <args-json-object>}\n</tool_call><|im_end|>\n';
  others.forEach((m, i) => {
    if (m.role === 'tool') {
      if (others[i - 1]?.role !== 'tool') out += '<|im_start|>user';
      out += `\n<tool_response>\n${m.content}\n</tool_response>`;
      if (others[i + 1]?.role !== 'tool') out += '<|im_end|>\n';
      return;
    }
    out += `<|im_start|>${m.role}\n${m.content}`;
    (m.tool_calls ?? []).forEach((call, n) => {
      const { name, arguments: args } = call.function;
      out += `${n || m.content ? '\n' : ''}<tool_call>\n{"name": "${name}", "arguments": ${typeof args === 'string' ? args : pythonJson(args)}}\n</tool_call>`;
    });
    out += '<|im_end|>\n';
  });
  return `${out}<|im_start|>assistant\n`;
}

/** 모델이 쓴 글에서 도구 호출을 떼어 낸다. 읽을 수 없는 호출은 오류로 알린다. */
export function splitCalls(text: string): Message {
  const calls: Call[] = [];
  const content = text.replace(/<tool_call>([\s\S]*?)(?:<\/tool_call>|$)/g, (_, body: string) => {
    let call;
    try {
      call = JSON.parse(body);
    } catch {
      throw new Error(`모델이 도구를 잘못된 형식으로 불렀습니다: ${body.trim().slice(0, 200)}`);
    }
    calls.push({ function: { name: String(call?.name), arguments: call?.arguments ?? {} } });
    return '';
  });
  return { role: 'assistant', content: content.trim(), ...(calls.length ? { tool_calls: calls } : {}) };
}
