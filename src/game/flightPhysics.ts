import * as THREE from 'three';
import { AircraftSpec } from './types';
import { SkyWorld } from './world';

export interface FlightInput {
  mouseNormX: number; // -1 (left) to +1 (right)
  mouseNormY: number; // -1 (top) to +1 (bottom)
  boostHeld: boolean;
  brakeHeld: boolean;
  rollPressed: boolean;
  verticalBoostPressed: boolean;
  keyYaw: number; // -1..1 optional A/D assist
  keyPitch: number; // -1..1 optional W/S assist
}

export class PlayerFlightController {
  public position = new THREE.Vector3(0, 95, 220);
  public velocity = new THREE.Vector3(0, 0, -55);
  public yaw = 0; // radians, 0 faces -Z
  public pitch = 0; // radians, +up / -down
  public bank = 0; // visual roll angle
  public speed = 55;

  public boostEnergy = 100;
  public isBoosting = false;
  public isVerticalBoosting = false;
  private verticalBoostTimer = 0;

  public isRolling = false;
  private rollTimer = 0;
  private rollDuration = 0.42;
  private rollDirection = 1;
  public rollCooldownTimer = 0;
  public invulnerableTimer = 0;

  public warningText: string | null = null;

  private spec: AircraftSpec;
  private tempEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  private tempQuat = new THREE.Quaternion();
  private forwardVec = new THREE.Vector3();
  private rightVec = new THREE.Vector3();

  constructor(spec: AircraftSpec) {
    this.spec = spec;
    this.speed = spec.cruiseSpeed;
  }

  public reset(spec: AircraftSpec): void {
    this.spec = spec;
    this.position.set(0, 95, 260);
    this.yaw = 0;
    this.pitch = 0;
    this.bank = 0;
    this.speed = spec.cruiseSpeed;
    this.boostEnergy = 100;
    this.isBoosting = false;
    this.isVerticalBoosting = false;
    this.verticalBoostTimer = 0;
    this.isRolling = false;
    this.rollTimer = 0;
    this.rollCooldownTimer = 0;
    this.invulnerableTimer = 1.5;
    this.warningText = null;
  }

  public getForward(out = new THREE.Vector3()): THREE.Vector3 {
    this.tempEuler.set(this.pitch, this.yaw, 0, 'YXZ');
    return out.set(0, 0, -1).applyEuler(this.tempEuler).normalize();
  }

  public getQuaternion(out = new THREE.Quaternion()): THREE.Quaternion {
    let visualBank = this.bank;
    if (this.isRolling) {
      const progress = 1 - this.rollTimer / this.rollDuration;
      visualBank += progress * Math.PI * 2 * this.rollDirection;
    }
    this.tempEuler.set(this.pitch, this.yaw, visualBank, 'YXZ');
    return out.setFromEuler(this.tempEuler);
  }

