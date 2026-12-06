# MODEL DOCK

한국어 도메인 특화 소형 모델 허브. GitHub에 push하면 Netlify가 자동으로 빌드·배포합니다.
모델 파일은 Hugging Face / Ollama 레지스트리에 있고, 이 사이트는 **바로장착**(브라우저 → 내 PC Ollama `/api/pull`)과 **원본보기**(Hugging Face 링크)를 제공합니다.

## 실행
```powershell
npm install
npm run dev      # http://localhost:4321
npm run build    # dist/ 생성 (Netlify가 하는 일과 동일)
```

## 모델 추가하기
`models/<이름>.yaml` 파일 하나를 추가하면 목록 카드와 상세 페이지가 자동으로 생깁니다. 필드 설명은 `src/content.config.ts` 참고.
공개할 때는 `status: released`, `ollama`, `huggingface` 값을 채우면 바로장착 버튼이 켜집니다.

## 구조
| 경로 | 내용 |
|---|---|
| `models/*.yaml` | 모델 정보 (사이트의 데이터) |
| `src/pages/index.astro` | 메인 (히어로, 모델 목록, 바로장착 안내, 로드맵) |
| `src/pages/models/[id].astro` | 논문형 모델 상세 페이지 |
| `src/scripts/dock.ts` | 바로장착: Ollama 감지, pull 진행률 스트리밍, 데이터셋 다운로드 |
| `src/scripts/hero3d.ts` | 히어로 3D 점 구름 (Canvas, 라이브러리 없음) |
| `src/data/site.ts` | 사이트 이름, 링크, 카테고리 |
| `netlify.toml` | Netlify 빌드 설정 |

## 배포 후 바로장착이 동작하려면 (사용자 PC)
Ollama는 허용된 사이트의 요청만 받습니다. localhost 개발 서버는 기본 허용이라 설정이 필요 없고,
배포 주소는 `OLLAMA_ORIGINS`에 넣은 뒤 Ollama를 재시작해야 합니다. 사이트의 "바로장착은 어떻게?" 섹션에 명령어가 있습니다.
