import { MapId, SaveData } from './types';

export interface LeaderboardEntry {
  rank: number;
  nickname: string;
  exp: number;
  totalKills: number;
  bestScore: number;
  selectedAircraftId: string;
}

export interface RoomSummary {
  roomCode: string;
  hostName: string;
  mapId: MapId;
  mode: string;
  playerCount: number;
  maxPlayers: number;
  status: 'waiting' | 'playing';
}

export async function loginPilot(save: SaveData): Promise<{ ok: boolean; userId?: string }> {
  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: save.userId,
        nickname: save.nickname,
        exp: save.exp,
        wingMoney: save.wingMoney,
        totalKills: save.totalKills,
        bestScore: save.bestScore,
        selectedAircraftId: save.selectedAircraftId,
      }),
    });
    const data = await res.json();
    if (data?.ok && data.user?.id) {
      return { ok: true, userId: data.user.id };
    }
    return { ok: false };
  } catch {
    return { ok: false };
  }
}

export async function syncProfileToServer(save: SaveData): Promise<void> {
  if (!save.userId) return;
  try {
    await fetch('/api/profile/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: save.userId,
        nickname: save.nickname,
        exp: save.exp,
        wingMoney: save.wingMoney,
        totalKills: save.totalKills,
        bestScore: save.bestScore,
        selectedAircraftId: save.selectedAircraftId,
      }),
    });
  } catch {
    // offline fallback stays in localStorage
  }
}

export async function fetchLeaderboard(): Promise<LeaderboardEntry[]> {
  try {
    const res = await fetch('/api/leaderboard');
    const data = await res.json();
    return Array.isArray(data.leaderboard) ? data.leaderboard : [];
  } catch {
    return [];
  }
}

export async function fetchOpenRooms(): Promise<RoomSummary[]> {
  try {
    const res = await fetch('/api/rooms');
    const data = await res.json();
    return Array.isArray(data.rooms) ? data.rooms : [];
  } catch {
    return [];
  }
}
