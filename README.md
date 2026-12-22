# test

상황과 인물을 직접 적어서 시작하는 개인용 대화 페이지입니다.

- 새 대화에서 쓴 글이 그대로 프롬프트가 됩니다. 등장인물은 모두 성인이라는 전제로 시작합니다.
- 대화 화면의 ⓘ 버튼으로 쓴 내용과 모델에 들어간 프롬프트 전문을 다시 볼 수 있습니다.
- 대화는 사용자가 넣은 API 키로 Anthropic의 Claude가 만듭니다. 키와 대화 기록은 이 브라우저에만 저장됩니다.
- 빌드 단계가 없는 정적 페이지입니다. API 클라이언트는 [Anthropic TypeScript SDK](https://github.com/anthropics/anthropic-sdk-typescript) (Apache-2.0)입니다.
