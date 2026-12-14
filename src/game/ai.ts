import * as THREE from 'three';
import { AIRCRAFT_LIST } from './aircraftData';
import { CombatSystem } from './combat';
import { BossMeshBundle, createSDAircraftMesh, createSkyFortressBoss } from './models';
import { AircraftMeshBundle, TeamSide } from './types';
import { SkyWorld } from './world';

const RED_CALLSIGNS = [
  '레드폭스',
  '스카이울프',
  '썬더캣',
  '나이트크로우',
  '에이스바이퍼',
  '블랙호크',
];

const BLUE_CALLSIGNS = [
  '블루윙-1',
  '블루윙-2',
  '블루윙-3',
  '스카이엔젤',
  '골드버디',
];

export interface EnemyPlane {
  id: string;
  name: string;
  team: TeamSide;
  bundle: AircraftMeshBundle;
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  forward: THREE.Vector3;
  hp: number;
  maxHp: number;
  speed: number;
  turnRate: number;
  fireCooldown: number;
  evadeTimer: number;
  evadeDir: THREE.Vector3;
  hitRadius: number;
  scoreValue: number;
}

export interface BossTurret {
  id: string;
  mesh: THREE.Mesh;
  localOffset: THREE.Vector3;
  hp: number;
  maxHp: number;
  alive: boolean;
  fireCooldown: number;
}

export interface SkyFortressBoss {
  id: string;
  name: string;
  bundle: BossMeshBundle;
  position: THREE.Vector3;
  orbitAngle: number;
  hp: number;
  maxHp: number;
  turrets: BossTurret[];
  alive: boolean;
  hitRadius: number;
}

export class AIManager {
  public enemies: EnemyPlane[] = [];
  public boss: SkyFortressBoss | null = null;

  private scene: THREE.Scene;
  private nextEnemyId = 1;
  private tempQuat = new THREE.Quaternion();
  private tempMat = new THREE.Matrix4();
  private upVec = new THREE.Vector3(0, 1, 0);

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  public clear(): void {
    for (const e of this.enemies) {
      this.scene.remove(e.bundle.root);
    }
    this.enemies = [];
    if (this.boss) {
      this.scene.remove(this.boss.bundle.root);
      this.boss = null;
    }
  }

  public spawnEnemy(tierLevel: number, aroundPos?: THREE.Vector3, team: TeamSide = 'red'): EnemyPlane {
    const specIdx = Math.min(
      AIRCRAFT_LIST.length - 1,
      Math.max(0, Math.floor(Math.random() * (tierLevel + 1)))
    );
    const baseSpec = AIRCRAFT_LIST[specIdx];
    const spec =
      team === 'blue'
        ? { ...baseSpec, primaryColor: 0x0ea5e9, secondaryColor: 0xe0f2fe, accentColor: 0x38bdf8 }
        : baseSpec;

    const bundle = createSDAircraftMesh(spec, team === 'red');

    const angle = Math.random() * Math.PI * 2;
    const dist = team === 'blue' ? 95 + Math.random() * 120 : 230 + Math.random() * 240;
    const base = aroundPos ?? new THREE.Vector3(0, 110, 0);
    const pos = new THREE.Vector3(
      THREE.MathUtils.clamp(base.x + Math.cos(angle) * dist, -580, 580),
      85 + Math.random() * 115,
      THREE.MathUtils.clamp(base.z + Math.sin(angle) * dist, -580, 580)
    );

    bundle.root.position.copy(pos);
    this.scene.add(bundle.root);

    const maxHp = 52 + tierLevel * 18;
    const num = this.nextEnemyId++;
    const id = `${team}-${num}`;
    const names = team === 'blue' ? BLUE_CALLSIGNS : RED_CALLSIGNS;
    const name = names[(num - 1) % names.length];

    const plane: EnemyPlane = {
      id,
      name,
      team,
      bundle,
      position: pos,
      velocity: new THREE.Vector3(0, 0, -45),
      forward: new THREE.Vector3(0, 0, -1),
      hp: maxHp,
      maxHp,
      speed: 46 + tierLevel * 4.5 + Math.random() * 6,
      turnRate: 1.65 + tierLevel * 0.14,
      fireCooldown: 1.0 + Math.random() * 1.4,
      evadeTimer: 0,
      evadeDir: new THREE.Vector3(1, 0.2, 0),
      hitRadius: 5.5,
      scoreValue: 150 + tierLevel * 50,
    };

    this.enemies.push(plane);
    return plane;
  }

