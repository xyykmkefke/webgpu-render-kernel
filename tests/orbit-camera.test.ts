import { describe, expect, it } from "vitest";
import { OrbitCamera } from "../src/scene/orbit-camera";

describe("OrbitCamera", () => {
  it("update 后相机到 target 的距离等于 distance", () => {
    const camera = new OrbitCamera({ distance: 5, target: [0, 0, 0] });
    camera.update();

    const length = Math.hypot(
      camera.position[0],
      camera.position[1],
      camera.position[2],
    );

    expect(length).toBeCloseTo(5, 5);
  });

  it("orbit 改变 theta 并夹紧 phi", () => {
    const camera = new OrbitCamera({ theta: 0, phi: 1 });

    camera.orbit(0.5, 0);
    expect(camera.theta).toBeCloseTo(0.5);

    camera.orbit(0, 10);
    expect(camera.phi).toBeCloseTo(Math.PI - 0.05);

    camera.orbit(0, -10);
    expect(camera.phi).toBeCloseTo(0.05);
  });

  it("zoom 调整距离并夹紧", () => {
    const camera = new OrbitCamera({ distance: 4 });

    camera.zoom(Math.log(2));
    expect(camera.distance).toBeCloseTo(8);

    camera.zoom(100);
    expect(camera.distance).toBe(50);

    camera.zoom(-100);
    expect(camera.distance).toBe(1);
  });

  it("aspect 变化时投影矩阵同步缩放", () => {
    const camera = new OrbitCamera({ aspect: 1 });
    camera.update();
    const wide = camera.projection[0];

    camera.setAspect(2);
    camera.update();

    expect(camera.projection[0]).toBeCloseTo(wide / 2, 5);
  });
});