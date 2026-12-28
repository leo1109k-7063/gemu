// 🔫 GTA5 총기 50종 카탈로그 — 7개 카테고리 · 영문/한글명 · 장탄수 · 연사속도 · 발사방식 · 장전방식 · 반동 · 무게 · 총구/탄창 오프셋 · 실물 참고 스펙
// fireMode: semi | auto | burst | bolt | pump | single | beam | rocket
// reload  : mag | tube | break | revolver | rocket | muzzle | cell

export const WEAPON_CATEGORIES = [
  { id: 'fist', ko: '맨손', en: 'Unarmed', icon: '✊' },
  { id: 'pistol', ko: '권총', en: 'Pistols', icon: '🔫' },
  { id: 'smg', ko: '기관단총', en: 'SMGs', icon: '💨' },
  { id: 'shotgun', ko: '샷건', en: 'Shotguns', icon: '💥' },
  { id: 'rifle', ko: '돌격소총', en: 'Assault Rifles', icon: '🎯' },
  { id: 'mg', ko: '기관총', en: 'Machine Guns', icon: '🔥' },
  { id: 'sniper', ko: '저격소총', en: 'Sniper Rifles', icon: '🎯' },
  { id: 'heavy', ko: '중화기', en: 'Heavy Weapons', icon: '🚀' },
];

export const CATEGORY_BY_ID = Object.fromEntries(WEAPON_CATEGORIES.map((c) => [c.id, c]));

// 헬퍼: 필수 기본값 채우기
function w(id, name, en, cat, o) {
  return {
    id, name, en, cat,
    ammo: 1, rpm: 300, fireMode: 'semi', reload: 'mag',
    recoil: 0.3, weight: 1.0, damage: 30, headMult: 2.0, range: 120,
    color: '#1b1e24',
    muzzleOffset: [0, 0, 0], magOffset: [0, -0.08, 0],
    // 파지/발사 연출 파라미터 (빌더가 없으면 기본값 사용)
    holdPose: null, // null 이면 카테고리 기본 포즈
    ejectScale: 1, pelletCount: 0, explosionRadius: 0, stun: false, beam: false,
    specs: { caliber: '', action: '', barrel: '', velocity: '', origin: '', note: '' },
    ...o,
  };
}

