// 테스트 전용 모듈 해석 훅
// Next.js 소스는 확장자 없는 import("./types")와 "@/..." 경로 별칭을 사용하므로,
// Node가 테스트에서 이를 찾을 수 있도록 .ts/.tsx 확장자와 src/ 경로를 보완해 준다.
import { registerHooks } from "node:module";
import { existsSync, statSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

const SRC_DIR = path.resolve(fileURLToPath(new URL("../../src/", import.meta.url)));
const CANDIDATE_SUFFIXES = ["", ".ts", ".tsx", "/index.ts", "/index.tsx"];

function findFile(basePath) {
  for (const suffix of CANDIDATE_SUFFIXES) {
    const p = basePath + suffix;
    if (existsSync(p) && statSync(p).isFile()) return p;
  }
  return null;
}

registerHooks({
  resolve(specifier, context, nextResolve) {
    let basePath = null;
    if (specifier.startsWith("@/")) {
      basePath = path.join(SRC_DIR, specifier.slice(2));
    } else if ((specifier.startsWith("./") || specifier.startsWith("../")) && context.parentURL?.startsWith("file:")) {
      basePath = path.resolve(path.dirname(fileURLToPath(context.parentURL)), specifier);
    }
    if (basePath) {
      const found = findFile(basePath);
      if (found) return nextResolve(pathToFileURL(found).href, context);
    }
    return nextResolve(specifier, context);
  },
});
