/**
 * @mmlce/mme: BiNote 곡 파일(.mme)을 읽는 코드 (MIT).
 * 다른 프로그램이 BiNote 곡을 GPL 조건 없이 읽을 수 있게 따로 두었다. 의존이 없다.
 * 쓰기(저장)는 BiNote 앱(GPL-3.0-only) 쪽에 있다
 */
export * from "./types.js";
export { type Rat, ZERO, rat, add, cmp } from "./rat.js";
export { hexColor, trackColor } from "./color.js";
export { MME_FIELDS, unfoldExtras } from "./fields.js";
export {
  PROJECT_FORMAT,
  PROJECT_VERSION,
  PROJECT_MIN_READER,
  PROJECT_EXTENSION,
  PROJECT_EXTENSIONS,
  PROJECT_MIGRATIONS,
  isProjectFileName,
  looksLikeProject,
  migrateProject,
  readMme,
  mmeFromObject,
  ProjectError,
  type MmeFile,
  type MmeSnapshot,
  type MmeDiagnostic,
  type MmeReadResult,
  type MmeProfile,
  type MmeReadOptions,
  type ProjectEditor,
  type ProjectTemplateMark,
  type ProjectMigration,
} from "./read.js";
