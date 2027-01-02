import { emptySong, INSTRUMENTS, rat, type Note, type Player, type Song, type Track } from "@mmlce/core";

/** 앱에서 악기를 골랐을 때처럼 번호까지 */
const instrumentRef = (canonical: string) => {
  const program = INSTRUMENTS.find((i) => i.id === canonical)?.program;
  return { canonical, ...(program !== undefined ? { program } : {}) };
};

/**
 * 곡 전체 계획 시험용으로 만든 합주곡 (정해진 난수로 음을 놓는다): 피아노 악보 둘(6 + 6트랙), 류트 3트랙(하나는 한도를 넘는다), 바이올린, 큰북(한도를 넘는다).
 * 피아노 둘은 네 마디마다 번갈아 연주하고 가끔 겹친다
 */
export function ensembleSong(bars = 48): Song {
  let seed = 7;
  const next = (n: number) => ((seed = (seed * 48271) % 2147483647) >> 8) % n;
  const players: Player[] = [
    { id: "p1", name: "피아노 (1)", instrument: instrumentRef("piano") },
    { id: "p2", name: "피아노 (2)", instrument: instrumentRef("piano") },
    { id: "l", name: "류트", instrument: instrumentRef("lute") },
    { id: "v", name: "바이올린", instrument: instrumentRef("violin") },
    { id: "d", name: "큰북", instrument: instrumentRef("bass-drum") },
  ];
  const SCALE = [0, 2, 4, 5, 7, 9, 11];
  const track = (id: string, playerId: string, name: string, notes: Note[]): Track => ({ id, playerId, name, color: "", role: "free", mute: false, solo: false, spelling: {}, notes });
  /** 16분음표 sizes개씩 채운다. plays가 아닌 마디는 쉰다 */
  const line = (id: string, low: number, sizes: readonly number[], plays: (bar: number) => boolean, volumes = 4): Note[] => {
    const notes: Note[] = [];
    for (let at = 0; at < bars * 16; ) {
      const left = 16 - (at % 16);
      const size = Math.min(sizes[next(sizes.length)]!, left);
      if (plays(Math.floor(at / 16)) && next(12) > 0) notes.push({ id: `${id}.${at}`, start: rat(at, 16), dur: rat(size, 16), pitch: low + SCALE[next(7)]!, vol: 9 + next(volumes), tie: "none" });
      at += size;
    }
    return notes;
  };
  const LOWS = [72, 67, 60, 55, 48, 36];
  const pianos = ["p1", "p2"].flatMap((p, k) => LOWS.map((low, i) => track(`${p}${i}`, p, `피아노 ${i + 1}`, line(`${p}${i}`, low, i < 2 ? [2, 4] : [4, 8], (bar) => Math.floor(bar / 4) % 2 === k || bar % 8 === 3))));
  const drum: Note[] = Array.from({ length: bars * 16 }, (_, i) => i)
    .filter((i) => i % 4 === 0 || i % 2 === 0 || next(20) < 19)
    .map((i) => ({ id: `d.${i}`, start: rat(i, 16), dur: rat(1, 32), pitch: 60, vol: i % 16 === 0 ? 13 : i % 4 < 2 ? 9 : 12, tie: "none" }));
  return {
    ...emptySong({ title: "합주 예", author: "EarlGreyPie", profileId: "mobile" }),
    players,
    tracks: [
      ...pianos,
      track("l0", "l", "류트 1", line("l0", 60, [1], () => true, 6)),
      track("l1", "l", "류트 2", line("l1", 55, [4, 8], () => true)),
      track("l2", "l", "류트 3", line("l2", 48, [8, 16], () => true)),
      track("v0", "v", "바이올린", line("v0", 72, [2, 4, 8], () => true)),
      track("d0", "d", "큰북", drum),
    ],
  };
}
