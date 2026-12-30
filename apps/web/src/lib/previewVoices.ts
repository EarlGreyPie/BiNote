/**
 * 건반 미리듣기에서 누른 건반 높이 → 음역에 맞춰 접어 신스로 보낸 높이. 뗄 때 보낸 높이로 끈다.
 * 여러 건반이 같은 높이로 접혀 울릴 수 있어, 그 높이로 울리는 건반이 남아 있으면 끄지 않는다
 */
export class PreviewVoices {
  private sent = new Map<number, number>();

  /**
   * pitch를 sent 높이로 낸다고 적고, 켜기 전에 끌 높이를 돌려준다. 같은 건반을 떼지 않고 다시 누르면
   * (트랙을 바꿔 다른 악기로 누르는 등) 앞에 보낸 높이를 먼저 끈다. 덮어쓰면 그 음이 꺼지지 않는다
   */
  press(pitch: number, sent: number): number[] {
    const off = this.sent.has(pitch) ? this.release(pitch) : [];
    this.sent.set(pitch, sent);
    return off;
  }

  /** 건반을 뗄 때 끌 높이. 적어 둔 것이 없으면 누른 높이 그대로 (전과 같이) */
  release(pitch: number): number[] {
    const sent = this.sent.get(pitch) ?? pitch;
    this.sent.delete(pitch);
    return [...this.sent.values()].includes(sent) ? [] : [sent];
  }
}

/**
 * 드럼 키트 미리듣기의 늦은 끄기. 키트 소리는 손을 떼도 울리다가 정한 시간 뒤에 꺼진다. 같은 높이를 그 전에 다시 치면
 * 앞 타격은 그 자리에서 끝나고(재생과 같다) 끄기도 새 타격에서 다시 센다. 앞 끄기를 신스에 예약해 두면 물릴 수 없어 새 타격까지 끊는다
 */
export class KitRings {
  private pending = new Map<number, ReturnType<typeof setTimeout>>();

  /** key를 켜기 전에: 이 높이로 아직 울리던 타격이 있으면 그 끄기를 물리고 true (지금 꺼야 한다) */
  take(key: number): boolean {
    const timer = this.pending.get(key);
    if (timer === undefined) return false;
    clearTimeout(timer);
    this.pending.delete(key);
    return true;
  }

  /** key를 켠 뒤에: seconds초 뒤에 off를 부른다 */
  ring(key: number, seconds: number, off: () => void): void {
    this.take(key);
    this.pending.set(key, setTimeout(() => {
      this.pending.delete(key);
      off();
    }, seconds * 1000));
  }

  /** 신스를 새로 만들 때: 남은 끄기를 모두 버린다 */
  clear(): void {
    for (const timer of this.pending.values()) clearTimeout(timer);
    this.pending.clear();
  }
}