  public spawnBoss(wave: number): SkyFortressBoss {
    if (this.boss) {
      this.scene.remove(this.boss.bundle.root);
    }
    const bundle = createSkyFortressBoss();
    const pos = new THREE.Vector3(0, 175, -240);
    bundle.root.position.copy(pos);
    this.scene.add(bundle.root);

    const turretMaxHp = 110 + wave * 25;
    const turrets: BossTurret[] = bundle.turretMeshes.map((mesh, idx) => ({
      id: `boss-turret-${idx}`,
      mesh,
      localOffset: bundle.turretLocalOffsets[idx].clone(),
      hp: turretMaxHp,
      maxHp: turretMaxHp,
      alive: true,
      fireCooldown: 1.0 + idx * 0.65,
    }));

    const maxHp = 650 + wave * 180;
    this.boss = {
      id: 'boss-core',
      name: `하늘요새 골드타이탄 Mk.${Math.max(1, Math.floor(wave / 3))}`,
      bundle,
      position: pos,
      orbitAngle: 0,
      hp: maxHp,
      maxHp,
      turrets,
      alive: true,
      hitRadius: 19,
    };
    return this.boss;
  }

  public removeEnemy(index: number): void {
    const e = this.enemies[index];
    if (!e) return;
    this.scene.remove(e.bundle.root);
    this.enemies.splice(index, 1);
  }

  public destroyBoss(): void {
    if (!this.boss) return;
    this.scene.remove(this.boss.bundle.root);
    this.boss.alive = false;
    this.boss = null;
  }

  public getTargetWorldPosition(id: string): THREE.Vector3 | null {
    for (const e of this.enemies) {
      if (e.id === id) return e.position.clone();
    }
    if (this.boss && this.boss.alive) {
      if (this.boss.id === id) return this.boss.position.clone();
      for (const t of this.boss.turrets) {
        if (t.alive && t.id === id) {
          return t.mesh.getWorldPosition(new THREE.Vector3());
        }
      }
    }
    return null;
  }

