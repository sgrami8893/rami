// 설계도 같이 고치기 규칙(2026-12-04 사용자 동의): 화면·기능 파일을 바꾼 PR은 docs/blueprint.md도 같은 PR에서 고쳐요.
// 설계도와 상관없는 작은 수정은 PR 설명에 [설계도 무관] 을 적으면 빠져요.
export const SCREEN_DIRS = ['src/pages/', 'src/components/', 'src/layouts/', 'src/styles/', 'src/scripts/'];
export const BLUEPRINT = 'docs/blueprint.md';
export const SKIP_MARK = '[설계도 무관]';

export function checkBlueprint(files: string[], body: string | null | undefined) {
  const screen = files.filter((f) => SCREEN_DIRS.some((d) => f.startsWith(d)));
  if (screen.length === 0) return { ok: true, why: '화면·기능 파일을 안 바꿨어요', screen };
  if (files.includes(BLUEPRINT)) return { ok: true, why: '설계도도 같이 고쳤어요', screen };
  if ((body ?? '').includes(SKIP_MARK)) return { ok: true, why: `PR 설명에 ${SKIP_MARK} 표시가 있어요`, screen };
  return { ok: false, why: `화면·기능 파일 ${screen.length}개를 바꿨는데 ${BLUEPRINT}를 안 고쳤어요. 설계도 2·3·4장이나 '바뀐 기록'에 한 줄 더하거나, 설계도와 상관없는 작은 수정이면 PR 설명에 ${SKIP_MARK} 을 적어 주세요.`, screen };
}
