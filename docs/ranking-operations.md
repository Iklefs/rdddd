# 단조 순위 운영 및 플레이어 복구

SolidJS와 Vite로 만든 룬의 연대기는 Supabase 서울 리전의 `rune-forge` 프로젝트를 사용합니다. 플레이어가 첫 방문에 입력한 닉네임은 게임과 순위에 표시됩니다. 게임 상태는 PostgreSQL에 저장되고, 브라우저 쿠키는 해당 플레이어의 세션을 이어주는 데 사용됩니다. [Supabase 프로젝트](https://supabase.com/dashboard/project/vjhkbevfpjymatmsvudv)

## 순위와 세션

- 순위는 단조에서 성공으로 달성한 최고 강화 단계 기준입니다. 같은 단계는 먼저 달성한 순서로 정렬합니다. 구매한 룬의 기존 단계는 집계 대상에서 제외합니다.
- 쿠키의 최대 유효기간은 365일입니다. 쿠키를 지우거나 다른 브라우저를 사용하면 시작 화면의 **기존 게임 복구**를 사용합니다. 첫 등록과 복구 직후에 표시되는 복구 확인 코드는 플레이어가 따로 보관합니다.
- 이전 버전에서 브라우저에 저장한 로컬 기록은 `VITE_RUNE_FORGE_OFFLINE=true`로 확인할 수 있습니다. 온라인 순위와 진행 기록은 서버에서 시작합니다.

## 관리자 복구

1. 플레이어에게 기존 닉네임과 복구 확인 코드를 받습니다. 확인 코드는 등록 또는 마지막 복구 시 발급된 32자리 영숫자 코드입니다.
2. 프로젝트의 [SQL Editor](https://supabase.com/dashboard/project/vjhkbevfpjymatmsvudv/sql/new)에서 아래 쿼리를 실행합니다. 닉네임은 허용된 문자만, 확인 코드는 16진수 32자리인지 확인한 후 입력합니다.

   ```sql
   select rune_forge_private.issue_recovery(
     '플레이어닉네임',
     '플레이어가 보관한 확인 코드'
   ) as activation_code;
   ```

3. 결과가 `null`이면 닉네임 또는 확인 코드가 일치하지 않습니다. 코드가 발급되면 해당 플레이어에게 비공개로 전달합니다.
4. 플레이어가 **기존 게임 복구**에 승인 코드를 입력합니다. 코드는 발급 후 15분 동안 한 번만 사용할 수 있습니다. 복구가 완료되면 이전 세션과 확인 코드는 무효화되고 새 확인 코드가 표시됩니다. 닉네임, 재화, 룬, 전시, 단조 기록, 순위는 같은 플레이어 기록에서 이어집니다.

쿠키와 복구 확인 코드를 모두 잃으면 이 방식으로 소유자를 확인할 수 없습니다.

## 환경변수와 GitHub Pages

| 설정 | 위치 |
| --- | --- |
| `VITE_SUPABASE_URL` | 로컬 `.env.local`, 프로덕션 `.env.production` |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | 로컬 `.env.local`, 프로덕션 `.env.production` |
| `VITE_RUNE_FORGE_OFFLINE` | 선택 설정. `true`면 로컬 기록 모드로 실행 |
| Supabase 서버 키 | Edge Function이 Supabase 런타임 환경에서 읽음 |

`.env.production`에는 브라우저용 프로젝트 URL과 공개 키가 들어 있습니다. 새 체크아웃에서는 `cp .env.production .env.local`로 같은 프로젝트에 연결해서 개발할 수 있습니다. `npm ci`, `npm test`, `npm run build` 순서로 검증하고 빌드합니다.

소스 브랜치는 `dev`입니다. GitHub Pages에 게시할 빌드 결과는 `gh-pages` 브랜치 루트에 둡니다. Pages를 활성화할 때 **Deploy from a branch → gh-pages → / (root)**를 선택합니다. [GitHub Pages 설정](https://github.com/Iklefs/rdddd/settings/pages)

## 보안 검증 범위

- 공개 API는 게임 동작만 받습니다. 강화 추첨, 재화 변경, 순위 계산은 서버에서 처리합니다. 동시 저장은 기록 버전으로 확인하며, 같은 요청을 다시 받으면 마지막 결과를 재사용합니다.
- 플레이어 테이블은 비공개 스키마에 두고 RLS를 적용했습니다. DB 권한 검사에서 일반 브라우저 역할의 직접 기록 변경 및 세션 전환, Edge Function 역할의 복구 승인 발급이 차단된 것을 확인했습니다.
- HTTPS에서 세션 쿠키에는 `__Host-`, `Secure`, `SameSite=Strict`를 적용합니다. GitHub Pages의 정적 프런트엔드는 JavaScript로 쿠키를 읽어 인증 요청을 만들기 때문에 프로덕션에 CSP를 적용해 인라인 스크립트와 외부 스크립트 로딩을 막습니다. Supabase에는 세션·복구 코드의 해시가 저장됩니다.
- 자동 테스트는 순위 산정, 중복 요청, 권한 분리, 복구 만료와 기존 세션 차단을 검증합니다. [테스트](../test/ranking.test.js) · [마이그레이션](../supabase/migrations/20261130042120_rune_forge_rankings.sql)
