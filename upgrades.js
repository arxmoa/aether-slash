(() => {
  'use strict';

  const UPGRADES = [
    {
      id: 'echo',
      name: '유령 잔상',
      accent: '#22d3ee',
      maxLv: 4,
      desc(lv) {
        return `대시 궤적에 잔상이 남아 0.35초 뒤 재폭발 (${65 + lv * 25}% 피해)`;
      },
    },
    {
      id: 'lightning',
      name: '연쇄 번개',
      accent: '#a78bfa',
      maxLv: 4,
      desc(lv) {
        return `적 처치 시 주변 ${1 + lv}체에게 고압 전격 연쇄 (사거리 ${150 + lv * 28}px)`;
      },
    },
    {
      id: 'ricochet',
      name: '도탄 검기',
      accent: '#fbbf24',
      maxLv: 3,
      desc(lv) {
        return `대시 중 벽 도탄 +${lv}회 · 튕길 때마다 피해 +${35 + lv * 10}%`;
      },
    },
    {
      id: 'vortex',
      name: '중력 와류',
      accent: '#f472b6',
      maxLv: 3,
      desc(lv) {
        return `대시 종료 지점에 블랙홀 생성 · 반경 ${125 + lv * 32}px 적을 끌어모음`;
      },
    },
    {
      id: 'parry',
      name: '탄막 반사',
      accent: '#34d399',
      maxLv: 3,
      desc(lv) {
        return `베어낸 적 탄막을 유도 플라즈마(${100 + lv * 35}% 피해)로 반사`;
      },
    },
    {
      id: 'nova',
      name: '초신성 파동',
      accent: '#fb923c',
      maxLv: 4,
      desc(lv) {
        return `2연속 이상 처치 시 반경 ${115 + lv * 26}px 충격파 폭발`;
      },
    },
    {
      id: 'chrono',
      name: '시공 감속',
      accent: '#38bdf8',
      maxLv: 3,
      desc(lv) {
        return `조준 시 더 깊은 감속 + 베기 판정 폭 +${lv * 8}px · 집중 게이지 증가`;
      },
    },
    {
      id: 'aegis',
      name: '이지스 강화',
      accent: '#4ade80',
      maxLv: 3,
      desc(lv) {
        return `방어막 즉시 +1 복구 · 최대 방어막 ${3 + lv}칸 + 착지 무적 연장`;
      },
    },
  ];

  const FALLBACK_OVERCHARGE = {
    id: 'overcharge',
    name: '에테르 과충전',
    accent: '#fde047',
    maxLv: 99,
    desc() {
      return '모든 공격력 +20% · 방어막 1칸 복구 · 오버드라이브 +40%';
    },
  };

  function getById(id) {
    if (id === 'overcharge') return FALLBACK_OVERCHARGE;
    return UPGRADES.find((u) => u.id === id) || null;
  }

  function pickChoices(levels, count = 3, rng = Math.random) {
    const pool = UPGRADES.filter((u) => (levels[u.id] || 0) < u.maxLv);
    const shuffled = [...pool];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    const picked = shuffled.slice(0, count);
    while (picked.length < count) {
      picked.push(FALLBACK_OVERCHARGE);
    }
    return picked;
  }

  window.AetherUpgrades = {
    UPGRADES,
    getById,
    pickChoices,
  };
})();
