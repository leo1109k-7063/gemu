#!/usr/bin/env python3
"""서울 맵 3D 아바타 — 상점 168종 스킨 전수 매핑 검사.

assets/js/avatar-parts.js 의 PARTS 각 슬롯 아이템 ID 168개가
assets/js/seoul-world/avatar3d.js 의 SKIN_DESCRIPTORS 에 모두 존재하는지 확인한다.
실행: python3 tools/seoul_skin_coverage_check.py
"""
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
PARTS_FILE = ROOT / "assets/js/avatar-parts.js"
DESC_FILE = ROOT / "assets/js/seoul-world/avatar3d.js"

SLOTS = ["face", "hair", "eyes", "mouth", "outfit", "acc", "hat", "pet", "aura", "bg"]


def parse_object_items(seg):
    """객체 본문에서 4칸 들여쓰기 키(`    key: {`)를 뽑는다."""
    return re.findall(r'^    ["\']?([A-Za-z0-9_]+)["\']?: \{', seg, flags=re.M)


def parse_parts():
    src = PARTS_FILE.read_text(encoding="utf-8")
    start = src.index("export const PARTS = {")
    end = src.index("// 저장된 값이 없거나", start)
    body = src[start + len("export const PARTS = {"):end]
    pos = [(m.group(1), m.start()) for m in re.finditer(r'^  (\w+): \{', body, flags=re.M)]
    out = {}
    for i, (slot, p) in enumerate(pos):
        e = pos[i + 1][1] if i + 1 < len(pos) else len(body)
        out[slot] = parse_object_items(body[p:e])
    return out


def parse_descriptors():
    src = DESC_FILE.read_text(encoding="utf-8")
    start = src.index("export const SKIN_DESCRIPTORS = {")
    end = src.index("\n};", start) + 3
    body = src[start + len("export const SKIN_DESCRIPTORS = {"):end]
    pos = [(m.group(1), m.start()) for m in re.finditer(r'^  (\w+): \{', body, flags=re.M)]
    out = {}
    for i, (slot, p) in enumerate(pos):
        e = pos[i + 1][1] if i + 1 < len(pos) else len(body)
        seg = body[p:e]
        seg = seg[seg.index('{') + 1:]  # 슬롯 자신의 키는 제외
        # 디스크립터는 한 줄에 여러 개를 쓸 수 있으므로 `id: {` 를 전부 찾는다 (디스크립터 안에 중첩 객체 없음)
        out[slot] = re.findall(r'([A-Za-z0-9_]+): \{', seg)
    return out


def main():
    parts = parse_parts()
    desc = parse_descriptors()
    total = 0
    missing = []
    print("=== 서울 3D 아바타 스킨 매핑 전수 검사 (168종) ===")
    for slot in SLOTS:
        ids = parts.get(slot, [])
        mapped = set(desc.get(slot, []))
        slot_missing = [i for i in ids if i not in mapped]
        extra = [i for i in mapped if i not in ids]
        total += len(ids)
        missing += [f"{slot}:{i}" for i in slot_missing]
        status = "OK " if not slot_missing and not extra else "FAIL"
        print(f"  [{status}] {slot:7s} 파츠 {len(ids):3d} · 매핑 {len(ids) - len(slot_missing):3d}" +
              (f" · 누락 {slot_missing}" if slot_missing else "") +
              (f" · 초과 {extra}" if extra else ""))
    print(f"\n총 아이템 {total}개 · 매핑 {total - len(missing)}개 · 미매핑 {len(missing)}건")
    if total != 168:
        print(f"경고: 파츠 수가 168이 아닙니다({total}). avatar-parts.js 변경 여부를 확인하세요.")
    if missing:
        print("미매핑 목록:", ", ".join(missing))
        return 1
    print("결과: 모든 상점 스킨이 3D 렌더러에 매핑되었습니다 (미매핑 0건).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
