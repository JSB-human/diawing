import * as THREE from 'three';
import { MapId } from './types';

export interface LobbyPlayer {
  id: string;
  name: string;
  aircraftId: string;
  team: 'blue' | 'red';
  ready: boolean;
  isHost: boolean;
  hp: number;
  maxHp: number;
  kills: number;
}

export interface LobbyRoomState {
  roomCode: string;
  hostId: string;
  hostName: string;
  mapId: MapId;
  mode: string;
  status: 'waiting' | 'playing';
  players: LobbyPlayer[];
}

export interface RemotePlayerState {
  id: string;
  name: string;
  aircraftId: string;
  team: 'blue' | 'red';
  targetPos: THREE.Vector3;
  targetQuat: THREE.Quaternion;
  hp: number;
  maxHp: number;
  boosting: boolean;
}

export interface ChatMessage {
  fromId: string;
  fromName: string;
  text: string;
}

export interface NetworkCallbacks {
  onConnected: (myId: string, room: LobbyRoomState) => void;
  onDisconnected: () => void;
  onRoomUpdate: (room: LobbyRoomState) => void;
  onMatchStart: (mapId: MapId, mode: string, room: LobbyRoomState) => void;
  onPlayerJoin: (id: string, name: string, aircraftId: string) => void;
  onPlayerLeave: (id: string, name: string) => void;
  onPlayerState: (state: RemotePlayerState) => void;
  onRemoteShoot: (fromId: string, kind: 'mg' | 'homing' | 'rocket', origin: THREE.Vector3, dir: THREE.Vector3) => void;
  onTakeDamage: (fromId: string, fromName: string, damage: number, newHp: number) => void;
  onKillFeed: (killerName: string, victimName: string) => void;
  onChat: (msg: ChatMessage) => void;
}

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  public myId: string | null = null;
  public roomCode = 'SKY-1';
  public connected = false;
  public roomState: LobbyRoomState | null = null;
  private callbacks: NetworkCallbacks;

  constructor(callbacks: NetworkCallbacks) {
    this.callbacks = callbacks;
  }

  public connect(
    roomCode: string,
    nickname: string,
    aircraftId: string,
    options?: { mapId?: MapId; maxHp?: number; autoStart?: boolean }
  ): void {
    this.disconnect();
    this.roomCode = roomCode.trim().toUpperCase() || 'SKY-1';
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws`;

    try {
      const ws = new WebSocket(url);
      this.ws = ws;

      ws.onopen = () => {
        this.connected = true;
        ws.send(
          JSON.stringify({
            type: 'join',
            roomCode: this.roomCode,
            name: nickname,
            aircraftId,
            mapId: options?.mapId ?? 'tropical',
            maxHp: options?.maxHp ?? 130,
            autoStart: Boolean(options?.autoStart),
          })
        );
      };

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data as string);
          if (msg.type === 'welcome' && msg.room) {
            this.myId = msg.id;
            this.roomState = msg.room;
            this.callbacks.onConnected(msg.id, msg.room);
            for (const p of msg.room.players as LobbyPlayer[]) {
              if (p.id !== msg.id) {
                this.callbacks.onPlayerJoin(p.id, p.name, p.aircraftId);
              }
            }
          } else if (msg.type === 'roomUpdate' && msg.room) {
            this.roomState = msg.room;
            this.callbacks.onRoomUpdate(msg.room);
          } else if (msg.type === 'matchStart' && msg.room) {
            this.roomState = msg.room;
            this.callbacks.onMatchStart(msg.mapId as MapId, msg.mode, msg.room);
          } else if (msg.type === 'join') {
            this.callbacks.onPlayerJoin(msg.id, msg.name, msg.aircraftId);
          } else if (msg.type === 'leave') {
            this.callbacks.onPlayerLeave(msg.id, msg.name);
          } else if (msg.type === 'state') {
            this.callbacks.onPlayerState({
              id: msg.id,
              name: msg.name,
              aircraftId: msg.aircraftId,
              team: msg.team || 'red',
              targetPos: new THREE.Vector3(msg.pos[0], msg.pos[1], msg.pos[2]),
              targetQuat: new THREE.Quaternion(msg.quat[0], msg.quat[1], msg.quat[2], msg.quat[3]),
              hp: msg.hp,
              maxHp: msg.maxHp,
              boosting: Boolean(msg.boosting),
            });
          } else if (msg.type === 'shoot') {
            this.callbacks.onRemoteShoot(
              msg.id,
              msg.kind,
              new THREE.Vector3(msg.origin[0], msg.origin[1], msg.origin[2]),
              new THREE.Vector3(msg.dir[0], msg.dir[1], msg.dir[2])
            );
          } else if (msg.type === 'damage') {
            this.callbacks.onTakeDamage(msg.fromId, msg.fromName, msg.damage, msg.newHp);
          } else if (msg.type === 'killFeed') {
            this.callbacks.onKillFeed(msg.killerName, msg.victimName);
          } else if (msg.type === 'chat') {
            this.callbacks.onChat({ fromId: msg.fromId, fromName: msg.fromName, text: msg.text });
          }
        } catch {
          // ignore
        }
      };

      ws.onclose = () => {
        this.connected = false;
        this.myId = null;
        this.roomState = null;
        this.callbacks.onDisconnected();
      };

      ws.onerror = () => {
        this.connected = false;
      };
    } catch {
      this.connected = false;
    }
  }

  public disconnect(): void {
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
    this.connected = false;
    this.myId = null;
    this.roomState = null;
  }

  public setReady(ready: boolean): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ type: 'ready', ready }));
  }

  public updateRoomConfig(mapId: MapId): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ type: 'roomConfig', mapId }));
  }

  public requestStartMatch(): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ type: 'startMatch' }));
  }

  public sendChat(text: string): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ type: 'chat', text }));
  }

  public sendState(
    pos: THREE.Vector3,
    quat: THREE.Quaternion,
    hp: number,
    maxHp: number,
    boosting: boolean
  ): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(
      JSON.stringify({
        type: 'state',
        pos: [Number(pos.x.toFixed(1)), Number(pos.y.toFixed(1)), Number(pos.z.toFixed(1))],
        quat: [
          Number(quat.x.toFixed(3)),
          Number(quat.y.toFixed(3)),
          Number(quat.z.toFixed(3)),
          Number(quat.w.toFixed(3)),
        ],
        hp,
        maxHp,
        boosting,
      })
    );
  }

  public sendShoot(kind: 'mg' | 'homing' | 'rocket', origin: THREE.Vector3, dir: THREE.Vector3): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(
      JSON.stringify({
        type: 'shoot',
        kind,
        origin: [origin.x, origin.y, origin.z],
        dir: [dir.x, dir.y, dir.z],
      })
    );
  }

  public sendHit(targetId: string, damage: number): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ type: 'hit', targetId, damage }));
  }
}