  public update(
    dt: number,
    playerPos: THREE.Vector3,
    world: SkyWorld,
    combat: CombatSystem
  ): void {
    for (const e of this.enemies) {
      // Find nearest opposing target
      let targetPos = playerPos;
      if (e.team === 'blue') {
        let bestDist = Infinity;
        let found: THREE.Vector3 | null = null;
        for (const other of this.enemies) {
          if (other.team === 'red') {
            const d = e.position.distanceTo(other.position);
            if (d < bestDist) {
              bestDist = d;
              found = other.position;
            }
          }
        }
        targetPos = found ?? playerPos.clone().add(new THREE.Vector3(35, 10, -40));
      } else {
        // Red plane chooses nearest between player and blue wingmen
        let bestDist = e.position.distanceTo(playerPos);
        targetPos = playerPos;
        for (const other of this.enemies) {
          if (other.team === 'blue') {
            const d = e.position.distanceTo(other.position);
            if (d < bestDist) {
              bestDist = d;
              targetPos = other.position;
            }
          }
        }
      }

      const toTarget = targetPos.clone().sub(e.position);
      const dist = toTarget.length();
      const dirToTarget = dist > 0.1 ? toTarget.clone().normalize() : new THREE.Vector3(0, 0, -1);

      let desiredDir = dirToTarget;
      if (e.evadeTimer > 0) {
        e.evadeTimer -= dt;
        desiredDir = e.evadeDir;
      } else if (dist < 62) {
        e.evadeTimer = 1.8 + Math.random() * 1.3;
        e.evadeDir
          .set(Math.random() - 0.5, 0.25 + Math.random() * 0.35, Math.random() - 0.5)
          .normalize();
        desiredDir = e.evadeDir;
      }

      const groundY = world.getTerrainHeightAt(e.position.x, e.position.z);
      const aiMaxAlt = world.currentMap === 'toyroom' ? 275 : 295;
      if (e.position.y < groundY + 38) {
        desiredDir = desiredDir.clone().add(new THREE.Vector3(0, 0.9, 0)).normalize();
      } else if (e.position.y > aiMaxAlt - 25) {
        desiredDir = desiredDir.clone().add(new THREE.Vector3(0, -1.1, 0)).normalize();
      }
      if (Math.hypot(e.position.x, e.position.z) > world.arenaRadius * 0.8) {
        desiredDir = new THREE.Vector3(-e.position.x, 130 - e.position.y, -e.position.z).normalize();
      }

      e.forward.lerp(desiredDir, Math.min(1, e.turnRate * dt)).normalize();
      e.velocity.copy(e.forward).multiplyScalar(e.speed);
      e.position.addScaledVector(e.velocity, dt);
      // Hard clamp AI altitude well below player's ceiling so enemies never escape into space
      e.position.y = THREE.MathUtils.clamp(e.position.y, groundY + 26, aiMaxAlt);

      e.bundle.root.position.copy(e.position);
      const lookTarget = e.position.clone().add(e.forward);
      this.tempMat.lookAt(e.position, lookTarget, this.upVec);
      this.tempQuat.setFromRotationMatrix(this.tempMat);
      e.bundle.root.quaternion.slerp(this.tempQuat, Math.min(1, dt * 8));

      if (e.bundle.propeller) {
        e.bundle.propeller.rotation.z += dt * 36;
      }
      for (const flame of e.bundle.afterburners) {
        flame.scale.setScalar(0.85 + Math.random() * 0.35);
      }

      // Fire at opposing target
      e.fireCooldown -= dt;
      if (e.fireCooldown <= 0 && dist < 260 && dist > 30) {
        const alignment = e.forward.dot(dirToTarget);
        if (alignment > 0.87) {
          const aimJitter = new THREE.Vector3(
            (Math.random() - 0.5) * 0.06,
            (Math.random() - 0.5) * 0.06,
            (Math.random() - 0.5) * 0.06
          );
          combat.spawnMachineGun(
            e.position.clone().addScaledVector(e.forward, 4),
            dirToTarget.clone().add(aimJitter).normalize(),
            e.team === 'blue' ? 'ally' : 'enemy',
            e.team === 'blue' ? 9 : 7,
            220
          );
          e.fireCooldown = 0.55 + Math.random() * 0.55;
        }
      }
    }

    // Update Sky Fortress Boss
    if (this.boss && this.boss.alive) {
      const b = this.boss;
      b.orbitAngle += dt * 0.12;
      const orbitR = 230;
      const targetX = Math.cos(b.orbitAngle) * orbitR;
      const targetZ = Math.sin(b.orbitAngle) * orbitR;
      const targetY = 175 + Math.sin(b.orbitAngle * 2.5) * 20;

      const prevPos = b.position.clone();
      b.position.set(targetX, targetY, targetZ);
      b.bundle.root.position.copy(b.position);

      const moveDir = b.position.clone().sub(prevPos);
      if (moveDir.lengthSq() > 0.0001) {
        b.bundle.root.lookAt(b.position.clone().add(moveDir));
      }

      for (const rotor of b.bundle.rotors) {
        rotor.rotation.y += dt * 11;
      }
      b.bundle.coreMesh.rotation.y += dt * 2.4;
      b.bundle.coreMesh.rotation.x += dt * 1.5;

      const enraged = b.hp < b.maxHp * 0.5;
      if (enraged) {
        (b.bundle.coreMesh.material as THREE.MeshBasicMaterial).color.setHex(0xff2a5f);
      }

      for (const turret of b.turrets) {
        if (!turret.alive) continue;
        turret.fireCooldown -= dt;
        if (turret.fireCooldown <= 0) {
          const turretWorldPos = turret.mesh.getWorldPosition(new THREE.Vector3());
          const toPlayer = playerPos.clone().sub(turretWorldPos);
          if (toPlayer.length() < 460) {
            const dir = toPlayer.normalize();
            combat.spawnBossOrb(turretWorldPos, dir, 14);
            if (enraged) {
              // Phase 2 spread plasma burst!
              const side = new THREE.Vector3(-dir.z, 0, dir.x).normalize();
              combat.spawnBossOrb(turretWorldPos, dir.clone().addScaledVector(side, 0.14).normalize(), 12);
              combat.spawnBossOrb(turretWorldPos, dir.clone().addScaledVector(side, -0.14).normalize(), 12);
            }
          }
          turret.fireCooldown = enraged ? 1.5 + Math.random() * 0.7 : 2.1 + Math.random() * 1.1;
        }
      }
    }
  }
}
