/**
 * 궤도 카메라와 원근 투영.
 *
 * 기저 벡터는 프레임당 한 번(update)만 계산하고, 별 루프에서는 읽기만 한다.
 * project()는 결과를 카메라 자신의 필드에 쓴다. 별마다 좌표 객체를 반환하면
 * 5만 개짜리 프레임 루프에서 5만 개의 쓰레기가 생긴다.
 */

// 극에 딱 붙으면 오른쪽 벡터의 길이가 0이 되어 기저가 무너진다
const PITCH_LIMIT = Math.PI / 2 - 0.02;

export function createCamera() {
  return {
    // 바라보는 지점. 4단계에서 항성을 따라가게 된다
    tx: 0,
    ty: 0,
    tz: 0,

    yaw: 0.6,
    pitch: 0.35,
    distance: 1800,

    // 카메라 위치 (update가 채운다)
    x: 0,
    y: 0,
    z: 0,

    // 기저: 오른쪽 / 위 / 전방
    rx: 1, ry: 0, rz: 0,
    ux: 0, uy: 1, uz: 0,
    fx: 0, fy: 0, fz: -1,

    focal: 800,
    cx: 0,
    cy: 0,
    near: 1,

    // project()의 출력 자리
    px: 0,
    py: 0,
    pz: 0,
    scale: 1,

    update(w, h, fovDeg) {
      if (this.pitch > PITCH_LIMIT) this.pitch = PITCH_LIMIT;
      else if (this.pitch < -PITCH_LIMIT) this.pitch = -PITCH_LIMIT;

      const cp = Math.cos(this.pitch);
      const sp = Math.sin(this.pitch);
      const cy = Math.cos(this.yaw);
      const sy = Math.sin(this.yaw);

      // 카메라는 타깃에서 이 방향으로 distance만큼 물러나 있다
      this.x = this.tx + this.distance * cp * sy;
      this.y = this.ty + this.distance * sp;
      this.z = this.tz + this.distance * cp * cy;

      // 전방 = 카메라 → 타깃
      this.fx = -cp * sy;
      this.fy = -sp;
      this.fz = -cp * cy;

      // 오른쪽 = normalize(전방 × 월드up). 대입해서 정리하면 pitch가 사라진다
      this.rx = cy;
      this.ry = 0;
      this.rz = -sy;

      // 위 = 오른쪽 × 전방. 이미 단위벡터라 정규화가 필요 없다
      this.ux = -sy * sp;
      this.uy = cp;
      this.uz = -cy * sp;

      // 화면 높이가 시야각을 채우도록 초점거리를 잡는다
      const fov = (fovDeg * Math.PI) / 180;
      this.focal = h / 2 / Math.tan(fov / 2);
      this.cx = w / 2;
      this.cy = h / 2;
    },

    /** 화면 밖이거나 카메라 뒤면 false. true면 px/py/pz/scale을 읽는다 */
    project(x, y, z) {
      const dx = x - this.x;
      const dy = y - this.y;
      const dz = z - this.z;

      // 깊이부터 본다. 뒤에 있는 것이 절반이라 여기서 걸러야 나머지 계산을 아낀다
      const vz = dx * this.fx + dy * this.fy + dz * this.fz;
      if (vz <= this.near) return false;

      const s = this.focal / vz;
      this.px = this.cx + (dx * this.rx + dy * this.ry + dz * this.rz) * s;
      this.py = this.cy - (dx * this.ux + dy * this.uy + dz * this.uz) * s;
      this.pz = vz;
      this.scale = s;
      return true;
    },

    orbit(dx, dy) {
      this.yaw -= dx * 0.005;
      this.pitch += dy * 0.005;
    },

    /**
     * 화면의 한 점이 은하면(y=0)의 어디를 가리키는지.
     * 휠을 굴렸을 때 "커서가 가리키는 곳으로" 다가가려면 이게 필요하다.
     * 화면 위쪽이 y가 작으므로 up 성분의 부호가 project와 반대다.
     */
    aim(px, py, out) {
      const sx = px - this.cx;
      const sy = py - this.cy;
      const dx = this.fx * this.focal + this.rx * sx - this.ux * sy;
      const dy = this.fy * this.focal + this.ry * sx - this.uy * sy;
      const dz = this.fz * this.focal + this.rz * sx - this.uz * sy;

      // 시선이 은하면과 나란하면 교점이 없다. 뒤쪽 교점도 쓸 수 없다
      if (Math.abs(dy) < 1e-9) return false;
      const t = -this.y / dy;
      if (t <= 0) return false;

      out.x = this.x + dx * t;
      out.y = 0;
      out.z = this.z + dz * t;
      return true;
    },
  };
}
