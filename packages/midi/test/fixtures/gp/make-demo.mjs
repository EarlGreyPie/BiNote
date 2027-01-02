// 시험용 demo.gp 만들기: 글(alphaTex)로 적은 악보를 alphaTab의 저장 기능으로 기타 프로 7 파일로 쓴다. 만드는 법은 README.md
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

// alphaTab은 웹 앱의 의존성이다
const { importer, exporter, Settings } = await import(new URL("../../../../../apps/web/node_modules/@coderline/alphatab/dist/alphaTab.core.mjs", import.meta.url).href);
const tex = `\\title "시험 곡 (직접 만듦)" \\artist "EarlGreyPie" \\tempo 96
\\track "Acoustic" \\staff{tabs} \\tuning (E4 B3 G3 D3 A2 D2) \\capo 2 \\instrument 25
\\ro \\section "A" 0.6{lr}.8 2.4{lr}.8 (2.3{lr} 3.2{lr}).8 2.4{lr}.8 0.5{lr}.8 2.4{lr}.8 (2.3{lr} 0.1{lr}).8 2.4{lr}.8 |
3.5{lr}.8 0.4{lr}.8 (0.3{lr} 1.2{lr}).8 0.4{lr}.8 3.5{lr}.8 0.4{lr}.8 (0.3{lr} 3.1{lr}).8 0.4{lr}.8 |
\\ae 1 \\rc 2 0.6.8 2.4.8 (2.3 3.2).8 2.4.8 2.2{h}.8 3.2.8 2.3{sl}.8 4.3.8 |
\\ae 2 (0.6 2.4 2.3 3.2).2 12.1{nh}.4 12.2{nh}.4 |
\\section "B" \\tempo 112 3.6{pm}.8 3.6{pm}.8 x.6.8 3.6{pm}.8 (5.5 5.4).4 (3.5 3.4).4 |
(0.6 0.5 0.4 2.3 3.2 2.1).1
\\track "Lead" \\staff{tabs} \\tuning (E4 B3 G3 D3 A2 E2) \\instrument 27
r.1 | r.1 | r.2 7.2{b (0 4)}.4 5.2.4 | 7.3{v}.2 r.2 | 10.2{b (0 4 0)}.4 8.2{h}.8 10.2.8 7.3{sl}.4 9.3{b (0 2)}.4 | 7.3{v}.1
\\track "Bass" \\staff{tabs} \\tuning (G2 D2 A1 E1) \\instrument 33
0.3.2 0.3.4 2.3.4 | 3.3.2 3.3.4 0.3.4 | 0.3.2 2.3.2 | 0.3.1 | 3.4.4 3.4.4 5.3.4 3.3.4 | 0.3.1
`;
const imp = new importer.AlphaTexImporter(); imp.initFromString(tex, new Settings());
writeFileSync(fileURLToPath(new URL("demo.gp", import.meta.url)), new exporter.Gp7Exporter().export(imp.readScore(), new Settings()));