export const WEAPONS = [
  /* ==================== 권총 (12) ==================== */
  w('pistol', '피스톨', 'Pistol', 'pistol', {
    ammo: 12, rpm: 380, fireMode: 'semi', reload: 'mag', recoil: 0.24, weight: 0.71, damage: 26, headMult: 2.0,
    color: '#1c1f25',
    muzzleOffset: [0, 0, 0.19], magOffset: [0, -0.055, 0.01],
    specs: { caliber: '9×19mm', action: '스트라이커 파이어 반자동', barrel: '114mm', velocity: '375 m/s', origin: '오스트리아 · Glock 17 계열', note: 'GTA5 기본 지급 권총. 각진 폴리머 프레임과 사각 슬라이드.' },
  }),
  w('combat-pistol', '컴뱃 피스톨', 'Combat Pistol', 'pistol', {
    ammo: 12, rpm: 400, fireMode: 'semi', reload: 'mag', recoil: 0.27, weight: 0.74, damage: 30, headMult: 2.0,
    color: '#2a2d33',
    muzzleOffset: [0, 0, 0.2], magOffset: [0, -0.055, 0.01],
    specs: { caliber: '5.7×28mm', action: '단동식 반자동', barrel: '122mm', velocity: '650 m/s', origin: '벨기에 · FN Five-seveN 계열', note: '투톤 슬라이드와 각진 그립, 경량 고속탄.' },
  }),
  w('ap-pistol', 'AP 피스톨', 'AP Pistol', 'pistol', {
    ammo: 18, rpm: 600, fireMode: 'auto', reload: 'mag', recoil: 0.3, weight: 1.12, damage: 28, headMult: 1.8,
    color: '#15171c',
    muzzleOffset: [0, 0, 0.27], magOffset: [0, -0.13, 0.02],
    specs: { caliber: '9×19mm', action: '완전자동 · 3점 버스트', barrel: '156mm', velocity: '400 m/s', origin: '이탈리아 · Beretta 93R 계열', note: '긴 총열과 접이식 전방 그립, 연장 탄창.' },
  }),
  w('pistol-50', '피스톨 .50', 'Pistol .50', 'pistol', {
    ammo: 9, rpm: 260, fireMode: 'semi', reload: 'mag', recoil: 0.52, weight: 1.8, damage: 55, headMult: 2.5,
    color: '#9fa6ae',
    muzzleOffset: [0, 0, 0.27], magOffset: [0, -0.07, 0.01],
    specs: { caliber: '.50 AE', action: '가스 작동식 반자동', barrel: '152mm', velocity: '450 m/s', origin: '미국 · Desert Eagle 계열', note: '크롬 도금 대구경 권총. 두껍고 육중한 슬라이드.' },
  }),
  w('sns-pistol', 'SNS 피스톨', 'SNS Pistol', 'pistol', {
    ammo: 6, rpm: 300, fireMode: 'semi', reload: 'mag', recoil: 0.3, weight: 0.35, damage: 22, headMult: 2.0,
    color: '#3b3f46',
    muzzleOffset: [0, 0, 0.11], magOffset: [0, -0.045, 0.0],
    specs: { caliber: '.380 ACP', action: '더블 액션 반자동', barrel: '62mm', velocity: '245 m/s', origin: '미국 · S&W Bodyguard 계열', note: '초소형 단축 총열 권총. 각진 소형 슬라이드.' },
  }),
  w('heavy-pistol', '헤비 피스톨', 'Heavy Pistol', 'pistol', {
    ammo: 8, rpm: 300, fireMode: 'semi', reload: 'mag', recoil: 0.44, weight: 1.1, damage: 40, headMult: 2.2,
    color: '#2e3138',
    muzzleOffset: [0, 0, 0.22], magOffset: [0, -0.07, 0.01],
    specs: { caliber: '.45 ACP', action: '단동식 반자동', barrel: '127mm', velocity: '260 m/s', origin: '미국 · Colt M1911 계열', note: '가죽/우드 그립과 스틸 프레임의 클래식 대구경 권총.' },
  }),
  w('vintage-pistol', '빈티지 피스톨', 'Vintage Pistol', 'pistol', {
    ammo: 8, rpm: 280, fireMode: 'semi', reload: 'mag', recoil: 0.3, weight: 0.9, damage: 35, headMult: 2.2,
    color: '#5a4632',
    muzzleOffset: [0, 0, 0.2], magOffset: [0, -0.07, 0.0],
    specs: { caliber: '9mm Parabellum', action: '토글 잠금 반자동', barrel: '102mm', velocity: '350 m/s', origin: '독일 · Luger P08 계열', note: '우드 그립과 경사진 그립 각도, 둥근 슬라이드.' },
  }),
  w('marksman-pistol', '마크스맨 피스톨', 'Marksman Pistol', 'pistol', {
    ammo: 1, rpm: 40, fireMode: 'single', reload: 'break', recoil: 0.6, weight: 1.4, damage: 95, headMult: 2.5, range: 160,
    color: '#3a3d42',
    muzzleOffset: [0, 0, 0.42], magOffset: [0, 0, 0.05],
    specs: { caliber: '.44 Magnum', action: '브레이크액션 단발', barrel: '254mm', velocity: '400 m/s', origin: '미국 · Thompson/Center Contender 계열', note: '권총형 장총열 단발 사격총. 소형 스코프와 우드 포렌드.' },
  }),
  w('stun-gun', '스턴 건', 'Stun Gun', 'pistol', {
    ammo: 2, rpm: 90, fireMode: 'single', reload: 'cell', recoil: 0.08, weight: 0.32, damage: 12, headMult: 1, range: 22,
    stun: true, color: '#2b2e33',
    muzzleOffset: [0, 0, 0.12], magOffset: [0, -0.05, 0.0],
    specs: { caliber: '전기 충격 다트', action: '전자식 단발 · 에너지 셀', barrel: '—', velocity: '—', origin: '미국 · Taser X26 계열', note: '노란 LED 표시창과 전극 코일이 빛나는 테이저.' },
  }),
  w('heavy-revolver', '헤비 리볼버', 'Heavy Revolver', 'pistol', {
    ammo: 6, rpm: 140, fireMode: 'single', reload: 'revolver', recoil: 0.62, weight: 1.6, damage: 70, headMult: 2.4, range: 140,
    color: '#b9bec4',
    muzzleOffset: [0, 0, 0.31], magOffset: [0, -0.03, 0.03],
    specs: { caliber: '.44 Magnum', action: '더블 액션 리볼버', barrel: '165mm', velocity: '440 m/s', origin: '브라질 · Taurus Raging Bull 계열', note: '스테인리스 6연발 리볼버. 두꺼운 실린더와 방열 슈라우드.' },
  }),
  w('double-action-revolver', '더블 액션 리볼버', 'Double Action Revolver', 'pistol', {
    ammo: 6, rpm: 160, fireMode: 'single', reload: 'revolver', recoil: 0.55, weight: 1.05, damage: 65, headMult: 2.4, range: 120,
    color: '#4a3826',
    muzzleOffset: [0, 0, 0.26], magOffset: [0, -0.03, 0.03],
    specs: { caliber: '.45 Colt', action: '더블 액션 리볼버', barrel: '140mm', velocity: '300 m/s', origin: '미국 · S&W Schofield 계열', note: '서부시대식 우드 그립과 긴 총열, 노출 해머.' },
  }),
  w('flare-gun', '플레어 건', 'Flare Gun', 'pistol', {
    ammo: 1, rpm: 40, fireMode: 'single', reload: 'break', recoil: 0.35, weight: 0.5, damage: 20, headMult: 1, range: 90,
    firework: true, color: '#c9501e',
    muzzleOffset: [0, 0, 0.2], magOffset: [0, 0, 0],
    specs: { caliber: '12 Gauge 신호탄', action: '브레이크액션 단발', barrel: '152mm', velocity: '110 m/s', origin: '미국 · Orion 신호권총 계열', note: '주황색 폴리머 그립과 넓은 총구의 신호탄 발사기.' },
  }),

  /* ==================== 기관단총 (7) ==================== */
  w('micro-smg', '마이크로 SMG', 'Micro SMG', 'smg', {
    ammo: 16, rpm: 900, fireMode: 'auto', reload: 'mag', recoil: 0.3, weight: 3.5, damage: 19, headMult: 1.8, range: 90,
    color: '#1a1d22',
    muzzleOffset: [0, 0, 0.25], magOffset: [0, -0.15, 0.02],
    specs: { caliber: '9×19mm', action: '블로우백 완전자동', barrel: '260mm', velocity: '360 m/s', origin: '이스라엘 · IMI Uzi 계열', note: '그립 안에 탄창이 들어가는 컴팩트 Uzi.' },
  }),
  w('smg', 'SMG', 'SMG', 'smg', {
    ammo: 30, rpm: 700, fireMode: 'auto', reload: 'mag', recoil: 0.28, weight: 2.5, damage: 22, headMult: 1.8, range: 110,
    color: '#191c21',
    muzzleOffset: [0, 0, 0.42], magOffset: [0, -0.13, 0.08],
    specs: { caliber: '9×19mm', action: '롤러 지연 블로우백', barrel: '225mm', velocity: '400 m/s', origin: '독일 · HK MP5A3 계열', note: '곡형 탄창과 개머리판, 전형적인 MP5 실루엣.' },
  }),
  w('assault-smg', '어설트 SMG', 'Assault SMG', 'smg', {
    ammo: 30, rpm: 800, fireMode: 'auto', reload: 'mag', recoil: 0.26, weight: 2.5, damage: 24, headMult: 1.8, range: 120,
    color: '#202328',
    muzzleOffset: [0, 0, 0.5], magOffset: [0, 0.1, 0.02],
    specs: { caliber: '5.7×28mm', action: '블로우백 완전자동', barrel: '264mm', velocity: '715 m/s', origin: '벨기에 · FN P90 계열', note: '불펍 구조에 총열 위 수평 탄창이 특징.' },
  }),
  w('combat-pdw', '컴뱃 PDW', 'Combat PDW', 'smg', {
    ammo: 30, rpm: 750, fireMode: 'auto', reload: 'mag', recoil: 0.27, weight: 2.3, damage: 25, headMult: 1.8, range: 120,
    color: '#23262b',
    muzzleOffset: [0, 0, 0.44], magOffset: [0, -0.14, 0.06],
    specs: { caliber: '4.6×30mm', action: '가스 지연 블로우백', barrel: '180mm', velocity: '720 m/s', origin: '독일 · HK MP7A1 계열', note: '권총 크기 PDW, 접이식 전방 그립과 신축식 개머리판.' },
  }),
  w('machine-pistol', '머신 피스톨', 'Machine Pistol', 'smg', {
    ammo: 12, rpm: 900, fireMode: 'auto', reload: 'mag', recoil: 0.34, weight: 0.9, damage: 21, headMult: 1.8, range: 85,
    color: '#1b1e23',
    muzzleOffset: [0, 0, 0.21], magOffset: [0, -0.13, 0.01],
    specs: { caliber: '9×19mm', action: '블로우백 완전자동', barrel: '114mm', velocity: '375 m/s', origin: '오스트리아 · Glock 18C 계열', note: '권총 크기의 자동 사격기. 연장 탄창과 총구 보상기.' },
  }),
  w('mini-smg', '미니 SMG', 'Mini SMG', 'smg', {
    ammo: 20, rpm: 900, fireMode: 'auto', reload: 'mag', recoil: 0.3, weight: 1.6, damage: 20, headMult: 1.8, range: 85,
    color: '#22252a',
    muzzleOffset: [0, 0, 0.26], magOffset: [0, -0.12, 0.05],
    specs: { caliber: '.32 ACP', action: '블로우백 완전자동', barrel: '115mm', velocity: '320 m/s', origin: '체코 · Škorpion vz. 61 계열', note: '금속 접이식 개머리판과 긴 권총형 탄창.' },
  }),
  w('tactical-smg', '택티컬 SMG', 'Tactical SMG', 'smg', {
    ammo: 30, rpm: 800, fireMode: 'burst', reload: 'mag', recoil: 0.24, weight: 2.2, damage: 23, headMult: 1.8, range: 115,
    burstCount: 3, color: '#1d2025',
    muzzleOffset: [0, 0, 0.43], magOffset: [0, -0.13, 0.07],
    specs: { caliber: '9×19mm', action: '3점 버스트 · 완전자동', barrel: '190mm', velocity: '380 m/s', origin: '독일 · HK MP5K/MP9 계열', note: '레일·전방 그립·소염기가 붙은 현대식 전술 SMG.' },
  }),

  /* ==================== 샷건 (8) ==================== */
  w('pump-shotgun', '펌프 샷건', 'Pump Shotgun', 'shotgun', {
    ammo: 8, rpm: 70, fireMode: 'pump', reload: 'tube', recoil: 0.72, weight: 3.6, damage: 62, headMult: 1.5, range: 45,
    pelletCount: 8, color: '#5a3a22',
    muzzleOffset: [0, 0, 0.62], magOffset: [0, -0.04, 0.35],
    specs: { caliber: '12 Gauge', action: '펌프액션', barrel: '470mm', velocity: '400 m/s', origin: '미국 · Remington 870 계열', note: '우드 스톡·우드 펌프 포렌드의 클래식 산탄총.' },
  }),
  w('sawed-off-shotgun', '소드오프 샷건', 'Sawed-Off Shotgun', 'shotgun', {
    ammo: 2, rpm: 150, fireMode: 'pump', reload: 'break', recoil: 0.95, weight: 1.2, damage: 76, headMult: 1.4, range: 22,
    pelletCount: 7, color: '#4a3220',
    muzzleOffset: [0, 0, 0.32], magOffset: [0, 0, 0.05],
    specs: { caliber: '12 Gauge', action: '브레이크액션 더블배럴', barrel: '220mm', velocity: '300 m/s', origin: '미국 · 단축 더블배럴 계열', note: '총열과 개머리판을 잘라낸 우드 그립 단축 산탄총.' },
  }),
  w('assault-shotgun', '어설트 샷건', 'Assault Shotgun', 'shotgun', {
    ammo: 8, rpm: 180, fireMode: 'auto', reload: 'mag', recoil: 0.62, weight: 5.2, damage: 56, headMult: 1.5, range: 48,
    pelletCount: 8, color: '#1b1d22',
    muzzleOffset: [0, 0, 0.56], magOffset: [0, -0.17, 0.06],
    specs: { caliber: '12 Gauge', action: '가스 작동식 완전자동', barrel: '330mm', velocity: '350 m/s', origin: '미국 · AA-12 계열', note: '드럼형 탄창과 두꺼운 자동 사격 산탄총.' },
  }),
  w('bullpup-shotgun', '불펍 샷건', 'Bullpup Shotgun', 'shotgun', {
    ammo: 8, rpm: 110, fireMode: 'semi', reload: 'tube', recoil: 0.66, weight: 3.0, damage: 60, headMult: 1.5, range: 44,
    pelletCount: 8, color: '#272b2a',
    muzzleOffset: [0, 0, 0.58], magOffset: [0, -0.03, 0.1],
    specs: { caliber: '12 Gauge', action: '불펍 펌프액션', barrel: '470mm', velocity: '400 m/s', origin: '미국 · Kel-Tec KSG 계열', note: '탄창이 그립 뒤에 있는 불펍 산탄총, 하단 장전구 2열.' },
  }),
  w('heavy-shotgun', '헤비 샷건', 'Heavy Shotgun', 'shotgun', {
    ammo: 6, rpm: 120, fireMode: 'semi', reload: 'mag', recoil: 0.75, weight: 4.5, damage: 74, headMult: 1.5, range: 50,
    pelletCount: 9, color: '#2c2e32',
    muzzleOffset: [0, 0, 0.58], magOffset: [0, -0.15, 0.07],
    specs: { caliber: '12 Gauge 매그넘', action: '반자동 가스 작동', barrel: '360mm', velocity: '420 m/s', origin: '미국 · Browning Auto-5/ Saiga 계열', note: '대형 박스 탄창과 소염기가 달린 중량 산탄총.' },
  }),
  w('musket', '머스킷', 'Musket', 'shotgun', {
    ammo: 1, rpm: 25, fireMode: 'single', reload: 'muzzle', recoil: 0.8, weight: 4.5, damage: 110, headMult: 2.0, range: 140,
    pelletCount: 1, color: '#6a4524',
    muzzleOffset: [0, 0, 1.02], magOffset: [0, 0, 0.5],
    specs: { caliber: '.69 구경 활강', action: '전장식 플린트락', barrel: '1,040mm', velocity: '400 m/s', origin: '18세기 · Brown Bess 계열', note: '긴 우드 스톡과 플린트락, 전장식 꼬질대 장전.' },
  }),
  w('double-barrel-shotgun', '더블 배럴 샷건', 'Double Barrel Shotgun', 'shotgun', {
    ammo: 2, rpm: 200, fireMode: 'pump', reload: 'break', recoil: 0.9, weight: 3.4, damage: 78, headMult: 1.5, range: 36,
    pelletCount: 8, color: '#5c3c22',
    muzzleOffset: [0, 0, 0.68], magOffset: [0, 0, 0.15],
    specs: { caliber: '12 Gauge', action: '브레이크액션 사이드바이사이드', barrel: '710mm', velocity: '400 m/s', origin: '미국 · Stoeger Coach Gun 계열', note: '나란한 두 총열과 우드 개머리판.' },
  }),
  w('sweeper-shotgun', '스위퍼 샷건', 'Sweeper Shotgun', 'shotgun', {
    ammo: 20, rpm: 240, fireMode: 'auto', reload: 'mag', recoil: 0.48, weight: 6.0, damage: 48, headMult: 1.5, range: 42,
    pelletCount: 7, color: '#202327',
    muzzleOffset: [0, 0, 0.5], magOffset: [0, -0.19, 0.06],
    specs: { caliber: '12 Gauge', action: '가스 작동식 완전자동', barrel: '340mm', velocity: '360 m/s', origin: '러시아 · Saiga-12K 드럼 계열', note: '커다란 원형 드럼 탄창이 달린 자동 산탄총.' },
  }),

  /* ==================== 돌격소총 (8) ==================== */
  w('assault-rifle', '어설트 라이플', 'Assault Rifle', 'rifle', {
    ammo: 30, rpm: 600, fireMode: 'auto', reload: 'mag', recoil: 0.48, weight: 3.9, damage: 32, headMult: 2.1, range: 150,
    color: '#6b4526',
    muzzleOffset: [0, 0, 0.66], magOffset: [0, -0.13, 0.15],
    specs: { caliber: '7.62×39mm', action: '가스 작동식 회전 노리쇠', barrel: '415mm', velocity: '715 m/s', origin: '소련 · AK-47 계열', note: '우드 스톡·우드 핸드가드와 곡형 탄창의 AK.' },
  }),
  w('carbine-rifle', '카빈 라이플', 'Carbine Rifle', 'rifle', {
    ammo: 30, rpm: 650, fireMode: 'auto', reload: 'mag', recoil: 0.38, weight: 3.1, damage: 30, headMult: 2.1, range: 150,
    color: '#1a1c21',
    muzzleOffset: [0, 0, 0.62], magOffset: [0, -0.13, 0.13],
    specs: { caliber: '5.56×45mm NATO', action: '가스 직동식 회전 노리쇠', barrel: '368mm', velocity: '880 m/s', origin: '미국 · M4A1/AR-15 계열', note: '신축식 개머리판과 레일 핸드가드의 AR 카빈.' },
  }),
  w('advanced-rifle', '어드밴스드 라이플', 'Advanced Rifle', 'rifle', {
    ammo: 30, rpm: 650, fireMode: 'auto', reload: 'mag', recoil: 0.4, weight: 3.4, damage: 34, headMult: 2.1, range: 160,
    color: '#8a7654',
    muzzleOffset: [0, 0, 0.64], magOffset: [0, -0.14, 0.13],
    specs: { caliber: '5.56×45mm NATO', action: '가스 피스톤식 회전 노리쇠', barrel: '406mm', velocity: '880 m/s', origin: '미국 · Bushmaster ACR 계열', note: '탠 폴리머 바디와 접이식·신축 겸용 개머리판.' },
  }),
  w('special-carbine', '스페셜 카빈', 'Special Carbine', 'rifle', {
    ammo: 30, rpm: 650, fireMode: 'auto', reload: 'mag', recoil: 0.36, weight: 3.0, damage: 31, headMult: 2.1, range: 155,
    color: '#1e2126',
    muzzleOffset: [0, 0, 0.65], magOffset: [0, -0.13, 0.14],
    specs: { caliber: '5.56×45mm NATO', action: '가스 작동식 회전 노리쇠', barrel: '380mm', velocity: '920 m/s', origin: '독일 · HK G36C 계열', note: '상단 캐리핸들 레일과 접이식 스켈레톤 개머리판.' },
  }),
  w('bullpup-rifle', '불펍 라이플', 'Bullpup Rifle', 'rifle', {
    ammo: 30, rpm: 650, fireMode: 'auto', reload: 'mag', recoil: 0.42, weight: 3.4, damage: 35, headMult: 2.1, range: 155,
    color: '#2b3228',
    muzzleOffset: [0, 0, 0.7], magOffset: [0, -0.15, -0.08],
    specs: { caliber: '5.8×42mm', action: '가스 작동식 회전 노리쇠', barrel: '463mm', velocity: '930 m/s', origin: '중국 · QBZ-95 계열', note: '탄창이 방아쇠 뒤에 있는 불펍 소총, 일체형 캐리핸들.' },
  }),
  w('compact-rifle', '컴팩트 라이플', 'Compact Rifle', 'rifle', {
    ammo: 30, rpm: 620, fireMode: 'auto', reload: 'mag', recoil: 0.5, weight: 2.9, damage: 33, headMult: 2.1, range: 135,
    color: '#3a2a1c',
    muzzleOffset: [0, 0, 0.5], magOffset: [0, -0.13, 0.1],
    specs: { caliber: '7.62×39mm', action: '가스 작동식 회전 노리쇠', barrel: '290mm', velocity: '660 m/s', origin: '러시아 · AK-104 계열', note: '짧은 총열과 우드 핸드가드의 단축 AK.' },
  }),
  w('military-rifle', '밀리터리 라이플', 'Military Rifle', 'rifle', {
    ammo: 30, rpm: 600, fireMode: 'auto', reload: 'mag', recoil: 0.5, weight: 4.1, damage: 38, headMult: 2.1, range: 165,
    color: '#333a2b',
    muzzleOffset: [0, 0, 0.72], magOffset: [0, -0.14, 0.12],
    specs: { caliber: '7.62×51mm NATO', action: '롤러 지연식 반동 작동', barrel: '450mm', velocity: '790 m/s', origin: '독일 · HK G3/ CETME 계열', note: '전투용 우드/올리브 스톡과 단차 있는 리시버.' },
  }),
  w('heavy-rifle', '헤비 라이플', 'Heavy Rifle', 'rifle', {
    ammo: 30, rpm: 650, fireMode: 'auto', reload: 'mag', recoil: 0.56, weight: 4.6, damage: 45, headMult: 2.1, range: 175,
    color: '#7e6f52',
    muzzleOffset: [0, 0, 0.74], magOffset: [0, -0.15, 0.13],
    specs: { caliber: '7.62×51mm NATO', action: '가스 피스톤식 회전 노리쇠', barrel: '406mm', velocity: '870 m/s', origin: '벨기에 · FN SCAR-H 계열', note: '탠 대형 리시버와 두꺼운 7.62 탄창의 중화력 소총.' },
  }),

  /* ==================== 기관총 (4) ==================== */
  w('mg', 'MG', 'MG', 'mg', {
    ammo: 100, rpm: 650, fireMode: 'auto', reload: 'mag', recoil: 0.52, weight: 7.5, damage: 36, headMult: 2.0, range: 180,
    color: '#1c1f24',
    muzzleOffset: [0, 0, 0.78], magOffset: [0, -0.15, 0.1],
    specs: { caliber: '7.62×51mm NATO', action: '가스 작동식 오픈 볼트', barrel: '550mm', velocity: '840 m/s', origin: '미국 · M60 계열', note: '캔버스 탄띠 박스와 양각대가 달린 범용 기관총.' },
  }),
  w('combat-mg', '컴뱃 MG', 'Combat MG', 'mg', {
    ammo: 100, rpm: 700, fireMode: 'auto', reload: 'mag', recoil: 0.5, weight: 8.0, damage: 40, headMult: 2.0, range: 190,
    color: '#23262b',
    muzzleOffset: [0, 0, 0.82], magOffset: [0, -0.16, 0.1],
    specs: { caliber: '5.56×45mm NATO', action: '가스 작동식 오픈 볼트', barrel: '465mm', velocity: '915 m/s', origin: '벨기에 · FN Minimi M249 계열', note: '탄약 박스와 운반 손잡이, 열 차폐막이 있는 분대 지원 화기.' },
  }),
  w('gusenberg-sweeper', '구젠버그 스위퍼', 'Gusenberg Sweeper', 'mg', {
    ammo: 30, rpm: 600, fireMode: 'auto', reload: 'mag', recoil: 0.46, weight: 5.4, damage: 33, headMult: 2.0, range: 110,
    color: '#5e3d22',
    muzzleOffset: [0, 0, 0.6], magOffset: [0, -0.16, 0.1],
    specs: { caliber: '.45 ACP', action: '블로우백 · 전방 노리쇠', barrel: '267mm', velocity: '280 m/s', origin: '미국 · Thompson M1928 계열', note: '우드 스톡과 수직 전방 그립, 원형 드럼 탄창의 톰슨.' },
  }),
  w('unholy-hellbringer', '언홀리 헬브링거', 'Unholy Hellbringer', 'mg', {
    ammo: 30, rpm: 900, fireMode: 'auto', reload: 'cell', recoil: 0.3, weight: 6.5, damage: 30, headMult: 2.0, range: 150,
    beamPulse: true, color: '#131a1c',
    muzzleOffset: [0, 0, 0.7], magOffset: [0, -0.02, 0.15],
    specs: { caliber: '외계 에너지 코일', action: '연속 발사 레이저', barrel: '—', velocity: '광속', origin: 'GTA5 · 외계 무기', note: '초록빛 에너지 코일이 빛나는 외계 기관총. 셀 교체식.' },
  }),

  /* ==================== 저격소총 (4) ==================== */
  w('sniper-rifle', '스나이퍼 라이플', 'Sniper Rifle', 'sniper', {
    ammo: 10, rpm: 55, fireMode: 'bolt', reload: 'mag', recoil: 0.68, weight: 5.5, damage: 120, headMult: 2.0, range: 420,
    color: '#4c5637',
    muzzleOffset: [0, 0, 0.95], magOffset: [0, -0.09, 0.08],
    specs: { caliber: '.338 Lapua Magnum', action: '볼트액션', barrel: '660mm', velocity: '900 m/s', origin: '영국 · Accuracy International L96 계열', note: '올리브 그린 스톡과 대형 스코프, 볼트 손잡이.' },
  }),
  w('heavy-sniper', '헤비 스나이퍼', 'Heavy Sniper', 'sniper', {
    ammo: 10, rpm: 50, fireMode: 'bolt', reload: 'mag', recoil: 0.95, weight: 12.0, damage: 200, headMult: 2.0, range: 600,
    color: '#181a1e',
    muzzleOffset: [0, 0, 1.28], magOffset: [0, -0.12, 0.12],
    specs: { caliber: '.50 BMG', action: '반동 작동식 볼트', barrel: '737mm', velocity: '853 m/s', origin: '미국 · Barrett M82 계열', note: '대구경 .50 저격소총. 대형 총구 제동기와 양각대.' },
  }),
  w('marksman-rifle', '마크스맨 라이플', 'Marksman Rifle', 'sniper', {
    ammo: 8, rpm: 150, fireMode: 'semi', reload: 'mag', recoil: 0.5, weight: 4.5, damage: 72, headMult: 2.2, range: 300,
    color: '#2a2d2b',
    muzzleOffset: [0, 0, 0.82], magOffset: [0, -0.13, 0.1],
    specs: { caliber: '7.62×51mm NATO', action: '가스 작동식 반자동', barrel: '560mm', velocity: '850 m/s', origin: '미국 · Mk14 EBR 계열', note: '전술 조절식 개머리판과 권총 손잡이, 중형 스코프.' },
  }),
  w('precision-rifle', '프리시전 라이플', 'Precision Rifle', 'sniper', {
    ammo: 10, rpm: 50, fireMode: 'bolt', reload: 'mag', recoil: 0.72, weight: 6.5, damage: 135, headMult: 2.0, range: 480,
    color: '#1f2426',
    muzzleOffset: [0, 0, 1.0], magOffset: [0, -0.1, -0.02],
    specs: { caliber: '.338 Norma Magnum', action: '볼트액션 불펍', barrel: '690mm', velocity: '900 m/s', origin: '독일 · DSR-1 계열', note: '그립 뒤 탄창과 긴 총열의 불펍 정밀 저격소총.' },
  }),

  /* ==================== 중화기 (7) ==================== */
  w('rpg', 'RPG', 'RPG', 'heavy', {
    ammo: 1, rpm: 20, fireMode: 'rocket', reload: 'rocket', recoil: 1.0, weight: 7.0, damage: 300, headMult: 1, range: 250,
    explosionRadius: 9, color: '#3a3c2e', holdPose: 'shoulder',
    muzzleOffset: [0, 0, 0.72], magOffset: [0, 0, 0.55],
    specs: { caliber: '85mm 로켓탄', action: '무반동 로켓 발사기', barrel: '950mm', velocity: '115 m/s', origin: '소련 · RPG-7 계열', note: '우드 열 차폐막과 확대된 탄두, 어깨 견착식 로켓 발사기.' },
  }),
  w('grenade-launcher', '그레네이드 런처', 'Grenade Launcher', 'heavy', {
    ammo: 6, rpm: 60, fireMode: 'single', reload: 'revolver', recoil: 0.6, weight: 5.3, damage: 180, headMult: 1, range: 200,
    explosionRadius: 6.5, color: '#23262b',
    muzzleOffset: [0, 0, 0.36], magOffset: [0, -0.03, 0.1],
    specs: { caliber: '40mm 유탄', action: '리볼버식 6연발', barrel: '300mm', velocity: '76 m/s', origin: '남아프리카공화국 · Milkor MGL 계열', note: '커다란 회전식 6연발 실린더 유탄 발사기.' },
  }),
  w('minigun', '미니건', 'Minigun', 'heavy', {
    ammo: 200, rpm: 1200, fireMode: 'auto', reload: 'mag', recoil: 0.34, weight: 19.0, damage: 34, headMult: 2.0, range: 180,
    holdPose: 'minigun', color: '#22252a',
    muzzleOffset: [0, 0, 0.95], magOffset: [0, -0.22, 0.0],
    specs: { caliber: '7.62×51mm NATO', action: '전동 6총열 회전식', barrel: '560mm', velocity: '850 m/s', origin: '미국 · M134 Minigun 계열', note: '6개의 회전 총열과 탄약 박스, 힙파이어식 중기관총.' },
  }),
  w('firework-launcher', '파이어웍 런처', 'Firework Launcher', 'heavy', {
    ammo: 1, rpm: 20, fireMode: 'rocket', reload: 'muzzle', recoil: 0.5, weight: 2.5, damage: 40, headMult: 1, range: 160,
    firework: true, color: '#c22d22',
    muzzleOffset: [0, 0, 0.5], magOffset: [0, 0, 0.2],
    specs: { caliber: '폭죽 로켓', action: '전장식 발사관', barrel: '450mm', velocity: '90 m/s', origin: '미국 · 축하용 폭죽 발사기', note: '붉은 발사관에 금장 띠, 화려한 불꽃이 터지는 폭죽.' },
  }),
  w('homing-launcher', '호밍 런처', 'Homing Launcher', 'heavy', {
    ammo: 1, rpm: 20, fireMode: 'rocket', reload: 'rocket', recoil: 0.9, weight: 6.0, damage: 250, headMult: 1, range: 300,
    explosionRadius: 8, color: '#3d4433', holdPose: 'shoulder',
    muzzleOffset: [0, 0, 0.8], magOffset: [0, 0, 0.45],
    specs: { caliber: '72mm 유도탄', action: '적외선 유도 지대공 발사기', barrel: '1400mm', velocity: '120 m/s', origin: '러시아 · 9K38 Igla 계열', note: '긴 올리브 발사관과 조준경, 파란 추진제 탄두.' },
  }),
  w('railgun', '레일건', 'Railgun', 'heavy', {
    ammo: 1, rpm: 40, fireMode: 'beam', reload: 'cell', recoil: 0.9, weight: 8.0, damage: 400, headMult: 1, range: 500,
    beam: true, color: '#1b2330',
    muzzleOffset: [0, 0, 0.92], magOffset: [0, 0.03, 0.08],
    specs: { caliber: '전자기 가속 탄자', action: '레일건 · 축전 셀', barrel: '780mm', velocity: '2,500 m/s', origin: 'GTA5 · 실험용 전자기포', note: '두 개의 평행 레일과 푸른 발광 코일이 번쩍이는 고속 빔포.' },
  }),
  w('compact-grenade-launcher', '컴팩트 그레네이드 런처', 'Compact Grenade Launcher', 'heavy', {
    ammo: 4, rpm: 45, fireMode: 'single', reload: 'tube', recoil: 0.66, weight: 3.2, damage: 150, headMult: 1, range: 150,
    explosionRadius: 5.5, color: '#30352c',
    muzzleOffset: [0, 0, 0.34], magOffset: [0, -0.05, 0.15],
    specs: { caliber: '40mm 유탄', action: '단발 펌프식', barrel: '240mm', velocity: '76 m/s', origin: '미국 · China Lake 계열', note: '총열을 앞뒤로 미는 펌프식 단발 유탄 발사기.' },
  }),
];

export const WEAPON_BY_ID = Object.fromEntries(WEAPONS.map((x) => [x.id, x]));

export function weaponsByCategory(cat) {
  return WEAPONS.filter((x) => x.cat === cat);
}

export function weaponCategoryStats() {
  const out = {};
  for (const c of WEAPON_CATEGORIES) out[c.id] = c.id === 'fist' ? 0 : WEAPONS.filter((x) => x.cat === c.id).length;
  return out;
}

export const FIRE_MODE_LABEL = {
  semi: '반자동', auto: '완전자동', burst: '3점 버스트', bolt: '볼트액션', pump: '펌프액션', single: '단발', beam: '빔', rocket: '로켓',
};
export const RELOAD_MODE_LABEL = {
  mag: '탄창 교체', tube: '튜브 급탄', break: '브레이크 개방', revolver: '실린더 스윙', rocket: '탄두 장착', muzzle: '전장식 장전', cell: '셀 교체',
};
