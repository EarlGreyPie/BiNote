/**
 * 템포·박자·마커·조표 창에서 바뀐 것만 고른다. undefined = 그대로, null = 지우기, 값 = 넣거나 고치기.
 * 그 자리에 없는 템포·박자는 지금 흐르는 값(before의 bpm·박자, 곡 처음은 기본 t120)과 다를 때만 넣는다
 * (값을 그대로 두고 적용해도 같은 템포·박자를 하나 더 적지 않는다).
 * 세 가지를 한 번에 바꿔도 실행 취소 한 칸이 되도록 앱이 이 결과를 한 명령으로 묶는다
 */
export interface EventChanges {
  readonly tempo?: number | null;
  readonly meter?: { readonly beats: number; readonly unit: number } | null;
  readonly marker?: string | null;
  /** 마커에서 악보책을 나눌지 (실험실 cutMarker). 마커를 지우면 없다 */
  readonly cut?: boolean;
  /** 나눌 자리에서 소리 지키기로 넘어갈지. 나눌 자리를 끄면 없다 (표시와 함께 떨어진다) */
  readonly pause?: boolean;
  /** 조표 (올림표 개수, 내림표면 음수) */
  readonly key?: number | null;
}

export function eventChanges(
  before: {
    readonly tempo: { readonly bpm: number; readonly here: boolean };
    readonly meter: { readonly beats: number; readonly unit: number; readonly here: boolean };
    readonly marker: { readonly text: string; readonly here: boolean; readonly cut?: boolean; readonly pause?: boolean };
    /** 이 자리(또는 앞)의 조표. 없으면 조표 칸이 없는 창 (타브 등) */
    readonly key?: { readonly fifths: number; readonly here: boolean };
  },
  on: { readonly tempo: boolean; readonly meter: boolean; readonly marker: boolean; readonly key?: boolean },
  value: { readonly bpm: number; readonly beats: number; readonly unit: number; readonly text: string; readonly fifths?: number; readonly cut?: boolean; readonly pause?: boolean },
): EventChanges {
  const out: { tempo?: number | null; meter?: { beats: number; unit: number } | null; marker?: string | null; cut?: boolean; pause?: boolean; key?: number | null } = {};
  if (on.tempo) {
    if (value.bpm !== before.tempo.bpm) out.tempo = value.bpm;
  } else if (before.tempo.here) out.tempo = null;
  if (on.meter) {
    if (value.beats !== before.meter.beats || value.unit !== before.meter.unit) out.meter = { beats: value.beats, unit: value.unit };
  } else if (before.meter.here) out.meter = null;
  const text = value.text.trim();
  if (on.marker) {
    if (!before.marker.here || text !== before.marker.text) out.marker = text;
    if (value.cut !== undefined && value.cut !== (before.marker.cut ?? false)) out.cut = value.cut;
    if (value.cut && value.pause !== undefined && value.pause !== (before.marker.pause ?? false)) out.pause = value.pause;
  } else if (before.marker.here) out.marker = null;
  if (before.key) {
    if (on.key) {
      if (value.fifths !== undefined && value.fifths !== before.key.fifths) out.key = value.fifths;
    } else if (before.key.here) out.key = null;
  }
  return out;
}
