import { mat4 } from "wgpu-matrix";

export interface OrbitCameraOptions {
  fovYRadians?: number;
  aspect?: number;
  near?: number;
  far?: number;
  distance?: number;
  theta?: number;
  phi?: number;
  target?: readonly [number, number, number];
}

const UP = new Float32Array([0, 1, 0]);
const TWO_PI = Math.PI * 2;

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/**
 * 轨道相机：围绕 target 做球面运动。
 * 矩阵更新显式调用 update()，并同时维护 right/up 供 billboard 粒子使用。
 */
export class OrbitCamera {
  fovYRadians: number;
  aspect: number;
  near: number;
  far: number;
  distance: number;
  theta: number;
  phi: number;

  readonly target: Float32Array;
  readonly position: Float32Array;
  readonly right: Float32Array;
  readonly up: Float32Array;
  readonly view: Float32Array;
  readonly projection: Float32Array;
  readonly viewProjection: Float32Array<ArrayBuffer>;

  constructor(options: OrbitCameraOptions = {}) {
    this.fovYRadians = options.fovYRadians ?? Math.PI / 4;
    this.aspect = options.aspect ?? 1;
    this.near = options.near ?? 0.1;
    this.far = options.far ?? 100;
    this.distance = options.distance ?? 4;
    this.theta = options.theta ?? Math.PI / 4;
    this.phi = options.phi ?? Math.PI / 3;
    this.target = new Float32Array(options.target ?? [0, 0, 0]);
    this.position = new Float32Array(3);
    this.right = new Float32Array(3);
    this.up = new Float32Array(3);
    this.view = new Float32Array(16);
    this.projection = new Float32Array(16);
    this.viewProjection = new Float32Array(16);
  }

  setAspect(aspect: number): void {
    this.aspect = Math.max(aspect, 1e-6);
  }

  orbit(deltaTheta: number, deltaPhi: number): void {
    this.theta = (this.theta + deltaTheta) % TWO_PI;
    this.phi = clamp(this.phi + deltaPhi, 0.05, Math.PI - 0.05);
  }

  zoom(delta: number): void {
    this.distance = clamp(this.distance * Math.exp(delta), 1, 50);
  }

  update(): void {
    const sinPhi = Math.sin(this.phi);
    this.position[0] = this.target[0] + this.distance * sinPhi * Math.sin(this.theta);
    this.position[1] = this.target[1] + this.distance * Math.cos(this.phi);
    this.position[2] = this.target[2] + this.distance * sinPhi * Math.cos(this.theta);

    const fx = this.target[0] - this.position[0];
    const fy = this.target[1] - this.position[1];
    const fz = this.target[2] - this.position[2];
    const forwardLength = Math.hypot(fx, fy, fz) || 1;
    const nx = fx / forwardLength;
    const ny = fy / forwardLength;
    const nz = fz / forwardLength;

    const rx = -nz;
    const rz = nx;
    const rightLength = Math.hypot(rx, rz) || 1;
    this.right[0] = rx / rightLength;
    this.right[1] = 0;
    this.right[2] = rz / rightLength;

    this.up[0] = this.right[1] * nz - this.right[2] * ny;
    this.up[1] = this.right[2] * nx - this.right[0] * nz;
    this.up[2] = this.right[0] * ny - this.right[1] * nx;

    mat4.lookAt(this.position, this.target, UP, this.view);
    mat4.perspective(this.fovYRadians, this.aspect, this.near, this.far, this.projection);
    mat4.multiply(this.projection, this.view, this.viewProjection);
  }
}