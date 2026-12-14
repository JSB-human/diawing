import * as THREE from 'three';
import { createAirMineMesh, createPickupMesh } from './models';

export interface Projectile {
  mesh: THREE.Mesh;
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  owner: 'player' | 'ally' | 'enemy';
  kind: 'mg' | 'homing' | 'rocket' | 'bossOrb' | 'nuke';
  damage: number;
  life: number;
  targetId?: string;
  turnSpeed?: number;
}

export interface AirMine {
  mesh: THREE.Group;
  position: THREE.Vector3;
  life: number;
  armTimer: number;
}

export interface Shockwave {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  maxScale: number;
}

export interface Particle {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  life: number;
  maxLife: number;
  growRate: number;
}

export type PickupKind = 'repair' | 'homing' | 'triple' | 'boost';

export interface PickupItem {
  id: number;
  kind: PickupKind;
  mesh: THREE.Group;
  position: THREE.Vector3;
  life: number;
}

export class CombatSystem {
  public projectiles: Projectile[] = [];
  public particles: Particle[] = [];
  public pickups: PickupItem[] = [];
  public airMines: AirMine[] = [];
  public shockwaves: Shockwave[] = [];

  private scene: THREE.Scene;
  private nextPickupId = 1;

  // Shared geometries & materials for high performance
  private mgGeo = new THREE.CylinderGeometry(0.14, 0.14, 2.8, 5);
  private missileGeo = new THREE.ConeGeometry(0.45, 2.4, 6);
  private orbGeo = new THREE.SphereGeometry(1.4, 8, 8);
  private particleGeo = new THREE.IcosahedronGeometry(1, 0);

