// common.glsl — 公共 uniform 与函数（被 #include 机制注入到各着色器）

uniform vec3 uCameraPos;
uniform vec3 uSunDir;        // 归一化，指向太阳
uniform vec3 uSunColor;      // 线性光色 × 强度
uniform vec3 uSkyColor;      // 天光（半球上）
uniform vec3 uGroundColor;   // 地面反弹光（半球下）
uniform float uAmbient;      // 环境光强度
uniform vec3 uFillDir;       // 补光方向（指向补光灯），模拟 Blender 那盏顶部大面光
uniform vec3 uFillColor;     // 补光颜色 × 强度
uniform float uTime;
uniform float uFogDensity;
uniform vec3 uFogColor;
uniform float uExposure;

const float PI = 3.14159265359;

// 屏幕空间导数法线贴图切线基（无需预烘焙切线，移动端省顶点属性）
mat3 cotangentFrame(vec3 N, vec3 p, vec2 uv) {
  vec3 dp1 = dFdx(p);
  vec3 dp2 = dFdy(p);
  vec2 duv1 = dFdx(uv);
  vec2 duv2 = dFdy(uv);
  vec3 dp2perp = cross(dp2, N);
  vec3 dp1perp = cross(N, dp1);
  vec3 T = dp2perp * duv1.x + dp1perp * duv2.x;
  vec3 B = dp2perp * duv1.y + dp1perp * duv2.y;
  float invmax = inversesqrt(max(dot(T, T), dot(B, B)) + 1e-8);
  return mat3(T * invmax, B * invmax, N);
}

// 半球环境光
vec3 hemiAmbient(vec3 n) {
  float t = n.y * 0.5 + 0.5;
  return mix(uGroundColor, uSkyColor, t) * uAmbient;
}

// 高度雾：远景偏冷，制造微缩景深的空气感
float fogAmount(float dist, float height) {
  float h = exp(-max(height, 0.0) * 0.06);
  float f = 1.0 - exp(-dist * uFogDensity * h);
  return clamp(f, 0.0, 1.0);
}

// ACES 近似色调映射
vec3 acesTonemap(vec3 x) {
  const float a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}