  public update(
    dt: number,
    input: FlightInput,
    world: SkyWorld,
    callbacks: { onRoll: () => void; onBoostStart: () => void }
  ): void {
    this.warningText = null;

    if (this.invulnerableTimer > 0) {
      this.invulnerableTimer = Math.max(0, this.invulnerableTimer - dt);
    }
    if (this.rollCooldownTimer > 0) {
      this.rollCooldownTimer = Math.max(0, this.rollCooldownTimer - dt);
    }

    // Trigger Barrel Roll (GoldWing Rolling Evade)
    if (input.rollPressed && !this.isRolling && this.rollCooldownTimer <= 0) {
      this.isRolling = true;
      this.rollTimer = this.rollDuration;
      this.rollCooldownTimer = this.spec.rollCooldown;
      this.invulnerableTimer = Math.max(this.invulnerableTimer, this.rollDuration + 0.12);
      this.rollDirection = input.mouseNormX >= 0 ? -1 : 1;
      callbacks.onRoll();
    }

    // Trigger Vertical Boost (GoldWing 버티컬 부스트)
    if (input.verticalBoostPressed && !this.isVerticalBoosting && this.boostEnergy >= 25) {
      this.isVerticalBoosting = true;
      this.verticalBoostTimer = 0.65;
      this.boostEnergy = Math.max(0, this.boostEnergy - 25);
      this.invulnerableTimer = Math.max(this.invulnerableTimer, 0.35);
      callbacks.onBoostStart();
    }

    // Mouse deadzone & smooth response curve (arcade GoldWing feel)
    const deadzone = 0.04;
    const applyCurve = (v: number): number => {
      const abs = Math.abs(v);
      if (abs < deadzone) return 0;
      const scaled = (abs - deadzone) / (1 - deadzone);
      return Math.sign(v) * Math.pow(scaled, 1.35);
    };

    const steerX = THREE.MathUtils.clamp(applyCurve(input.mouseNormX) + input.keyYaw * 0.85, -1, 1);
    const steerY = THREE.MathUtils.clamp(applyCurve(-input.mouseNormY) + input.keyPitch * 0.75, -1, 1);

    // Apply yaw & pitch
    const turnRate = this.spec.turnRate * (this.isBoosting ? 0.85 : 1.0);
    this.yaw -= steerX * turnRate * dt;

    if (this.isVerticalBoosting) {
      this.verticalBoostTimer -= dt;
      this.pitch = THREE.MathUtils.lerp(this.pitch, 1.05, Math.min(1, dt * 8));
      if (this.verticalBoostTimer <= 0) {
        this.isVerticalBoosting = false;
      }
    } else {
      this.pitch = THREE.MathUtils.clamp(
        this.pitch + steerY * turnRate * 0.88 * dt,
        -1.08,
        1.08
      );
      // Gentle pitch auto-leveling when cursor is near center vertically
      if (Math.abs(steerY) < 0.05) {
        this.pitch = THREE.MathUtils.lerp(this.pitch, 0, Math.min(1, dt * 0.8));
      }
    }

    // Bank visually into turns
    const targetBank = -steerX * 0.88;
    this.bank = THREE.MathUtils.lerp(this.bank, targetBank, Math.min(1, dt * 7.5));

    // Boost energy & speed
    const wasBoosting = this.isBoosting;
    if ((input.boostHeld || this.isVerticalBoosting) && this.boostEnergy > 1) {
      this.isBoosting = true;
      if (!wasBoosting && !this.isVerticalBoosting) {
        callbacks.onBoostStart();
      }
      if (!this.isVerticalBoosting) {
        this.boostEnergy = Math.max(0, this.boostEnergy - 32 * dt);
      }
    } else {
      this.isBoosting = false;
      this.boostEnergy = Math.min(100, this.boostEnergy + 18 * dt);
    }

    let targetSpeed = this.spec.cruiseSpeed;
    if (this.isVerticalBoosting) {
      targetSpeed = this.spec.boostSpeed * 1.15;
    } else if (this.isBoosting) {
      targetSpeed = this.spec.boostSpeed;
    } else if (input.brakeHeld) {
      targetSpeed = this.spec.cruiseSpeed * 0.58;
    }

    this.speed = THREE.MathUtils.lerp(this.speed, targetSpeed, Math.min(1, dt * 4.5));

    // Compute forward velocity
    this.getForward(this.forwardVec);
    this.velocity.copy(this.forwardVec).multiplyScalar(this.speed);

    // Add lateral dodge velocity during barrel roll
    if (this.isRolling) {
      this.rollTimer -= dt;
      this.rightVec.set(1, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw);
      this.velocity.addScaledVector(this.rightVec, -this.rollDirection * 42);
      if (this.rollTimer <= 0) {
        this.isRolling = false;
      }
    }

    this.position.addScaledVector(this.velocity, dt);

    // Ceiling & floor / terrain safety (higher in open sky, safely under ceiling in toy room)
    const maxAltitude = world.currentMap === 'toyroom' ? 395 : 560;
    if (this.position.y > maxAltitude) {
      this.position.y = maxAltitude;
      if (this.pitch > 0) this.pitch *= 0.85;
      this.warningText = '최대 고도 도달!';
    }

    const groundY = world.getTerrainHeightAt(this.position.x, this.position.z);
    const minAlt = groundY + 12;
    if (this.position.y < minAlt) {
      this.position.y = minAlt;
      if (this.pitch < 0.15) {
        this.pitch = THREE.MathUtils.lerp(this.pitch, 0.28, Math.min(1, dt * 10));
      }
      this.warningText = '고도 주의! 기수를 올리세요';
    }

    // Soft combat zone boundary turnback
    const distFromCenter = Math.hypot(this.position.x, this.position.z);
    if (distFromCenter > world.arenaRadius * 0.92) {
      this.warningText = '전투 구역 이탈! 선회하세요';
      if (distFromCenter > world.arenaRadius) {
        const angleToCenter = Math.atan2(-this.position.x, -this.position.z);
        const targetYaw = angleToCenter + Math.PI;
        let diff = targetYaw - this.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.yaw += diff * Math.min(1, dt * 2.5);
        // Clamp softly
        const scale = world.arenaRadius / distFromCenter;
        this.position.x *= scale;
        this.position.z *= scale;
      }
    }
  }

  public getRollCooldownRatio(): number {
    if (this.spec.rollCooldown <= 0) return 0;
    return Math.max(0, Math.min(1, this.rollCooldownTimer / this.spec.rollCooldown));
  }
}
