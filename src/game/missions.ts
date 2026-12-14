export interface DailyMission {
  id: string;
  title: string;
  target: number;
  progress: number;
  rewardMoney: number;
  claimed: boolean;
}

export interface AchievementDef {
  id: string;
  title: string;
  desc: string;
  icon: string;
  rewardMoney: number;
}

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first_kill', title: '첫 격추', desc: '적기 1기 이상 격추', icon: '🎯', rewardMoney: 250 },
  { id: 'combo_ace', title: '연속 에이스', desc: '3연속 격추(TRIPLE KILL) 달성', icon: '🔥', rewardMoney: 400 },
  { id: 'balloon_pop', title: '풍선 사냥꾼', desc: '하늘 풍선 3개 이상 격파', icon: '🎈', rewardMoney: 300 },
  { id: 'boss_slayer', title: '거신 격침', desc: '하늘요새 골드타이탄 격파', icon: '🏆', rewardMoney: 800 },
  { id: 'collector', title: '격납고 컬렉터', desc: '전투기 4종 이상 보유', icon: '✈️', rewardMoney: 600 },
  { id: 'tutorial_grad', title: '정식 파일럿', desc: '비행 훈련 튜토리얼 수료', icon: '🎓', rewardMoney: 500 },
];

export function getTodayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

export function createDefaultDailyMissions(): DailyMission[] {
  return [
    { id: 'daily_kills', title: '적기 5기 격추하기', target: 5, progress: 0, rewardMoney: 350, claimed: false },
    { id: 'daily_rings', title: '황금 스카이 링 2회 통과', target: 2, progress: 0, rewardMoney: 300, claimed: false },
    { id: 'daily_special', title: '특수 무장(미사일/공뢰/핵) 3회 사용', target: 3, progress: 0, rewardMoney: 350, claimed: false },
    { id: 'daily_win', title: '아무 전투 모드 1회 승리', target: 1, progress: 0, rewardMoney: 500, claimed: false },
  ];
}
