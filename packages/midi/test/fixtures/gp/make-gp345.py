# 직접 만든 gp3·gp4·gp5 시험 파일. PyGuitarPro(LGPL-3.0, 개발 도구로만 쓰고 앱에 넣지 않음): pip install pyguitarpro
import guitarpro as gp
from guitarpro import models as m
for ver, ext in (((3, 0, 0), 'gp3'), ((4, 0, 6), 'gp4'), ((5, 1, 0), 'gp5')):
    s = m.Song(); s.title = 'Test'; s.tempo = 90
    t = s.tracks[0]; t.name = 'Guitar'; t.offset = 2  # 카포 2
    hdrs = s.measureHeaders
    while len(hdrs) < 4:
        h = m.MeasureHeader(number=len(hdrs) + 1, start=0); hdrs.append(h); t.measures.append(m.Measure(t, h))
    # 1~2마디 되돌이, 2마디는 첫 번째 끝, 3마디는 두 번째 끝
    hdrs[0].isRepeatOpen = True; hdrs[1].repeatAlternative = 1; hdrs[1].repeatClose = 1; hdrs[2].repeatAlternative = 2
    for mi, me in enumerate(t.measures):
        v = me.voices[0]
        for bi in range(4):
            b = m.Beat(v); b.duration = m.Duration(value=4); b.status = m.BeatStatus.normal
            n = m.Note(b); n.string = 1 + ((mi + bi) % 6); n.value = mi + bi; n.type = m.NoteType.normal
            if mi == 0 and bi == 1:
                n.effect.bend = m.BendEffect(type=m.BendType.bend, value=100, points=[m.BendPoint(0, 0), m.BendPoint(6, 4), m.BendPoint(12, 4)])
            if mi == 0 and bi == 2: n.effect.slides = [m.SlideType.shiftSlideTo]
            if mi == 0 and bi == 3: n.effect.hammer = True
            b.notes.append(n); v.beats.append(b)
    gp.write(s, f't.{ext}', version=ver)
