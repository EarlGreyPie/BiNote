import { describe, expect, it } from "vitest";
import { rat, type Rat } from "@mmlce/core";
import { readMusicXml } from "../src/index.js";

// 악상기호 굽기 (설계_악상기호_MusicXML_MIDI.md 묶음 A): 스타카토·악센트·쐐기·페달·알릴 기호
const key = (r: Rat) => `${r.n}/${r.d}`;

function score(measures: string, partName = "Piano"): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<score-partwise version="4.0"><part-list><score-part id="P1"><part-name>${partName}</part-name></score-part></part-list>
<part id="P1">${measures}</part></score-partwise>`;
}

/** divisions 4 = 4분음표 4칸 */
const head = `<attributes><divisions>4</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>`;
const note = (step: string, octave: number, duration: number, extra = "", notations = "") =>
  `<note><pitch><step>${step}</step><octave>${octave}</octave></pitch><duration>${duration}</duration>${extra}${notations ? `<notations>${notations}</notations>` : ""}</note>`;
const dyn = (mark: string) => `<direction><direction-type><dynamics><${mark}/></dynamics></direction-type></direction>`;
const wedge = (type: string) => `<direction><direction-type><wedge type="${type}"/></direction-type></direction>`;
const pedal = (type: string) => `<direction><direction-type><pedal type="${type}"/></direction-type></direction>`;

const notesOf = (xml: string, options?: Parameters<typeof readMusicXml>[1]) =>
  readMusicXml(xml, options).analysis.parts.flatMap((p) => p.notes.map((n) => `${key(n.start)} ${key(n.dur)} ${n.pitch} ${n.velocity}${n.hand ? ` hand ${key(n.hand)}` : ""}`));

describe("스타카토·악센트 굽기", () => {
  const xml = score(`<measure number="1">${head}
    ${note("C", 4, 4, "", "<articulations><staccato/></articulations>")}
    ${note("D", 4, 4, "", "<articulations><staccatissimo/></articulations>")}
    ${note("E", 4, 4, "", "<articulations><staccato/><tenuto/></articulations>")}
    ${note("F", 4, 4, "", "<articulations><accent/></articulations>")}
  </measure><measure number="2">
    ${note("G", 4, 4, "", "<articulations><strong-accent/></articulations>")}
    <note dynamics="60"><pitch><step>A</step><octave>4</octave></pitch><duration>4</duration><notations><articulations><accent/></articulations></notations></note>
    ${note("B", 4, 8, '<tie type="start"/>')}
  </measure><measure number="3">
    ${note("B", 4, 4, '<tie type="stop"/>', "<articulations><staccato/></articulations>")}
    ${note("C", 5, 1, "", "<articulations><staccatissimo/></articulations>")}
  </measure>`);

  it("스타카토 1/2, 스타카티시모 1/4, 포르타토 3/4, 악센트 +16, 마르카토 +32 (결정 6.5)", () => {
    const { analysis, report } = readMusicXml(xml, { shortest: rat(1, 64) });
    const notes = analysis.parts[0]!.notes.map((n) => `${key(n.start)} ${key(n.dur)} ${n.pitch} ${n.velocity}`);
    expect(notes).toEqual([
      "0/1 1/8 60 80",
      "1/4 1/16 62 80",
      "1/2 3/16 64 80",
      "3/4 1/4 65 96",
      "1/1 1/4 67 112",
      // 세기가 음에 적혀 있으면(재생값) 악센트를 다시 더하지 않는다
      "5/4 1/4 69 54",
      // 붙임줄은 마지막 토막(4분음표)만 줄인다: 2분 + 8분
      "3/2 5/8 71 80",
      // 가장 짧은 길이(1/64)보다 짧게 하지 않는다: 16분 스타카티시모 → 1/64
      "9/4 1/64 72 80",
    ]);
    expect(report.articulated).toBe(7);
  });

  it("끄면 적힌 길이·세기 그대로", () => {
    const { analysis, report } = readMusicXml(xml, { articulations: false });
    expect(analysis.parts[0]!.notes.map((n) => `${key(n.dur)} ${n.velocity}`)).toEqual(["1/4 80", "1/4 80", "1/4 80", "1/4 80", "1/4 80", "1/4 54", "3/4 80", "1/16 80"]);
    expect(report.articulated).toBe(0);
  });
});

describe("cresc./dim. 쐐기", () => {
  it("쐐기 안의 음은 시작 세기에서 다음 셈여림 기호까지 자리에 비례해 잇는다", () => {
    const xml = score(`<measure number="1">${head}${dyn("p")}${wedge("crescendo")}
      ${note("C", 4, 4)}${note("D", 4, 4)}${note("E", 4, 4)}${note("F", 4, 4)}
    </measure><measure number="2">${wedge("stop")}${dyn("f")}${note("G", 4, 16)}</measure>`);
    // p = 49, f = 96: 49, 61, 73, 84 (반올림), 그리고 f
    expect(notesOf(xml).map((n) => n.split(" ")[3])).toEqual(["49", "61", "73", "84", "96"]);
  });

  it("목표 셈여림이 없으면 한 단계(16) 올리고, 쐐기 뒤에도 그 세기를 둔다", () => {
    const xml = score(`<measure number="1">${head}${dyn("mf")}${note("C", 4, 4)}${wedge("diminuendo")}
      ${note("D", 4, 4)}${note("E", 4, 4)}${wedge("stop")}${note("F", 4, 4)}
    </measure>`);
    // mf = 80. 쐐기는 1/4 ~ 3/4: 80, 72 → 끝 64, 그 뒤 64
    expect(notesOf(xml).map((n) => n.split(" ")[3])).toEqual(["80", "80", "72", "64"]);
    expect(readMusicXml(xml).report.wedges).toBe(1);
  });

  it("음에 적힌 세기는 그대로", () => {
    const xml = score(`<measure number="1">${head}${dyn("p")}${wedge("crescendo")}
      ${note("C", 4, 8)}<note dynamics="40"><pitch><step>D</step><octave>4</octave></pitch><duration>4</duration></note>${wedge("stop")}${dyn("f")}${note("E", 4, 4)}
    </measure>`);
    expect(notesOf(xml).map((n) => n.split(" ")[3])).toEqual(["49", "36", "96"]);
  });
});

describe("서스테인 페달", () => {
  it("밟은 동안 끝나는 음은 뗄 때까지 늘이고 손으로 친 길이를 hand로 남긴다. 같은 높이를 다시 치면 거기까지", () => {
    const xml = score(`<measure number="1">${head}${pedal("start")}
      ${note("C", 3, 4)}${note("E", 4, 4)}${note("C", 3, 4)}<note><rest/><duration>4</duration></note>
    </measure><measure number="2">${pedal("stop")}${note("G", 4, 4)}<note><rest/><duration>12</duration></note></measure>`);
    expect(notesOf(xml)).toEqual([
      // 첫 C3은 다시 친 C3(1/2)까지
      "0/1 1/2 48 80 hand 1/4",
      "1/4 3/4 64 80 hand 1/4",
      "1/2 1/2 48 80 hand 1/4",
      "1/1 1/4 67 80",
    ]);
    expect(readMusicXml(xml).report.pedalNotes).toBe(3);
  });

  it("페달 바꿈(change) 자리에서 끝나는 음은 늘이지 않는다. 바꿈 뒤 음은 다음 뗌까지", () => {
    const xml = score(`<measure number="1">${head}${pedal("start")}
      ${note("C", 4, 2)}${note("D", 4, 6)}${pedal("change")}${note("E", 4, 4)}${note("F", 4, 4)}${pedal("stop")}
    </measure>`);
    expect(notesOf(xml)).toEqual(["0/1 1/2 60 80 hand 1/8", "1/8 3/8 62 80", "1/2 1/2 64 80 hand 1/4", "3/4 1/4 65 80"]);
  });

  it("큰보표 두 보표 모두에 걸고, <sound damper-pedal>도 같은 뜻으로 읽는다. 끝까지 떼지 않으면 곡 끝까지", () => {
    const xml = score(`<measure number="1"><attributes><divisions>4</divisions><staves>2</staves></attributes>
      <direction><direction-type><words>Ped.</words></direction-type><sound damper-pedal="yes"/></direction>
      ${note("C", 5, 4, "<staff>1</staff>")}<note><rest/><duration>12</duration><staff>1</staff></note>
      <backup><duration>16</duration></backup>
      ${note("C", 3, 8, "<staff>2</staff>")}<note><rest/><duration>8</duration><staff>2</staff></note>
    </measure>`);
    expect(notesOf(xml)).toEqual(["0/1 1/1 72 80 hand 1/4", "0/1 1/1 48 80 hand 1/2"]);
  });

  it("페달이 없으면 hand 없이 전과 같다", () => {
    const xml = score(`<measure number="1">${head}${note("C", 4, 4)}${note("D", 4, 12)}</measure>`);
    expect(notesOf(xml)).toEqual(["0/1 1/4 60 80", "1/4 3/4 62 80"]);
  });
});

describe("굽지 않는 기호는 자리와 함께 알린다", () => {
  it("꾸밈음·트릴·아르페지오·글리산도·늘임표·소스테누토 페달", () => {
    const xml = score(`<measure number="1">${head}
      <note><grace/><pitch><step>D</step><octave>4</octave></pitch><type>eighth</type></note>
      ${note("C", 4, 4, "", "<ornaments><trill-mark/></ornaments>")}
      ${note("E", 4, 4, "", "<arpeggiate/>")}${note("G", 4, 4, "<chord/>", "<arpeggiate/>")}
      ${note("F", 4, 4, "", '<glissando type="start"/>')}
      ${pedal("sostenuto")}${note("A", 4, 4, "", "<fermata/>")}
    </measure>`);
    const { analysis } = readMusicXml(xml);
    const losses = Object.fromEntries((analysis.losses ?? []).map((l) => [l.kind, `${l.count} ${l.at.map(key).join(",")}`]));
    expect(losses).toEqual({
      "xml-grace": "1 0/1",
      "xml-ornament": "1 0/1",
      // 화음 두 음의 아르페지오는 한 자리
      "xml-arpeggio": "2 1/4",
      "xml-glissando": "1 1/2",
      "xml-sostenuto": "1 3/4",
      "xml-fermata": "1 3/4",
    });
  });
});

describe("오선·TAB 두 보표에 같은 음 (Codex 지적)", () => {
  const tabHead = `<attributes><divisions>4</divisions><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>TAB</sign><line>5</line></clef></attributes>`;
  it("스타카토가 오선에만 있어도 중복음을 하나로 합친 뒤 줄인다", () => {
    const xml = score(`<measure number="1">${tabHead}
      ${note("E", 4, 4, "<staff>1</staff>", "<articulations><staccato/></articulations>")}
      <backup><duration>4</duration></backup>
      ${note("E", 4, 4, "<staff>2</staff>", "<technical><string>2</string><fret>5</fret></technical>")}
    </measure>`, "Guitar");
    expect(notesOf(xml).map((s) => s.split(" ").slice(0, 3).join(" "))).toEqual(["0/1 1/8 64"]);
  });
  it("스타카토가 TAB에만 있어도 합친 음에 건다", () => {
    const xml = score(`<measure number="1">${tabHead}
      ${note("E", 4, 4, "<staff>1</staff>")}
      <backup><duration>4</duration></backup>
      ${note("E", 4, 4, "<staff>2</staff>", "<technical><string>2</string><fret>5</fret></technical><articulations><staccato/></articulations>")}
    </measure>`, "Guitar");
    expect(notesOf(xml).map((s) => s.split(" ").slice(0, 3).join(" "))).toEqual(["0/1 1/8 64"]);
  });
});

