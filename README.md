# 룬의 연대기 · Rune Forge

룬을 강화하거나 판매해 성옥을 모으고, 유물을 구매해 위험을 조절하며, +10강 이상의 룬을 전시하는 브라우저 게임입니다.

## 실행

Node.js 20.19 이상인 20.x 또는 22.12 이상이 필요합니다.

```sh
npm ci
npm run dev
```

`npm test`로 게임 규칙을 검증합니다. `npm run build`는 `dist/`에 정적 사이트를 생성하고, `npm run preview`로 그 결과를 확인할 수 있습니다. 게임 진행은 같은 사이트 주소와 브라우저 프로필에서 이어집니다.

[시스템 분석 및 제작 의도 보고서](docs/rune-forge-report.md)