  private playerMgMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  private enemyMgMat = new THREE.MeshBasicMaterial({ color: 0xff4d6d });
  private homingMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
  private rocketMat = new THREE.MeshBasicMaterial({ color: 0xc084fc });
  private bossOrbMat = new THREE.MeshBasicMaterial({ color: 0xff2a5f });

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.mgGeo.rotateX(Math.PI / 2);
    this.missileGeo.rotateX(-Math.PI / 2);
  }

  public clear(): void {
    for (const p of this.projectiles) this.scene.remove(p.mesh);
    for (const pt of this.particles) this.scene.remove(pt.mesh);
    for (const pk of this.pickups) this.scene.remove(pk.mesh);
    for (const m of this.airMines) this.scene.remove(m.mesh);
    for (const sw of this.shockwaves) this.scene.remove(sw.mesh);
    this.projectiles = [];
    this.particles = [];
    this.pickups = [];
    this.airMines = [];
    this.shockwaves = [];
  }

  public spawnMachineGun(
    origin: THREE.Vector3,
    direction: THREE.Vector3,
    owner: 'player' | 'ally' | 'enemy',
    damage: number,
    speed = 290
  ): void {
    const mesh = new THREE.Mesh(
      this.mgGeo,
      owner === 'enemy' ? this.enemyMgMat : this.playerMgMat
    );
    mesh.position.copy(origin);
    mesh.lookAt(origin.clone().add(direction));
    this.scene.add(mesh);

    this.projectiles.push({
      mesh,
      position: origin.clone(),
      velocity: direction.clone().normalize().multiplyScalar(speed),
      owner,
      kind: 'mg',
      damage,
      life: 1.8,
    });
  }

  public spawnHomingMissile(
    origin: THREE.Vector3,
    direction: THREE.Vector3,
    owner: 'player' | 'ally' | 'enemy',
    targetId: string | undefined,
    damage = 58
  ): void {
    const mesh = new THREE.Mesh(this.missileGeo, this.homingMat);
    mesh.position.copy(origin);
    mesh.lookAt(origin.clone().add(direction));
    this.scene.add(mesh);

    this.projectiles.push({
      mesh,
      position: origin.clone(),
      velocity: direction.clone().normalize().multiplyScalar(155),
      owner,
      kind: 'homing',
      damage,
      life: 5.5,
      targetId,
      turnSpeed: 4.8,
    });
  }

  public spawnTripleRocket(
    origin: THREE.Vector3,
    forward: THREE.Vector3,
    right: THREE.Vector3,
    owner: 'player' | 'ally' | 'enemy',
    damage = 34
  ): void {
    const spreads = [-0.075, 0, 0.075];
    for (const s of spreads) {
      const dir = forward.clone().addScaledVector(right, s).normalize();
      const mesh = new THREE.Mesh(this.missileGeo, this.rocketMat);
      mesh.position.copy(origin).addScaledVector(right, s * 18);
      mesh.lookAt(mesh.position.clone().add(dir));
      this.scene.add(mesh);

      this.projectiles.push({
        mesh,
        position: mesh.position.clone(),
        velocity: dir.multiplyScalar(220),
        owner,
        kind: 'rocket',
        damage,
        life: 2.6,
      });
    }
  }

  public spawnBossOrb(origin: THREE.Vector3, direction: THREE.Vector3, damage = 18): void {
    const mesh = new THREE.Mesh(this.orbGeo, this.bossOrbMat);
    mesh.position.copy(origin);
    this.scene.add(mesh);

    this.projectiles.push({
      mesh,
      position: origin.clone(),
      velocity: direction.clone().normalize().multiplyScalar(125),
      owner: 'enemy',
      kind: 'bossOrb',
      damage,
      life: 4.5,
    });
  }

  public spawnNukeMissile(origin: THREE.Vector3, direction: THREE.Vector3): void {
    const mesh = new THREE.Mesh(
      new THREE.ConeGeometry(0.95, 4.2, 8),
      new THREE.MeshBasicMaterial({ color: 0xfacc15 })
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.copy(origin);
    mesh.lookAt(origin.clone().add(direction));
    this.scene.add(mesh);

    this.projectiles.push({
      mesh,
      position: origin.clone(),
      velocity: direction.clone().normalize().multiplyScalar(135),
      owner: 'player',
      kind: 'nuke',
      damage: 280,
      life: 3.5,
    });
  }

  public spawnAirMine(position: THREE.Vector3): void {
    const mesh = createAirMineMesh();
    mesh.position.copy(position);
    this.scene.add(mesh);
    this.airMines.push({
      mesh,
      position: position.clone(),
      life: 24,
      armTimer: 0.4,
    });
  }

  public spawnShockwave(position: THREE.Vector3, maxScale = 95, color = 0xfef08a): void {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(1, 18, 14),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.65,
        wireframe: false,
      })
    );
    mesh.position.copy(position);
    this.scene.add(mesh);
    this.shockwaves.push({ mesh, life: 0.9, maxLife: 0.9, maxScale });
  }

  public spawnContrailDot(position: THREE.Vector3, color = 0xffffff): void {
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.55,
    });
    const mesh = new THREE.Mesh(this.particleGeo, mat);
    mesh.position.copy(position);
    mesh.scale.setScalar(0.28);
    this.scene.add(mesh);
    this.particles.push({
      mesh,
      velocity: new THREE.Vector3(0, 0, 0),
      life: 0.52,
      maxLife: 0.52,
      growRate: 0.5,
    });
  }

  public spawnMuzzleFlash(position: THREE.Vector3): void {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xfff59d,
      transparent: true,
      opacity: 0.95,
    });
    const mesh = new THREE.Mesh(this.particleGeo, mat);
    mesh.position.copy(position);
    mesh.scale.setScalar(0.75);
    this.scene.add(mesh);
    this.particles.push({
      mesh,
      velocity: new THREE.Vector3(0, 0, 0),
      life: 0.06,
      maxLife: 0.06,
      growRate: 4.0,
    });
  }

  public spawnDebrisBurst(position: THREE.Vector3): void {
    const debrisCols = [0x334155, 0xef4444, 0xfacc15, 0xf97316];
    for (let i = 0; i < 8; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: debrisCols[i % debrisCols.length],
        transparent: true,
        opacity: 1,
      });
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.35, 1.4), mat);
      mesh.position.copy(position);
      mesh.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      this.scene.add(mesh);
      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * 65,
        10 + Math.random() * 35,
        (Math.random() - 0.5) * 65
      );
      this.particles.push({
        mesh,
        velocity: vel,
        life: 1.1,
        maxLife: 1.1,
        growRate: -0.35,
      });
    }
  }

  public spawnExplosion(position: THREE.Vector3, count = 16, scale = 1.6, colors = [0xffb703, 0xfb8500, 0xef4444, 0xffffff]): void {
    for (let i = 0; i < count; i++) {
      const color = colors[Math.floor(Math.random() * colors.length)];
      const mat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.95,
      });
      const mesh = new THREE.Mesh(this.particleGeo, mat);
      mesh.position.copy(position);
      const s = scale * (0.6 + Math.random() * 1.1);
      mesh.scale.setScalar(s);
      this.scene.add(mesh);

      const vel = new THREE.Vector3(
        Math.random() - 0.5,
        Math.random() - 0.5,
        Math.random() - 0.5
      )
        .normalize()
        .multiplyScalar(14 + Math.random() * 42 * (scale * 0.6));

      const maxLife = 0.45 + Math.random() * 0.55;
      this.particles.push({
        mesh,
        velocity: vel,
        life: maxLife,
        maxLife,
        growRate: 1.4,
      });
    }
  }

  public spawnSmokePuff(position: THREE.Vector3, color = 0xffffff, scale = 0.7): void {
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.65,
    });
    const mesh = new THREE.Mesh(this.particleGeo, mat);
    mesh.position.copy(position);
    mesh.scale.setScalar(scale);
    this.scene.add(mesh);

    this.particles.push({
      mesh,
      velocity: new THREE.Vector3(
        (Math.random() - 0.5) * 3,
        (Math.random() - 0.5) * 3,
        (Math.random() - 0.5) * 3
      ),
      life: 0.42,
      maxLife: 0.42,
      growRate: 1.8,
    });
  }

  public spawnPickup(position: THREE.Vector3, kind?: PickupKind): void {
    const kinds: PickupKind[] = ['repair', 'homing', 'triple', 'boost'];
    const chosen = kind ?? kinds[Math.floor(Math.random() * kinds.length)];
    const mesh = createPickupMesh(chosen);
    mesh.position.copy(position);
    this.scene.add(mesh);

    this.pickups.push({
      id: this.nextPickupId++,
      kind: chosen,
      mesh,
      position: position.clone(),
      life: 32,
    });
  }

  public update(
    dt: number,
    resolveTargetPos: (id: string) => THREE.Vector3 | null
  ): void {
    // Update projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
        continue;
      }

      if (p.kind === 'homing' && p.targetId) {
        const targetPos = resolveTargetPos(p.targetId);
        if (targetPos) {
          const desired = targetPos.clone().sub(p.position).normalize();
          const speed = p.velocity.length();
          const currentDir = p.velocity.clone().normalize();
          currentDir.lerp(desired, Math.min(1, (p.turnSpeed ?? 4.5) * dt)).normalize();
          p.velocity.copy(currentDir).multiplyScalar(speed);
        }
        if (Math.random() < 0.65) {
          this.spawnSmokePuff(p.position, 0xfef3c7, 0.55);
        }
      } else if (p.kind === 'rocket' && Math.random() < 0.5) {
        this.spawnSmokePuff(p.position, 0xe9d5ff, 0.45);
      } else if (p.kind === 'nuke') {
        this.spawnSmokePuff(p.position, 0xfef08a, 1.1);
      }

      p.position.addScaledVector(p.velocity, dt);
      p.mesh.position.copy(p.position);
      if (p.kind !== 'bossOrb') {
        p.mesh.lookAt(p.position.clone().add(p.velocity));
      }
    }

    // Update particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        this.scene.remove(pt.mesh);
        (pt.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
        continue;
      }
      pt.mesh.position.addScaledVector(pt.velocity, dt);
      pt.velocity.multiplyScalar(0.96);
      const t = pt.life / pt.maxLife;
      const mat = pt.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = t * 0.9;
      pt.mesh.scale.addScalar(pt.growRate * dt);
    }

    // Update floating pickups
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pk = this.pickups[i];
      pk.life -= dt;
      if (pk.life <= 0) {
        this.scene.remove(pk.mesh);
        this.pickups.splice(i, 1);
        continue;
      }
      pk.mesh.rotation.y += dt * 1.8;
      pk.mesh.rotation.x += dt * 0.9;
      pk.mesh.position.y = pk.position.y + Math.sin(pk.life * 3) * 1.4;
    }

    // Update Air Mines
    for (let i = this.airMines.length - 1; i >= 0; i--) {
      const m = this.airMines[i];
      m.life -= dt;
      if (m.armTimer > 0) m.armTimer -= dt;
      if (m.life <= 0) {
        this.scene.remove(m.mesh);
        this.airMines.splice(i, 1);
        continue;
      }
      m.mesh.rotation.y += dt * 2.2;
      m.mesh.rotation.x += dt * 1.4;
      const pulse = 1 + Math.sin(m.life * 10) * 0.12;
      m.mesh.scale.setScalar(pulse);
    }

    // Update Nuke Shockwaves
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life -= dt;
      if (sw.life <= 0) {
        this.scene.remove(sw.mesh);
        (sw.mesh.material as THREE.Material).dispose();
        this.shockwaves.splice(i, 1);
        continue;
      }
      const progress = 1 - sw.life / sw.maxLife;
      sw.mesh.scale.setScalar(1 + progress * sw.maxScale);
      (sw.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - progress) * 0.55;
    }
  }
}
